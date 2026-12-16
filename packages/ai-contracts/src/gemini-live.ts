import { HABITFLOW_LIVE_TOOLS } from './live-tool-catalog';
export { HABITFLOW_LIVE_TOOLS };

/**
 * Shared Gemini Live API (v1beta WebSocket) protocol client & tool schemas.
 * Works identically in browser (apps/web) and React Native (apps/mobile).
 */

export const DEFAULT_GEMINI_LIVE_MODEL =
  'models/gemini-2.5-flash-native-audio-preview-12-2025';

export const GEMINI_LIVE_VOICES = [
  'Puck',
  'Kore',
  'Aoede',
  'Charon',
  'Fenrir',
] as const;

export type GeminiLiveVoice = (typeof GEMINI_LIVE_VOICES)[number];

export interface LiveTokenResponse {
  token: string;
  model: string;
  expiresAt: string;
}

export type GeminiLiveAuth =
  | { kind: 'apiKey'; apiKey: string }
  | { kind: 'ephemeralToken'; token: string };

export interface GeminiLiveFunctionCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface GeminiLiveFunctionResponse {
  id: string;
  name: string;
  response: Record<string, unknown>;
}

export interface ParsedLiveServerMessage {
  setupComplete: boolean;
  audioChunks: string[];
  inputTranscript?: string;
  outputTranscript?: string;
  textParts: string[];
  interrupted: boolean;
  turnComplete: boolean;
  toolCalls: GeminiLiveFunctionCall[];
}

export interface GeminiLiveSetupOptions {
  model?: string;
  voice?: GeminiLiveVoice;
  systemInstruction?: string;
  enableTools?: boolean;
}

export interface GeminiLiveCallbacks {
  onOpen?: () => void;
  onSetupComplete?: () => void;
  onAudioChunk?: (base64Pcm24k: string) => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onInterrupted?: () => void;
  onTurnComplete?: () => void;
  onToolCall?: (calls: GeminiLiveFunctionCall[]) => void;
  onError?: (message: string) => void;
  onClose?: (code: number, reason: string) => void;
}

