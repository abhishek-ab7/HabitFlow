# Gemini Live Voice Coach & Hands-Free Logger (Web + Android)

**Status:** Design Approved — Ready for Implementation  
**Target Platforms:** Website (`apps/web`) + Android (`apps/mobile`)  
**Branch:** `app`

---

## 1. Understanding Summary

Add a free-tier-compatible **Gemini Live Voice Coach & Hands-Free Logger** across both Web and Android using a shared protocol and tool-execution core:

1. **Real-Time Duplex Voice + Captions + Text Fallback:** Natural voice conversation with barge-in interruption, mute toggle, voice picker (`Puck`, `Kore`, `Aoede`, `Charon`, `Fenrir`), and text-input fallback.
2. **Full Cross-Domain Coach + Live Tool Calling:** Answers questions grounded in today's Habits, Finance, Fitness, and Tasks (`get_daily_summary`) and executes live mutations (`log_expense`, `complete_habit`, `log_water`, `log_meal`, `log_workout`, `create_task`) immediately.
3. **Live Action Log + 1-Tap Undo:** Every voice-triggered mutation appears in a live Action Log card with instant 1-tap rollback.
4. **Hybrid Free-Tier Auth:** Web mints short-lived ephemeral tokens via `/api/ai/live-token` (with optional BYOK key override); Android connects directly via BYOK key in `SecureStore` (or `/api/ai/live-token` when signed in).

### Explicit Non-Goals
- No live camera/video streaming in v1.
- No server-side audio recording storage.
- No paid-only Vertex AI billing requirement.

---

## 2. Assumptions & Constraints

- **Free Tier Compatibility:** Uses Google AI Studio `v1beta` Gemini Live WebSocket (`BidiGenerateContent` for BYOK / `BidiGenerateContentConstrained` for ephemeral tokens).
- **Audio Formats:** 16-bit mono 16 kHz PCM input, 16-bit mono 24 kHz PCM output, with echo cancellation enabled on both Web (`getUserMedia`) and Android (`AcousticEchoCanceler`).
- **File Size Discipline:** Keep touched files in `apps/mobile/` under **350 LOC**.
- **Shared Core:** Protocol framing, tool declarations, tool execution, and undo logic live once in `packages/ai-contracts` and `packages/controllers`.

---

## 3. Decision Log

| Decision | Choice | Rationale |
|---|---|---|
| Architecture | Shared protocol core (`@habitflow/ai-contracts`) + shared controller (`@habitflow/controllers`) + thin platform audio/UI adapters | Single source of truth for WebSocket framing, tool schemas, and 1-tap Undo across Web & Android; 100% unit-testable in Vitest. |
| Mutation Safety | Instant execution + Live Action Log with 1-tap Undo | Keeps hands-free voice logging frictionless while making mistakes trivially reversible. |
| Auth Model | Hybrid Ephemeral Token (`/api/ai/live-token`) + BYOK | Protects server `GEMINI_API_KEY` on Web while letting Android (and power users) run directly on their own free Google AI Studio key. |
| Android Audio | Native Kotlin `HabitFlowLiveAudioModule` (`AudioRecord` + `AudioTrack` + `AcousticEchoCanceler`) | True low-latency duplex PCM streaming with hardware echo cancellation and zero third-party native npm bloat. |
| Default Model | `models/gemini-2.5-flash-native-audio-preview-12-2025` (configurable) | Native audio Live model supported on Google AI Studio Free Tier, configurable if model IDs rotate. |

---

## 4. Final Design & Orchestration Lanes

### Lane 1 — Shared Core (`packages/ai-contracts` + `packages/controllers`)
- `packages/ai-contracts/src/gemini-live.ts`: `GeminiLiveClient`, `HABITFLOW_LIVE_TOOLS`, `DEFAULT_GEMINI_LIVE_MODEL`, `GEMINI_LIVE_VOICES`, WebSocket message builders/parsers, and `LiveTokenResponse` type.
- `packages/ai-contracts/src/api-client.ts`: Add `createLiveToken()` method hitting `/api/ai/live-token`.
- `packages/controllers/src/hooks/useGeminiLiveController.ts`: Connection lifecycle, transcript state, live tool execution against `useFinanceStore` / `useHabitStore` / `useFitnessStore` / `useTaskStore`, and `actionLog[]` with 1-tap `undoAction(id)`.
- Unit tests in `packages/ai-contracts` and `packages/controllers`.

### Lane 2 — Website (`apps/web`)
- `apps/web/src/app/api/ai/live-token/route.ts`: Authenticated Next.js route calling `POST https://generativelanguage.googleapis.com/v1beta/auth_tokens` with server `GEMINI_API_KEY` (`uses: 1`, 2m connect window, 30m session).
- `apps/web/src/lib/ai/web-live-audio.ts`: `WebLiveAudioSession` (`getUserMedia` 16 kHz PCM capture + 24 kHz PCM `AudioContext` playback queue + instant `flushPlayback()` on barge-in).
- `apps/web/src/components/ai/GeminiLiveDrawer.tsx`: Floating Live Voice Coach drawer with animated orb, live captions, Action Log + 1-tap Undo, mute/voice picker, BYOK override input, and text fallback.
- Mount trigger on Dashboard / AI Coach header + route unit test.

### Lane 3 — Android (`apps/mobile`)
- `apps/mobile/native-modules/android-sms-capture/android/src/main/java/tech/habitflow/smscapture/HabitFlowLiveAudioModule.kt`: Expo Module (`HabitFlowLiveAudio`) implementing `startCapture`, `stopCapture`, `playPcmChunk`, `flushPlayback` with `AcousticEchoCanceler` + `NoiseSuppressor`.
- `apps/mobile/services/live-audio-bridge.ts`: TypeScript wrapper for `HabitFlowLiveAudio`.
- `apps/mobile/app/live-coach.tsx`: Full-screen Live Voice Coach modal using `useGeminiLiveController`, BYOK key / ephemeral token resolver, live captions, Action Log + 1-tap Undo, mute, text fallback, and `refreshAllWidgets()` on mutations.
- Entry points in Dashboard header, `apps/mobile/app/capture.tsx`, and `apps/mobile/app/_layout.tsx`.

### Verification Plan
- `npm run typecheck` across all 9 workspace tasks.
- Vitest suites: `@habitflow/ai-contracts`, `@habitflow/controllers`, `@habitflow/mobile`, `@habitflow/web`.
- `npm run build:web` production Next.js build.
- Release-signed Android APK (`habitflow-release.keystore`) verified with `apksigner`.
