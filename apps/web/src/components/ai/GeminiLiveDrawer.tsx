'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GEMINI_LIVE_VOICES,
  type GeminiLiveAuth,
  type GeminiLiveVoice,
  type LiveTokenResponse,
} from '@habitflow/ai-contracts';
import {
  useGeminiLiveController,
  type GeminiLiveStatus,
  type LiveActionLogEntry,
} from '@habitflow/controllers';
import {
  AudioWaveform,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { createWebLiveAudioBridge } from '@/lib/ai/web-live-audio';
import { hydrateWebLiveStores, webLiveDomainStores } from '@/lib/ai/web-live-stores';

const BYOK_STORAGE_KEY = 'habitflow_web_gemini_live_key';

export interface GeminiLiveDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STATUS_META: Record<
  GeminiLiveStatus,
  { label: string; dotClass: string; orbClass: string }
> = {
  idle: {
    label: 'Ready',
    dotClass: 'bg-muted-foreground/60',
    orbClass: 'from-muted to-muted/60 text-muted-foreground',
  },
  connecting: {
    label: 'Connecting…',
    dotClass: 'bg-amber-500 animate-pulse',
    orbClass: 'from-amber-500/20 to-amber-500/5 text-amber-500 animate-pulse',
  },
  listening: {
    label: 'Listening',
    dotClass: 'bg-emerald-500 animate-pulse',
    orbClass: 'from-emerald-500/25 to-cyan-500/15 text-emerald-500 ring-2 ring-emerald-500/40',
  },
  speaking: {
    label: 'Speaking',
    dotClass: 'bg-primary animate-pulse',
    orbClass: 'from-primary/30 to-violet-500/20 text-primary ring-2 ring-primary/50 scale-105',
  },
  error: {
    label: 'Error',
    dotClass: 'bg-destructive',
    orbClass: 'from-destructive/20 to-destructive/5 text-destructive',
  },
};

const DOMAIN_BADGE_CLASS: Record<LiveActionLogEntry['domain'], string> = {
  finance: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  habit: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  fitness: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
  task: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
};

function readStoredByokKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(BYOK_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

function writeStoredByokKey(value: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = value.trim();
    if (clean) {
      window.localStorage.setItem(BYOK_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function GeminiLiveDrawer({ open, onOpenChange }: GeminiLiveDrawerProps) {
  const [byokInput, setByokInput] = useState('');
  const [hasSavedByok, setHasSavedByok] = useState(false);
  const [isByokExpanded, setIsByokExpanded] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const captionsScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = readStoredByokKey();
    setByokInput(stored);
    setHasSavedByok(Boolean(stored));
  }, []);

  useEffect(() => {
    if (open) hydrateWebLiveStores();
  }, [open]);

  const audioBridge = useMemo(() => createWebLiveAudioBridge(), []);

  const resolveAuth = useCallback(async (): Promise<{
    auth: GeminiLiveAuth;
    model?: string;
  }> => {
    const storedKey = readStoredByokKey();
    if (storedKey) {
      return { auth: { kind: 'apiKey', apiKey: storedKey } };
    }

    const res = await fetch('/api/ai/live-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(
        errBody?.error ||
          'Unable to start live voice session. Sign in or add a Gemini API key.'
      );
    }

    const data = (await res.json()) as LiveTokenResponse;
    return {
      auth: { kind: 'ephemeralToken', token: data.token },
      model: data.model,
    };
  }, []);

  const {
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
  } = useGeminiLiveController({
    resolveAuth,
    audioBridge,
    stores: webLiveDomainStores,
  });

  const isSessionActive =
    status === 'connecting' || status === 'listening' || status === 'speaking';

  useEffect(() => {
    if (!open && isSessionActive) {
      void disconnect();
    }
  }, [open, isSessionActive, disconnect]);

  useEffect(() => {
    if (captionsScrollRef.current) {
      captionsScrollRef.current.scrollTop =
        captionsScrollRef.current.scrollHeight;
    }
  }, [transcripts]);

  const handleSaveByok = () => {
    const trimmed = byokInput.trim();
    writeStoredByokKey(trimmed);
    setHasSavedByok(Boolean(trimmed));
  };

  const handleClearByok = () => {
    setByokInput('');
    writeStoredByokKey('');
    setHasSavedByok(false);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || !isSessionActive) return;
    sendText(clean);
    setTextInput('');
  };

  const handleUndo = async (id: string) => {
    setUndoingId(id);
    try {
      await undoAction(id);
    } finally {
      setUndoingId(null);
    }
  };

  const statusMeta = STATUS_META[status];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="p-0 gap-0 overflow-hidden max-w-full sm:max-w-[540px] w-full fixed bottom-0 top-auto left-1/2 -translate-x-1/2 translate-y-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 rounded-t-3xl sm:rounded-2xl h-[86vh] sm:h-[680px] flex flex-col border-border bg-background"
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border bg-card flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <AudioWaveform className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-base font-bold text-foreground truncate">
                  Live Voice Coach
                </DialogTitle>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-foreground">
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                Hands-free Gemini Live coach &amp; logger
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close Live Voice Coach"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls & Voice Orb */}
        <div className="px-5 py-4 border-b border-border/70 bg-card/40 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl bg-gradient-to-br flex items-center justify-center transition-all duration-300 ${statusMeta.orbClass}`}
              >
                {status === 'connecting' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : status === 'speaking' ? (
                  <Volume2 className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isSessionActive ? (
                  <Button
                    type="button"
                    onClick={() => void connect()}
                    className="h-10 px-4 rounded-xl gap-2 font-semibold"
                  >
                    <PhoneCall className="w-4 h-4" />
                    Start Live Session
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => void disconnect()}
                      className="h-10 px-4 rounded-xl gap-2 font-semibold"
                    >
                      <PhoneOff className="w-4 h-4" />
                      End Session
                    </Button>
                    <Button
                      type="button"
                      variant={isMuted ? 'secondary' : 'outline'}
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                      className="h-10 px-3 rounded-xl gap-1.5"
                    >
                      {isMuted ? (
                        <>
                          <MicOff className="w-4 h-4 text-destructive" />
                          <span className="text-xs">Muted</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          <span className="text-xs">Mute</span>
                        </>
                      )}
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Voice selector */}
            <div className="flex items-center gap-1.5 shrink-0">
              <label
                htmlFor="gemini-live-voice"
                className="text-[11px] font-medium text-muted-foreground hidden sm:inline"
              >
                Voice
              </label>
              <select
                id="gemini-live-voice"
                value={voice}
                disabled={isSessionActive}
                onChange={(e) => setVoice(e.target.value as GeminiLiveVoice)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground disabled:opacity-60 outline-none focus:ring-2 focus:ring-ring"
              >
                {GEMINI_LIVE_VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          {/* Collapsible BYOK Key Override */}
          <div className="rounded-xl border border-border/80 bg-background/60">
            <button
              type="button"
              onClick={() => setIsByokExpanded((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  Optional Gemini API Key (BYOK)
                  {hasSavedByok ? ' · Active' : ''}
                </span>
              </span>
              {isByokExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            {isByokExpanded && (
              <div className="px-3 pb-3 pt-1 space-y-2 border-t border-border/60">
                <p className="text-[11px] text-muted-foreground">
                  Stored locally in your browser only. Leave blank to use the
                  built-in ephemeral session token.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={byokInput}
                    onChange={(e) => setByokInput(e.target.value)}
                    placeholder="AIza..."
                    aria-label="Gemini API key"
                    className="flex-1 h-9 px-2.5 rounded-lg border border-input bg-card text-xs text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleSaveByok}
                    className="h-9 px-3 rounded-lg text-xs"
                  >
                    Save
                  </Button>
                  {hasSavedByok && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={handleClearByok}
                      className="h-9 px-2.5 rounded-lg text-xs text-muted-foreground"
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Captions + Action Log */}
        <div
          ref={captionsScrollRef}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {/* Action Log with 1-tap Undo */}
          {actionLog.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Action Log
              </p>
              <div className="space-y-2">
                {actionLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide shrink-0 ${DOMAIN_BADGE_CLASS[entry.domain]}`}
                      >
                        {entry.domain}
                      </span>
                      <span
                        className={`text-xs font-medium truncate ${
                          entry.undone
                            ? 'line-through text-muted-foreground'
                            : 'text-foreground'
                        }`}
                      >
                        {entry.label}
                      </span>
                    </div>
                    {entry.undone ? (
                      <span className="text-[11px] font-medium text-muted-foreground shrink-0">
                        Undone
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={undoingId === entry.id}
                        onClick={() => void handleUndo(entry.id)}
                        className="h-7 px-2.5 rounded-lg text-[11px] gap-1 shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Undo
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Captions */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Live Captions
            </p>
            {transcripts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card/50 p-4 text-center space-y-1.5">
                <p className="text-sm font-medium text-foreground">
                  {isSessionActive
                    ? 'Listening… speak naturally or type below'
                    : 'Start a Live Session to talk with your HabitFlow Coach'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Try: &ldquo;Log ₹250 for lunch on Swiggy&rdquo;, &ldquo;I drank
                  500 ml water&rdquo;, or &ldquo;How is my day looking?&rdquo;
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {transcripts.map((item) => {
                  const isUser = item.role === 'user';
                  return (
                    <div
                      key={item.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                          isUser
                            ? 'bg-primary text-primary-foreground rounded-tr-sm'
                            : 'border border-border bg-card text-foreground rounded-tl-sm'
                        }`}
                      >
                        {item.text}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Text Fallback Input */}
        <form
          onSubmit={handleSendText}
          className="px-4 py-3 border-t border-border bg-background flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            disabled={!isSessionActive}
            placeholder={
              isSessionActive
                ? 'Type a fallback message to Live Coach...'
                : 'Start Live Session to send text or speak...'
            }
            aria-label="Send text message to Gemini Live Coach"
            className="flex-1 h-11 px-3.5 rounded-xl border border-input bg-card text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
          />
          <Button
            type="submit"
            disabled={!isSessionActive || !textInput.trim()}
            aria-label="Send message"
            className="h-11 w-11 p-0 rounded-xl shrink-0"
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