export interface WebSocketLike {
  readyState: number;
  binaryType?: string;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export const HABITFLOW_LIVE_SYSTEM_INSTRUCTION =
  'You are HabitFlow Live Coach, a warm, concise personal assistant with FULL read and write access to all of the user’s HabitFlow data: ' +
  'credit card statements & bill amounts (including specific cards like Slice, HDFC, ICICI), recurring bills, EMIs, SIPs, monthly commitments, friend splits/debts, bank accounts, budgets, transactions, habits, tasks, goals, and health/fitness stats. ' +
  'Keep spoken replies short (1-3 sentences) and factual in INR (₹). ' +
  'NEVER say you lack access to credit card bills, friend debts, bank balances, or commitments — always call the matching read tool first: ' +
  'get_credit_cards_and_bills (for credit card bills, Slice/card due amounts, recurring bills, EMIs, SIPs, commitments), ' +
  'get_friends_and_debts (for friend IOUs/splits/lent/borrowed), ' +
  'get_accounts_and_transactions (for account balances, budgets, recent transactions), ' +
  'get_habits_tasks_goals_details (for habits, tasks, goals, workouts, meals, supplements), ' +
  'or get_daily_summary (for an overview of today). ' +
  'When the user logs an expense/income, habit, water, meal, workout, task, or friend debt, call the matching write tool immediately and confirm briefly.';

export function buildGeminiLiveWsUrl(auth: GeminiLiveAuth): string {
  if (auth.kind === 'ephemeralToken') {
    return `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(auth.token)}`;
  }
  return `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(auth.apiKey)}`;
}

export function buildGeminiLiveSetupMessage(options?: GeminiLiveSetupOptions): Record<string, unknown> {
  const model = options?.model?.trim() || DEFAULT_GEMINI_LIVE_MODEL;
  const normalizedModel = model.startsWith('models/') ? model : `models/${model}`;
  const voice = options?.voice ?? 'Puck';

  return {
    setup: {
      model: normalizedModel,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction: {
        parts: [{ text: options?.systemInstruction ?? HABITFLOW_LIVE_SYSTEM_INSTRUCTION }],
      },
      ...(options?.enableTools === false ? {} : { tools: HABITFLOW_LIVE_TOOLS }),
    },
  };
}

let nextSyntheticCallId = 0;

export function parseGeminiLiveServerMessage(raw: unknown): ParsedLiveServerMessage {
  const empty: ParsedLiveServerMessage = {
    setupComplete: false,
    audioChunks: [],
    textParts: [],
    interrupted: false,
    turnComplete: false,
    toolCalls: [],
  };

  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return empty;
    }
  } else if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return empty;

  if (obj.setupComplete !== undefined) {
    empty.setupComplete = true;
  }

  const serverContent = obj.serverContent as Record<string, unknown> | undefined;
  if (serverContent) {
    if (serverContent.interrupted === true) empty.interrupted = true;
    if (serverContent.turnComplete === true) empty.turnComplete = true;

    const inputTx = serverContent.inputTranscription as { text?: string } | undefined;
    if (typeof inputTx?.text === 'string' && inputTx.text.trim()) {
      empty.inputTranscript = inputTx.text;
    }
    const outputTx = serverContent.outputTranscription as { text?: string } | undefined;
    if (typeof outputTx?.text === 'string' && outputTx.text.trim()) {
      empty.outputTranscript = outputTx.text;
    }

    const modelTurn = serverContent.modelTurn as { parts?: Array<Record<string, unknown>> } | undefined;
    if (Array.isArray(modelTurn?.parts)) {
      for (const part of modelTurn.parts) {
        if (typeof part.text === 'string' && part.text.trim()) {
          empty.textParts.push(part.text);
        }
        const inlineData = part.inlineData as { mimeType?: string; data?: string } | undefined;
        if (typeof inlineData?.data === 'string' && inlineData.data.length > 0) {
          empty.audioChunks.push(inlineData.data);
        }
      }
    }
  }

  const toolCall = obj.toolCall as { functionCalls?: Array<Record<string, unknown>> } | undefined;
  if (Array.isArray(toolCall?.functionCalls)) {
    for (const fc of toolCall.functionCalls) {
      if (typeof fc.name === 'string' && fc.name) {
        empty.toolCalls.push({
          id: typeof fc.id === 'string' ? fc.id : `call_${Date.now()}_${++nextSyntheticCallId}`,
          name: fc.name,
          args: (fc.args && typeof fc.args === 'object' ? fc.args : {}) as Record<string, unknown>,
        });
      }
    }
  }

  return empty;
}

export class GeminiLiveClient {
  private ws: WebSocketLike | null = null;
  private setupTimer: ReturnType<typeof setTimeout> | null = null;
  private setupDone = false;
  private readonly callbacks: GeminiLiveCallbacks;
  private readonly wsFactory: (url: string) => WebSocketLike;

  constructor(
    callbacks: GeminiLiveCallbacks,
    wsFactory?: (url: string) => WebSocketLike
  ) {
    this.callbacks = callbacks;
    this.wsFactory = wsFactory ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
  }

