import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { LiveCoachSession, type UseGeminiLiveControllerOptions } from './live-coach-session';
export type * from './live-coach-session';

export function useGeminiLiveController(options: UseGeminiLiveControllerOptions) {
  const ref = useRef(options);
  ref.current = options;
  const [session] = useState(() => new LiveCoachSession(() => ref.current));
  const state = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  useEffect(() => () => { void session.disconnect(); }, [session]);
  const { connect, disconnect, sendText, setVoice, toggleMute, undoAction } = session;
  return { ...state, connect, disconnect, sendText, setVoice, toggleMute, undoAction };
}
