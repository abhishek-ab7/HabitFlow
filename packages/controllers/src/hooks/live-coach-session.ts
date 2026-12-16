import {
  GeminiLiveClient, executeGeminiLiveToolCall, type LiveActionDomain, type LiveDomainStoresAdapter,
  type GeminiLiveAuth, type GeminiLiveVoice, type GeminiLiveFunctionResponse,
  type LiveTokenResponse, type WebSocketLike,
} from '@habitflow/ai-contracts';
import { DEFAULT_DOMAIN_STORES, hydrateLiveStores } from './gemini-live-tools';

export type GeminiLiveStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

export type { LiveDomainStoresAdapter };

export interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export interface LiveActionLogEntry {
  id: string;
  label: string;
  domain: LiveActionDomain;
  undone: boolean;
}

export interface LiveAudioBridge {
  startCapture: (onChunk: (base64Pcm16k: string) => void) => Promise<void>;
  stopCapture: () => Promise<void>;
  playPcmChunk: (base64Pcm24k: string) => void;
  flushPlayback: () => void;
}

interface LiveCredentials {
  readKey: () => string | null | Promise<string | null>;
  createToken: () => Promise<LiveTokenResponse>;
}

export type UseGeminiLiveControllerOptions = ({
  credentials: LiveCredentials;
} | {
  resolveAuth: () => Promise<{ auth: GeminiLiveAuth; model?: string }>;
}) & {
  audioBridge?: LiveAudioBridge | null;
  stores?: LiveDomainStoresAdapter;
  hydrate?: () => Promise<void>;
  onDataMutated?: () => void;
  socketFactory?: (url: string) => WebSocketLike;
};

async function resolveCredentials(options: UseGeminiLiveControllerOptions): Promise<{ auth: GeminiLiveAuth; model?: string }> {
  if ('resolveAuth' in options) return options.resolveAuth();
  const key = (await options.credentials.readKey())?.trim();
  if (key) return { auth: { kind: 'apiKey', apiKey: key } };
  const { token, model } = await options.credentials.createToken();
  return { auth: { kind: 'ephemeralToken', token }, model };
}

interface SessionState {
  status: GeminiLiveStatus;
  voice: GeminiLiveVoice;
  isMuted: boolean;
  error: string | null;
  transcripts: LiveTranscriptEntry[];
  actionLog: LiveActionLogEntry[];
}

export class LiveCoachSession {
  private state: SessionState = { status: 'idle', voice: 'Puck', isMuted: false, error: null, transcripts: [], actionLog: [] };
  private listeners = new Set<() => void>();
  private journal = new Map<string, () => Promise<void>>();
  private undoing = new Set<string>();
  private generation = 0;
  private nextId = 0;
  private client?: GeminiLiveClient;
  private audio?: LiveAudioBridge | null;

  constructor(private options: () => UseGeminiLiveControllerOptions) {}

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private update(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener());
  }

  private transcript(role: LiveTranscriptEntry['role'], chunk: string) {
    const text = chunk.trim();
    if (!text) return;
    const prev = this.state.transcripts;
    const last = prev[prev.length - 1];
    const transcripts = last?.role === role
      ? [...prev.slice(0, -1), { ...last, text: last.text + ' ' + text }]
      : [...prev.slice(-24), { id: String(++this.nextId), role, text }];
    this.update({ transcripts });
  }

  private record = (label: string, domain: LiveActionDomain, undo: () => Promise<void>) => {
    const id = String(++this.nextId);
    for (const expired of this.state.actionLog.slice(19)) this.journal.delete(expired.id);
    this.journal.set(id, undo);
    this.update({ actionLog: [{ id, label, domain, undone: false }, ...this.state.actionLog.slice(0, 19)] });
    this.options().onDataMutated?.();
  };

  undoAction = async (id: string) => {
    const undo = this.journal.get(id);
    if (!undo || this.undoing.has(id)) return;
    this.undoing.add(id);
    try {
      await undo();
      this.journal.delete(id);
      this.update({ actionLog: this.state.actionLog.map(a => a.id === id ? { ...a, undone: true } : a) });
      this.options().onDataMutated?.();
    } catch (err) {
      this.update({ error: err instanceof Error ? err.message : 'Could not undo action' });
    } finally {
      this.undoing.delete(id);
    }
  };

  disconnect = async () => {
    ++this.generation;
    this.client?.disconnect();
    this.client = undefined;
    const bridge = this.audio;
    this.audio = undefined;
    this.update({ status: 'idle' });
    bridge?.flushPlayback();
    await bridge?.stopCapture().catch(() => undefined);
  };

  connect = async () => {
    if (this.state.status === 'connecting' || this.state.status === 'listening' || this.state.status === 'speaking') return;
    const generation = ++this.generation;
    this.update({ status: 'connecting', error: null });
    const options = this.options();
    const bridge = options.audioBridge;
    try {
      const [{ auth, model }] = await Promise.all([
        resolveCredentials(options),
        options.hydrate ? options.hydrate() : options.stores ? undefined : hydrateLiveStores(),
      ]);
      if (generation !== this.generation) return;
      const byCallId = new Map<string, GeminiLiveFunctionResponse>();
      let queue = Promise.resolve();
      const fail = (message: string) => {
        if (generation !== this.generation) return;
        void this.disconnect();
        this.update({ error: message, status: 'error' });
      };
      const client = new GeminiLiveClient({
        onSetupComplete: () => {
          this.update({ status: 'listening' });
          void bridge?.startCapture(chunk => {
            if (generation === this.generation && !this.state.isMuted) client.sendAudioChunk(chunk);
          }).catch(err => {
            if (generation === this.generation) this.update({ error: err instanceof Error ? err.message : 'Microphone unavailable' });
          });
        },
        onAudioChunk: chunk => {
          this.update({ status: 'speaking' });
          bridge?.playPcmChunk(chunk);
        },
        onInputTranscript: text => this.transcript('user', text),
        onOutputTranscript: text => this.transcript('assistant', text),
        onInterrupted: () => { bridge?.flushPlayback(); this.update({ status: 'listening' }); },
        onTurnComplete: () => this.update({ status: 'listening' }),
        onToolCall: calls => {
          queue = queue.then(async () => {
            const responses = [];
            for (const call of calls) {
              if (generation !== this.generation) return;
              const result = byCallId.get(call.id) ?? await executeGeminiLiveToolCall({
                call, stores: options.stores ?? DEFAULT_DOMAIN_STORES, recordUndoableAction: this.record,
              });
              byCallId.set(call.id, result);
              responses.push(result);
            }
            if (generation === this.generation) client.sendToolResponses(responses);
          }).catch(err => fail(err instanceof Error ? err.message : 'Tool failed'));
        },
        onError: fail,
        onClose: (code, reason) => {
          if (code === 1000) void this.disconnect();
          else fail(reason || 'Gemini Live connection closed (' + code + ')');
        },
      }, options.socketFactory);
      this.client = client;
      this.audio = bridge;
      client.connect(auth, { voice: this.state.voice, model });
    } catch (err) {
      if (generation !== this.generation) return;
      void this.disconnect();
      this.update({ error: err instanceof Error ? err.message : 'Could not start Live Coach', status: 'error' });
    }
  };

  setVoice = (voice: GeminiLiveVoice) => this.update({ voice });
  toggleMute = () => this.update({ isMuted: !this.state.isMuted });
  sendText = (text: string) => {
    if (!text.trim() || !this.client || this.state.status === 'connecting') return;
    this.transcript('user', text);
    this.client.sendText(text);
  };
}