  connect(auth: GeminiLiveAuth, setup?: GeminiLiveSetupOptions): void {
    this.disconnect();
    this.setupDone = false;
    const url = buildGeminiLiveWsUrl(auth);
    const ws = this.wsFactory(url);
    try {
      ws.binaryType = 'arraybuffer';
    } catch {
      // Ignore if mock/platform WebSocket rejects binaryType assignment
    }
    this.ws = ws;

    this.setupTimer = setTimeout(() => {
      if (!this.setupDone && this.ws === ws) {
        this.callbacks.onError?.(
          'Gemini Live connection timed out. Check your internet connection and Gemini API key.'
        );
        this.disconnect();
      }
    }, 12_000);

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.callbacks.onOpen?.();
      this.sendJson(buildGeminiLiveSetupMessage(setup));
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      try {
        this.handleIncomingData(event.data);
      } catch (err) {
        this.callbacks.onError?.(
          err instanceof Error ? err.message : 'Failed to decode Gemini Live message'
        );
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.clearSetupTimer();
      this.callbacks.onError?.('Gemini Live connection error');
    };

    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      this.clearSetupTimer();
      this.ws = null;
      this.callbacks.onClose?.(event?.code ?? 1000, event?.reason ?? '');
    };
  }

  sendAudioChunk(base64Pcm16k: string): void {
    if (!base64Pcm16k) return;
    this.sendJson({
      realtimeInput: {
        audio: {
          mimeType: 'audio/pcm;rate=16000',
          data: base64Pcm16k,
        },
      },
    });
  }

  sendText(text: string): void {
    const clean = text.trim();
    if (!clean) return;
    this.sendJson({
      clientContent: {
        turns: [{ role: 'user', parts: [{ text: clean }] }],
        turnComplete: true,
      },
    });
  }

  sendToolResponses(responses: GeminiLiveFunctionResponse[]): void {
    if (responses.length === 0) return;
    this.sendJson({
      toolResponse: {
        functionResponses: responses.map((r) => ({
          id: r.id,
          name: r.name,
          response: r.response,
        })),
      },
    });
  }

  disconnect(): void {
    this.clearSetupTimer();
    if (!this.ws) return;
    try {
      const ws = this.ws;
      this.ws = null;
      ws.close(1000, 'client_disconnect');
    } catch {
      // Ignore already-closed socket
    }
    this.ws = null;
  }

  private clearSetupTimer(): void {
    if (this.setupTimer !== null) {
      clearTimeout(this.setupTimer);
      this.setupTimer = null;
    }
  }

  private sendJson(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== 1) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      this.callbacks.onError?.('Failed to send message to Gemini Live');
    }
  }

  private handleIncomingData(data: unknown): void {
    if (typeof data === 'string') {
      this.dispatchParsedMessage(data);
      return;
    }
    if (data instanceof ArrayBuffer) {
      const bytes = new Uint8Array(data);
      const decoded =
        typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8').decode(bytes) : decodeUtf8Bytes(bytes);
      this.dispatchParsedMessage(decoded);
      return;
    }
    if (ArrayBuffer.isView(data)) {
      const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const decoded =
        typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8').decode(bytes) : decodeUtf8Bytes(bytes);
      this.dispatchParsedMessage(decoded);
      return;
    }
    if (data && typeof data === 'object' && 'text' in data && typeof data.text === 'function') {
      const ws = this.ws;
      void Promise.resolve(data.text()).then(text => {
        if (this.ws === ws) this.dispatchParsedMessage(text);
      }).catch(() => {
        if (this.ws === ws) this.callbacks.onError?.('Failed to decode Gemini Live frame');
      });
      return;
    }
    this.dispatchParsedMessage(data);
  }

  private dispatchParsedMessage(textData: unknown): void {
    const parsed = parseGeminiLiveServerMessage(textData);
    if (parsed.setupComplete) {
      this.setupDone = true;
      this.clearSetupTimer();
      this.callbacks.onSetupComplete?.();
    }
    if (parsed.interrupted) this.callbacks.onInterrupted?.();
    for (const chunk of parsed.audioChunks) {
      this.callbacks.onAudioChunk?.(chunk);
    }
    if (parsed.inputTranscript) this.callbacks.onInputTranscript?.(parsed.inputTranscript);
    if (parsed.outputTranscript) this.callbacks.onOutputTranscript?.(parsed.outputTranscript);
    if (parsed.toolCalls.length > 0) this.callbacks.onToolCall?.(parsed.toolCalls);
    if (parsed.turnComplete) this.callbacks.onTurnComplete?.();
  }
}

function decodeUtf8Bytes(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  try {
    return decodeURIComponent(escape(out));
  } catch {
    return out;
  }
}
