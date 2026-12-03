import { describe, expect, it, vi } from 'vitest';
import {
  createAndroidLiveAudioBridge,
  isLiveAudioAvailable,
  type HabitFlowLiveAudioNativeModule,
} from '../live-audio-bridge';

describe('live-audio-bridge', () => {
  it('falls back safely when the native module is unavailable', async () => {
    expect(isLiveAudioAvailable(null)).toBe(false);
    expect(isLiveAudioAvailable()).toBe(false);

    const bridge = createAndroidLiveAudioBridge(null);
    const onChunk = vi.fn();

    await expect(bridge.startCapture(onChunk)).resolves.toBeUndefined();
    expect(() => bridge.playPcmChunk('AAAA')).not.toThrow();
    expect(() => bridge.flushPlayback()).not.toThrow();
    await expect(bridge.stopCapture()).resolves.toBeUndefined();
    expect(onChunk).not.toHaveBeenCalled();
  });

  it('delegates capture, chunk events, playback, flush, and cleanup to the native module', async () => {
    const listeners: Array<(payload: { data?: string }) => void> = [];
    const remove = vi.fn();

    const mockNative: HabitFlowLiveAudioNativeModule = {
      startCapture: vi.fn(() => true),
      stopCapture: vi.fn(() => true),
      playPcmChunk: vi.fn(),
      flushPlayback: vi.fn(),
      addListener: vi.fn((_event, listener) => {
        listeners.push(listener);
        return { remove };
      }),
    };

    expect(isLiveAudioAvailable(mockNative)).toBe(true);

    const bridge = createAndroidLiveAudioBridge(mockNative);
    const receivedChunks: string[] = [];

    await bridge.startCapture((chunk) => receivedChunks.push(chunk));
    expect(mockNative.addListener).toHaveBeenCalledWith('onAudioChunk', expect.any(Function));
    expect(mockNative.startCapture).toHaveBeenCalledTimes(1);

    const emit = (payload: { data?: string }) => {
      for (const listener of listeners) listener(payload);
    };
    emit({ data: 'pcm-chunk-1' });
    emit({ data: '' });
    emit({});
    emit({ data: 'pcm-chunk-2' });
    expect(receivedChunks).toEqual(['pcm-chunk-1', 'pcm-chunk-2']);

    bridge.playPcmChunk('out-chunk-1');
    bridge.playPcmChunk('');
    expect(mockNative.playPcmChunk).toHaveBeenCalledTimes(1);
    expect(mockNative.playPcmChunk).toHaveBeenCalledWith('out-chunk-1');

    bridge.flushPlayback();
    expect(mockNative.flushPlayback).toHaveBeenCalledTimes(1);

    await bridge.stopCapture();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(mockNative.stopCapture).toHaveBeenCalledTimes(1);
  });

  it('cleans up listener and throws when native startCapture returns false', async () => {
    const remove = vi.fn();
    const mockNative: HabitFlowLiveAudioNativeModule = {
      startCapture: vi.fn(() => false),
      stopCapture: vi.fn(() => true),
      playPcmChunk: vi.fn(),
      flushPlayback: vi.fn(),
      addListener: vi.fn(() => ({ remove })),
    };

    const bridge = createAndroidLiveAudioBridge(mockNative);
    await expect(bridge.startCapture(vi.fn())).rejects.toThrow(/microphone/i);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
