import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GEMINI_LIVE_MODEL,
  GeminiLiveClient,
  HABITFLOW_LIVE_TOOLS,
  buildGeminiLiveSetupMessage,
  buildGeminiLiveWsUrl,
  parseGeminiLiveServerMessage,
  type WebSocketLike,
} from '../gemini-live';

describe('gemini-live protocol client', () => {
  it('builds direct API key and ephemeral token WebSocket URLs', () => {
    expect(buildGeminiLiveWsUrl({ kind: 'apiKey', apiKey: 'test-key' })).toContain(
      'BidiGenerateContent?key=test-key'
    );
    expect(buildGeminiLiveWsUrl({ kind: 'ephemeralToken', token: 'tok-123' })).toContain(
      'BidiGenerateContentConstrained?access_token=tok-123'
    );
  });

  it('builds setup message with default model, voice, and HabitFlow tools', () => {
    const setup = buildGeminiLiveSetupMessage({ voice: 'Aoede' }) as {
      setup: { model: string; tools: unknown[]; generationConfig: { responseModalities: string[] } };
    };
    expect(setup.setup.model).toBe(DEFAULT_GEMINI_LIVE_MODEL);
    expect(setup.setup.generationConfig.responseModalities).toEqual(['AUDIO']);
    expect(setup.setup.tools).toEqual(HABITFLOW_LIVE_TOOLS);
  });

  it('parses setupComplete, audio chunks, transcripts, barge-in, and tool calls', () => {
    const parsed = parseGeminiLiveServerMessage(
      JSON.stringify({
        setupComplete: {},
        serverContent: {
          interrupted: true,
          turnComplete: true,
          inputTranscription: { text: 'Log 250 Zomato' },
          outputTranscription: { text: 'Logged 250 for Zomato.' },
          modelTurn: {
            parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'AQID' } }],
          },
        },
        toolCall: {
          functionCalls: [
            { id: 'c1', name: 'log_expense', args: { title: 'Zomato', amount: 250 } },
          ],
        },
      })
    );

    expect(parsed.setupComplete).toBe(true);
    expect(parsed.interrupted).toBe(true);
    expect(parsed.turnComplete).toBe(true);
    expect(parsed.inputTranscript).toBe('Log 250 Zomato');
    expect(parsed.outputTranscript).toBe('Logged 250 for Zomato.');
    expect(parsed.audioChunks).toEqual(['AQID']);
    expect(parsed.toolCalls).toEqual([
      { id: 'c1', name: 'log_expense', args: { title: 'Zomato', amount: 250 } },
    ]);
  });

  it('connects, sends setup on open, and dispatches tool calls & tool responses', () => {
    const sent: string[] = [];
    const mockWs: WebSocketLike = {
      readyState: 1,
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
      send: (d) => sent.push(d),
      close: vi.fn(),
    };

    const onSetupComplete = vi.fn();
    const onToolCall = vi.fn();
    const client = new GeminiLiveClient({ onSetupComplete, onToolCall }, () => mockWs);

    client.connect({ kind: 'apiKey', apiKey: 'k1' });
    mockWs.onopen?.({});
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]).setup.model).toBe(DEFAULT_GEMINI_LIVE_MODEL);

    mockWs.onmessage?.({ data: JSON.stringify({ setupComplete: {} }) });
    expect(onSetupComplete).toHaveBeenCalledTimes(1);

    mockWs.onmessage?.({
      data: JSON.stringify({
        toolCall: { functionCalls: [{ id: 'tc1', name: 'log_water', args: { ml: 500 } }] },
      }),
    });
    expect(onToolCall).toHaveBeenCalledWith([{ id: 'tc1', name: 'log_water', args: { ml: 500 } }]);

    client.sendToolResponses([{ id: 'tc1', name: 'log_water', response: { ok: true } }]);
    expect(JSON.parse(sent[1]).toolResponse.functionResponses[0].id).toBe('tc1');
  });

  it('decodes ArrayBuffer setupComplete frames (React Native binary WebSocket) and enforces setup timeout', async () => {
    vi.useFakeTimers();
    const mockWs: WebSocketLike = {
      readyState: 1,
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
      send: vi.fn(),
      close: vi.fn(),
    };
    const onSetupComplete = vi.fn();
    const onError = vi.fn();
    const client = new GeminiLiveClient({ onSetupComplete, onError }, () => mockWs);

    client.connect({ kind: 'apiKey', apiKey: 'k1' });
    const bytes = new TextEncoder().encode(JSON.stringify({ setupComplete: {} }));
    mockWs.onmessage?.({ data: bytes.buffer });
    await Promise.resolve();
    expect(onSetupComplete).toHaveBeenCalledTimes(1);

    // Timeout test when setupComplete never arrives
    const client2 = new GeminiLiveClient({ onError }, () => mockWs);
    client2.connect({ kind: 'apiKey', apiKey: 'k1' });
    vi.advanceTimersByTime(12_001);
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('timed out'));
    vi.useRealTimers();
  });
});
