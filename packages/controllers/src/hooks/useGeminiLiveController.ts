import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GeminiLiveClient,
  type GeminiLiveAuth,
  type GeminiLiveFunctionCall,
  type GeminiLiveVoice,
} from '@habitflow/ai-contracts';
import {
  DEFAULT_DOMAIN_STORES,
  executeGeminiLiveToolCall,
  type LiveActionDomain,
  type LiveDomainStoresAdapter,
} from './gemini-live-tools';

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

export interface UseGeminiLiveControllerOptions {
  resolveAuth: () => Promise<{ auth: GeminiLiveAuth; model?: string }>;
  audioBridge?: LiveAudioBridge | null;
  stores?: LiveDomainStoresAdapter;
  onDataMutated?: () => void;
}

export function useGeminiLiveController(options: UseGeminiLiveControllerOptions) {
  const [status, setStatus] = useState<GeminiLiveStatus>('idle');
  const [voice, setVoice] = useState<GeminiLiveVoice>('Puck');
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<LiveTranscriptEntry[]>([]);
  const [actionLog, setActionLog] = useState<LiveActionLogEntry[]>([]);

  const clientRef = useRef<GeminiLiveClient | null>(null);
  const isMutedRef = useRef(false);
  const undoMapRef = useRef<Map<string, () => Promise<void>>>(new Map());
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const appendTranscript = useCallback((role: 'user' | 'assistant', chunk: string) => {
    const clean = chunk.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [...prev.slice(0, -1), { ...last, text: `${last.text} ${clean}`.trim() }];
      }
      return [...prev.slice(-24), { id: `${Date.now()}-${Math.random()}`, role, text: clean }];
    });
  }, []);

  const recordUndoableAction = useCallback(
    (label: string, domain: LiveActionDomain, undoFn: () => Promise<void>) => {
      const id = `live-act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      undoMapRef.current.set(id, undoFn);
      setActionLog((prev) => [{ id, label, domain, undone: false }, ...prev.slice(0, 19)]);
      optionsRef.current.onDataMutated?.();
    },
    []
  );

  const handleToolCalls = useCallback(
    async (calls: GeminiLiveFunctionCall[]) => {
      const stores = optionsRef.current.stores ?? DEFAULT_DOMAIN_STORES;
      return Promise.all(
        calls.map((call) =>
          executeGeminiLiveToolCall({ call, stores, recordUndoableAction })
        )
      );
    },
    [recordUndoableAction]
  );

  const disconnect = useCallback(async () => {
    clientRef.current?.disconnect();
    clientRef.current = null;
    try {
      optionsRef.current.audioBridge?.flushPlayback();
      await optionsRef.current.audioBridge?.stopCapture();
    } catch {
      // Ignore cleanup errors
    }
    setStatus('idle');
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    setStatus('connecting');
    try {
      const { auth, model } = await optionsRef.current.resolveAuth();
      const client = new GeminiLiveClient({
        onSetupComplete: () => {
          setStatus('listening');
          const bridge = optionsRef.current.audioBridge;
          if (bridge) {
            void bridge
              .startCapture((chunk) => {
                if (!isMutedRef.current) client.sendAudioChunk(chunk);
              })
              .catch((err) => {
                setError(err instanceof Error ? err.message : 'Microphone access failed');
              });
          }
        },
        onAudioChunk: (chunk) => {
          setStatus('speaking');
          optionsRef.current.audioBridge?.playPcmChunk(chunk);
        },
        onInputTranscript: (text) => appendTranscript('user', text),
        onOutputTranscript: (text) => appendTranscript('assistant', text),
        onInterrupted: () => {
          optionsRef.current.audioBridge?.flushPlayback();
          setStatus('listening');
        },
        onTurnComplete: () => setStatus('listening'),
        onToolCall: (calls) => {
          void handleToolCalls(calls).then((responses) => {
            client.sendToolResponses(responses);
          });
        },
        onError: (msg) => {
          setError(msg);
          setStatus('error');
        },
        onClose: (code, reason) => {
          void optionsRef.current.audioBridge?.stopCapture().catch(() => undefined);
          if (code !== 1000) {
            setError((prev) => prev ?? (reason || `Gemini Live closed (code ${code})`));
            setStatus('error');
            return;
          }
          setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
        },
      });
      clientRef.current = client;
      client.connect(auth, { voice, model });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to Gemini Live');
      setStatus('error');
    }
  }, [voice, appendTranscript, handleToolCalls]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      isMutedRef.current = !prev;
      return !prev;
    });
  }, []);

  const sendText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || !clientRef.current) return;
      appendTranscript('user', clean);
      clientRef.current.sendText(clean);
    },
    [appendTranscript]
  );

  const undoAction = useCallback(async (actionId: string) => {
    const fn = undoMapRef.current.get(actionId);
    if (!fn) return;
    undoMapRef.current.delete(actionId);
    await fn();
    setActionLog((prev) => prev.map((a) => (a.id === actionId ? { ...a, undone: true } : a)));
    optionsRef.current.onDataMutated?.();
  }, []);

  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, [disconnect]);

  return {
    status,
    voice,
    setVoice,
    isMuted,
    error,
    transcripts,
    actionLog,
    connect,
    disconnect,
    toggleMute,
    sendText,
    undoAction,
  };
}
