# HabitFlow Android Mobile App — Principal Architecture & Implementation Plan

> [!IMPORTANT]
> **Strictly Android-Only Scope & Personal Sideload Distribution**
> Per explicit user directive, this architecture targets **Android exclusively** (no iOS code, pods, Xcode, TestFlight, HealthKit, or Apple entitlements) and distributes via **signed personal APKs + EAS Update OTA** (no Google Play Store submission). This unlocks full Android `READ_SMS` + `RECEIVE_SMS` bank inbox scanning, `NotificationListenerService` real-time UPI/bank capture, and Android Health Connect without Play Console policy friction.

**Status:** Ready for Approval (Strictly Read-Only Audit Completed — Zero Code Modified)  
**Target Architecture:** Expo (React Native, New Architecture) in an `npm` Workspaces + Turborepo Monorepo  
**Canonical Repo Target:** `docs/PLAN-habitflow-mobile-app.md`  
**Audit Date:** 2026-12-01  

---

## 0. Understanding Summary & Locked Decision Log

### Understanding Summary
- **What is being built:** A native Android HabitFlow application (`apps/mobile`) sharing domain calculations, TypeScript contracts, 27-table sync logic, Zustand stores, and 23 headless controllers with the existing Next.js Web app (`apps/web`) inside a Turborepo monorepo.
- **Why it exists:** Overcome mobile browser / PWA ceilings on Android (DOM scroll/gesture jank, WebView audio/timer suspension, lack of native `READ_SMS` / `NotificationListenerService`, Health Connect, and Home Screen Widgets) while maximizing code reuse from Wave-1/Wave-2 extractions.
- **Who it is for:** Single primary power-user syncing simultaneously between HabitFlow Web (`https://habitflow.tech`) and an Android phone on the same Supabase account via signed sideloaded APKs and instant OTA JS updates.
- **Non-Functional Targets:** Cold start TTI ≤ 1.2s (cached SQLite), local SQLite reads < 50ms, steady 60fps scrolling (`@shopify/flash-list`), tap-to-haptic latency < 50ms, 100% offline-first durability across all 27 tables, and zero breakage to `apps/web` Vercel deploys, Vitest suite, Playwright E2E, or CodeScene Code Health gates (< 350 LOC modular files).
- **Explicit Non-Goals:** iOS support, Google Play Store / EAS Submit pipelines, migrating Web off Dexie or Next.js, or moving server-only MCP tools (`src/lib/mcp/*`) into mobile.

### Locked Decision Log (Confirmed via `/grill-me`)

| # | Decision | Selected Option | Alternatives Rejected | Rationale |
|---|---|---|---|---|
| **D1** | Architecture Path | **Expo (RN New Arch) + Turborepo Monorepo** | Capacitor Android Wrapper; Two-stage Hybrid | Unlocks **~39–43% client LOC reuse** (pure engines + 73 Zustand store files + 31 sync files + 23 controllers) plus true native 60fps UI, Widgets, Health Connect, and Android services. |
| **D2** | Android Distribution & Bank Capture | **Personal Sideloaded APK** (No Play Store) with **Full `READ_SMS` + `RECEIVE_SMS` + `NotificationListenerService` + Share Intent** | Play-Store-only (no `READ_SMS`); Dual build flavors | Eliminates Google Play's `READ_SMS` prohibition and Health Connect Play Console review while still supporting real-time UPI push interception for GPay/PhonePe/Paytm. |
| **D3** | Local DB & Sync Parity | **Custom Expo SQLite + Drizzle ORM adapter** matching our existing 27-table Supabase Sync Engine | PowerSync (paid SaaS / dual-protocol drift); WatermelonDB (custom Supabase RPC rewrite) | Zero vendor lock-in; 100% behavioral parity with Web's `generationCounter`, `isDirty`, `fitness-daily-merge.ts`, and `upsertRowsWithColumnFallback`. |
| **D4** | Package Manager | **Keep `npm` workspaces** (`package-lock.json`) + Turborepo | Migrate to `pnpm` workspaces | Zero lockfile churn; directly preserves [vercel.json](file:///c:/Users/abhis/Downloads/HabitFlow/vercel.json) and [codecov.yml](file:///c:/Users/abhis/Downloads/HabitFlow/.github/workflows/codecov.yml) (`npm install --legacy-peer-deps`) and avoids Windows/Metro symlink edge cases. |
| **D5** | `/api/ai/*` Auth & Hardening | **Harden ALL 15 `/api/ai/*` routes in Phase 0** (dual Cookie + Bearer JWT + `rateLimit()` + `audio/m4a` MIME) | Minimal patch on only the 5 cookie-gated routes | Fixes Android `401 Unauthorized` on the 5 cookie-only routes AND closes an unauthenticated/unthrottled Gemini abuse gap on the other 10 routes. |
| **D6** | Finance Privacy & DB Security | **Android FBE + `expo-secure-store` (tokens) + Android `BiometricPrompt` lock** on Finance & Data Vault | Full SQLCipher DB encryption | Preserves < 50ms DB cold-open latency and zero key-recovery fragility while gating sensitive Finance UI & JSON backups behind hardware biometrics. |

---

## 1. Repository Audit Evidence & Portability Classification

### 1.1 Verified Baseline & Repo Realities
Audited directly from [package.json](file:///c:/Users/abhis/Downloads/HabitFlow/package.json), [next.config.ts](file:///c:/Users/abhis/Downloads/HabitFlow/next.config.ts), [tsconfig.json](file:///c:/Users/abhis/Downloads/HabitFlow/tsconfig.json), [vitest.config.ts](file:///c:/Users/abhis/Downloads/HabitFlow/vitest.config.ts), [jest.config.js](file:///c:/Users/abhis/Downloads/HabitFlow/jest.config.js), [vercel.json](file:///c:/Users/abhis/Downloads/HabitFlow/vercel.json), and `.github/workflows/*`:

- **Runtime Stack:** Next.js `^16.2.6` (`output: 'standalone'`, `--webpack`), React `19.2.3`, TypeScript `^5` (`strict: true`, `moduleResolution: "bundler"`), Tailwind CSS `^4`, Zod `^4.6.7`, Zustand `^5.0.10`, Dexie `^4.2.1`, `@supabase/supabase-js` `^2.91.0`, `@supabase/ssr` `^0.8.0`, `@google/genai` `^1.39.0`, `date-fns` `^4.1.0`, `chrono-node` `^2.9.0`, `uuid` `^13.0.0`, Recharts `^3.7.0`, Framer Motion `^12.27.5`, Radix UI (12 primitives), Sonner `^2.0.7`. Node `22` in CI.
- **Measured Codebase Size:** **678 non-test `.ts`/`.tsx` files — 113,727 LOC** total:
  - `src/lib/`: **284 files, 52,970 LOC** (including server-only `src/lib/mcp/` 74 files / 13,576 LOC, `src/lib/ai/` 18 files / 4,016 LOC, `src/lib/security/` 2 files / 272 LOC, client `src/lib/stores/` 73 files / 11,262 LOC, `src/lib/sync/` 31 files / 6,077 LOC, pure domain libs + root helpers ~17,767 LOC).
  - `src/components/`: **333 files, 55,445 LOC** (includes 23 extracted controller/view-model hooks = **4,251 LOC** and 6 domain service/logic files = **1,220 LOC**).
  - `src/app/`: **55 files, 4,466 LOC** (App Router pages + 15 `/api/ai/*`, 4 `/api/mcp/*`, 3 `/api/oauth/*`, 1 `/api/cron/*`).
  - `src/providers/`: **3 files, 704 LOC** | `src/hooks/`: **3 files, 142 LOC**.
- **Critical Corrections Verified From Code (Preventing Bad Assumptions):**
  1. **Test Runner Reality:** [package.json](file:///c:/Users/abhis/Downloads/HabitFlow/package.json#L10) runs **Vitest** (`"test": "vitest run"`), [tsconfig.json](file:///c:/Users/abhis/Downloads/HabitFlow/tsconfig.json#L24) sets `"types": ["vitest/globals"]`, [dexie-mutations.test.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/__tests__/dexie-mutations.test.ts#L1) imports `'vitest'`, and [codecov.yml](file:///c:/Users/abhis/Downloads/HabitFlow/.github/workflows/codecov.yml#L30) executes Vitest. [jest.config.js](file:///c:/Users/abhis/Downloads/HabitFlow/jest.config.js) is legacy/unwired (has a `setupFilesAfterSetup` typo and references uninstalled `@swc/jest`). **Convention going forward:** Keep **Vitest** for `apps/web` and all shared TS `packages/*`; use **Jest (`jest-expo`)** for `apps/mobile` (React Native's native test runner).
  2. **Zero `dexie-react-hooks`:** `useLiveQuery` has **0 matches** across all 678 files. UI reactivity flows 100% through **Zustand v5**, and only **58 non-test files** import [db.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/db.ts) (36 in `src/lib/stores/`, 14 in `src/lib/sync/`, 5 UI/settings utilities, 3 lib utilities).
  3. **AI 2.0 Is Already Shipped:** All 4 AI 2.0 engines ([universal-capture.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/ai/graphs/universal-capture.ts), [finance-qa-loop.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/ai/tools/finance-qa-loop.ts) + [codeact-math.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/ai/tools/codeact-math.ts), [coach-swarm-graph.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/ai/graphs/coach-swarm-graph.ts), [weekly-review.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/ai/graphs/weekly-review.ts)) are already live in `src/lib/ai/`.
  4. **27 Synced Tables (Schema v19):** [db.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/db.ts) and [realtime-registrar.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engine-helpers/realtime-registrar.ts#L4-L32) manage **27 tables**, superseding the outdated 8-table list in [knowledge-sync-engine.md](file:///c:/Users/abhis/Downloads/HabitFlow/docs/ai/implementation/knowledge-sync-engine.md).
  5. **`tokens.css` Uses `oklch(...)`:** All 6 themes × Light/Dark + 7 accent overrides in [tokens.css](file:///c:/Users/abhis/Downloads/HabitFlow/src/app/styles/tokens.css) (825 LOC) and [themes.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/themes.ts) (244 LOC) use `oklch(...)`, which Android React Native cannot parse natively.

### 1.2 Exact Bucket A / Bucket B / Bucket C Audit (Verified Real Imports)

Every audited engine, store layer, and all 23 headless controller hooks classified strictly by their **verified imports and globals**:

#### Bucket A — 100% Portable Now (`packages/core` & `packages/ai-contracts`)
Zero DOM, zero `next/*`, zero `dexie`, zero `window`/`localStorage`. *(Note: `life-os-*.ts` and `credit-card-cycles.ts` were manually verified to use `window` solely as a local `AnalyticsRangeWindow` / `CreditCardCycleWindow` parameter name, not browser `window`! One minor cleanup: extract `getIstIsoDate` / `getIstMonthKey` out of [config.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/mcp/config.ts#L73-L88) into `packages/core/src/date/ist.ts` so pure analytics/finance engines don't pull MCP server config, and inject a tiny `generateUuid()` utility in `sms-parser.ts` / `sms-import-helpers.ts` for Hermes safety.)*

| Module / Directory | Exact Verified Files | LOC | External Imports |
|---|---|---:|---|
| Core Types & Constants | [types.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/types.ts), [workspace-modules.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/workspace-modules.ts), [date-format.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/date-format.ts), [goal-templates.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/goal-templates.ts), [avatars.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/avatars.ts), [quotes.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/quotes.ts), [habit-form-helpers.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/habits/habit-form-helpers.ts) | 2,241 | None |
| Habit Calculations | `src/lib/calculations/*` (5 files: `analytics-and-score.ts`, `date-and-schedule.ts`, `index.ts`, `rates-and-stats.ts`, `streaks.ts`) | 956 | `date-fns` |
| Life OS Analytics Engines | [life-os-aggregator.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/analytics/life-os-aggregator.ts), `life-os-finance.ts`, `life-os-fitness.ts`, `life-os-habits.ts`, `life-os-intelligence.ts`, `life-os-types.ts`, `year-in-review-metrics.ts` (7 files) | 1,372 | Pure TS + `date-fns` |
| Cross-Domain Intelligence | `src/lib/intelligence/*` (6 files: `cross-domain-insights.ts`, `insight-types.ts`, 4 `insight-modules/*`) | 1,127 | Pure TS |
| Finance Pure Engines | [anomalies.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/finance/anomalies.ts), `budget-helpers.ts`, `credit-card-cycle-helpers.ts`, `credit-card-cycles.ts`, `forecast.ts`, `payday.ts`, `qa-analyzer.ts`, `qa-handlers-core.ts`, `qa-handlers-lifeos.ts`, `shared-analytics.ts`, [sms-extractors.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/finance/sms-extractors.ts), [sms-parser.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/finance/sms-parser.ts), `sms-import-helpers.ts`, `statement-cycle-helpers.ts`, `analytics-modules/net-worth-and-debt.ts` (15 files) | 2,965 | Pure TS (`generateUuid()` polyfill for 2 SMS files) |
| Fitness Pure Engines | `analytics-body.ts`, `analytics-supplements.ts`, `exercise-library.ts`, `gym-workout-helpers.ts`, `meal-estimator.ts`, `meal-finance-matcher.ts`, `shared-analytics.ts`, `supplement-match-helpers.ts`, `supplement-meal-bridge.ts` (9 files) | 1,809 | Pure TS |
| Universal Quick Capture Parser | `src/lib/quick-capture/*` (6 files: `parser-types.ts`, `parser.ts`, `universal-parser.ts`, 3 `parser-modules/*`) | 1,167 | `chrono-node` (pure JS, RN-safe) |
| AI Contracts & Schemas | [schemas.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/ai/schemas.ts), [types.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/ai/types.ts), `graphs/capture-state.ts`, `graphs/coach-swarm-types.ts` | ~950 | `zod` |
| Extracted Component Engines | [alert-computation.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/alerts/alert-computation.ts), [alert-finance-collectors.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/alerts/alert-finance-collectors.ts), [debt-payoff-sim.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/trackers/debt-payoff-sim.ts), [bill-calendar-events.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/trackers/bill-calendar-events.ts), [weekly-review-analytics.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/dashboard/weekly-review/weekly-review-analytics.ts) (5 files) | 1,027 | `date-fns` |
| Sync Conflict & Merge Core | [conflict-resolution.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/conflict-resolution.ts), [fitness-daily-merge.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engines/fitness-daily-merge.ts), [fitness-mappers.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engines/fitness-mappers.ts), [habits-sync-mappers.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engines/habits-sync-mappers.ts), [settings-sync-mappers.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engines/settings-sync-mappers.ts), [column-fallback.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engines/column-fallback.ts) | ~1,150 | Pure TS |
| **Bucket A Subtotal** | **~66 files** | **~14,764 LOC** | **100% immediately portable** |

#### Bucket B — Portable With Thin DI Adapters (`packages/storage`, `packages/sync-engine`, `packages/controllers`)
Pure business state & logic coupled only to swappable runtime boundaries (`@/lib/db`, `sonner`, `next/navigation`, `localStorage`, `@/hooks/use-feedback`, `fetch('/api/...')`, `AuthContext`).

**Required Dependency-Injection Interfaces (in `packages/core/src/adapters.ts`):**
- **`LocalDatabaseAdapter`:** Typed 27-table CRUD/query/transaction contract with automatic `isDirty = true` + `generationCounter++` hook parity (implemented by `DexieAdapter` on Web, `ExpoSqliteDrizzleAdapter` on Android).
- **`KeyValueStorageAdapter`:** Async/sync KV store for theme, sync watermarks, pending queue, UPI ID (`localStorage` on Web, `expo-sqlite/kv-store` or MMKV on Android).
- **`NotifierAdapter`:** `{ success, error, warning, info }` (`sonner` on Web, native toast / `burnt` or Reanimated snackbar on Android).
- **`NavAdapter`:** `{ push(path), replace(path), back() }` (`next/navigation` on Web, `expo-router` on Android).
- **`SensoryAdapter`:** All 9 `SensoryEventType` triggers (`tap`, `toggle`, `complete`, `uncheck`, `success`, `milestone`, `warning`, `error`, `coin`) + prefs (`WebAudio/Vibrate` on Web, `expo-haptics` + `expo-audio` on Android).
- **`ApiClientAdapter`:** Authenticated `postJson(path, body)` injecting `NEXT_PUBLIC_API_BASE_URL` + `Authorization: Bearer <token>` on Android vs relative same-origin cookies on Web.
- **`PlatformCapabilitiesAdapter`:** `{ shareText, readClipboard, pickImagesAsBase64, exportJsonFile, isOnline, onForegroundResume }` replacing `navigator.clipboard`, `FileReader`, `HTMLInputElement`, and `window.addEventListener('online')`.

| Module / Hook | Verified File | LOC | Exact Platform Couplings Found | Adapters Needed |
|---|---|---:|---|---|
| Zustand Stores (All 6 Domains + Mediator) | `src/lib/stores/*` (73 files) | 11,262 | `@/lib/db`, `getSupabaseClient()`, `localStorage`, `window.dispatchEvent` | `LocalDatabaseAdapter`, `KeyValueStorageAdapter`, `EventBus` |
| Sync Coordinator & Domain Engines | `src/lib/sync/*` remaining 25 files | ~4,927 | `@/lib/db`, `getSupabaseClient()`, `localStorage`, `window` online/visibility | `LocalDatabaseAdapter`, `KeyValueStorageAdapter`, `NetworkLifecycleAdapter` |
| Dashboard View Models (2) | [useDashboardDomains.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/dashboard/sections/useDashboardDomains.ts), [useDashboardViewModel.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/dashboard/sections/useDashboardViewModel.ts) | 281 | Zustand stores, `auth-provider`, `sync-provider` | Shared Zustand stores + `AuthSessionAdapter` |
| Finance Overview Controller | [useFinanceOverviewController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/dashboard/finance-overview/useFinanceOverviewController.ts) | 120 | `next/navigation`, `sonner`, `useFeedback`, Zustand | `NavAdapter`, `NotifierAdapter`, `SensoryAdapter` |
| Weekly Review Controller | [useWeeklyReviewController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/dashboard/weekly-review/useWeeklyReviewController.ts) | 291 | `sonner`, `fetch('/api/ai/weekly-review')`, Zustand | `NotifierAdapter`, `ApiClientAdapter` |
| Coach Controller | [useCoachController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/dashboard/ai-coach/useCoachController.ts) | 182 | `sonner`, `auth-provider`, `fetch('/api/ai/coach')`, Zustand | `NotifierAdapter`, `ApiClientAdapter`, `AuthSessionAdapter` |
| Pomodoro Controller | [usePomodoroController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/dashboard/premium/pomodoro/usePomodoroController.ts) | 126 | `next/navigation`, `sonner`, `sensory-engine`, `document.title`, `window` listeners | `NavAdapter`, `NotifierAdapter`, `SensoryAdapter`, `BackgroundTimerAdapter` |
| Transaction Form & Smart Capture (3) | [useAddTransactionForm.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/transaction-modal/useAddTransactionForm.ts), [useTxSmartCapture.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/transaction-modal/useTxSmartCapture.ts), [tx-capture-service.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/transaction-modal/tx-capture-service.ts) | 705 | `sonner`, `HTMLInputElement`/`FileReader`, `fetch('/api/ai/*')`, `crypto.randomUUID`, Zustand | `NotifierAdapter`, `ApiClientAdapter`, `PlatformCapabilitiesAdapter` |
| Budget & Statement History (2) | [useMonthlyBudgetController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/budget/useMonthlyBudgetController.ts), [useStatementHistoryController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/credit-cards/history/useStatementHistoryController.ts) | 245 | `sonner`, `document` focus helper, Zustand | `NotifierAdapter` (strip minor DOM focus ref) |
| SMS Import Controller | [useSmsImportController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/finance/sms-import/useSmsImportController.ts) | 342 | `sonner`, `navigator.clipboard`, `FileReader`, `window`, `fetch` | `NotifierAdapter`, `PlatformCapabilitiesAdapter`, `ApiClientAdapter` |
| Fitness Controllers (4) | [useFuelTabController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/fitness/fuel/useFuelTabController.ts), [useGymWorkoutController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/fitness/gym/useGymWorkoutController.ts), [useRoutineQuitController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/fitness/routine/useRoutineQuitController.ts), [useSupplementsRoiController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/fitness/supplements/useSupplementsRoiController.ts) | 716 | `sonner`, `useFeedback`, Zustand (`useRoutineQuitController` also calls `db` + `lucide-react` icon names in `routine-quit-helpers.ts`) | `NotifierAdapter`, `SensoryAdapter`, `LocalDatabaseAdapter`, icon-name string enum |
| Goal & Habit Form/Row Controllers (3) | [useGoalFormController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/goals/form/useGoalFormController.ts), [useHabitFormController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/habits/form/useHabitFormController.ts), [useHabitRowController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/habits/row/useHabitRowController.ts) | 479 | `next/navigation`, `sonner`, `useFeedback`, Zustand | `NavAdapter`, `NotifierAdapter`, `SensoryAdapter` |
| Quick Capture & Life OS Hook (2) | [useQuickCaptureController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/quick-capture/useQuickCaptureController.ts), [use-life-os-analytics.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/analytics/use-life-os-analytics.ts) | 424 | `sonner`, `HTMLInputElement` ref, `fetch('/api/ai/universal-capture')`, Zustand | `NotifierAdapter`, `ApiClientAdapter` |
| Settings & Settlement Helpers (3) | [useSettingsPageController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/settings/sections/useSettingsPageController.ts), [settlement-share.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/finance/settlement-share.ts), [finance-bridge.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/fitness/finance-bridge.ts) | 611 | `@/lib/db`, `localStorage`, `sonner`, `window` | `LocalDatabaseAdapter`, `KeyValueStorageAdapter`, `NotifierAdapter` |
| Habit Grid / Task Card / Year-in-Review (Split Logic Only) | [useHabitGridController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/habits/grid/useHabitGridController.ts) (180 L), [useTaskCardController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/tasks/card/useTaskCardController.ts) (223 L), [useYearInReviewController.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/analytics/year-in-review/useYearInReviewController.ts) (242 L) | 645 (~60% logic extractable) | `@dnd-kit/*` + `HTMLDivElement` (Grid), `framer-motion` swipe drag (TaskCard), `html2canvas`/`HTMLCanvasElement` share capture (YearInReview) | Extract pure state/mutation core (~390 LOC) to Bucket B; keep DOM gesture/canvas refs in Web (Bucket C) |
| **Bucket B Subtotal** | **~123 files** | **~21,163 LOC** | **Portable via 7 lightweight DI interfaces** |

#### Bucket C — Web-Only UI & Server-Only Code (Keep in `apps/web`, Reimplement UI Natively on Android)
- **Web Presentation Components (~304 files, ~49,974 LOC):** Radix Dialog/Popover/Select/Tabs wrappers (`src/components/ui/*`), Recharts visualizations (`SpendingTrendChart`, `OverviewCategoryDonut`, `BodyTrendCharts`, `Analytics` tabs), Framer Motion + `@dnd-kit` drag-and-drop layouts, HTML tables, [MobileNav.tsx](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/layout/MobileNav.tsx), [ConflictResolver.tsx](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/sync/ConflictResolver.tsx), [SyncStatusBadge.tsx](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/sync/SyncStatusBadge.tsx), [SyncStatusPanel.tsx](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/sync/SyncStatusPanel.tsx), [UnifiedAlertManager.tsx](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/alerts/UnifiedAlertManager.tsx).
- **Next.js App Router & Server-Only Backend (~147 files, ~27,826 LOC):** `src/app/*` pages & Route Handlers, `src/middleware.ts`, `src/lib/mcp/*` (74 files, 13,576 LOC), `src/lib/ai/` server graphs/Gemini failover (`~3,066 LOC`), `src/lib/security/*`, Web `dexie` bootstrap (`src/lib/db.ts`), `src/lib/feedback/sensory-engine.ts`.

---

## 2. Architecture Decision & Trade-Off Matrix

### Measured Reuse Potential (From Step 1 Audit)
Excluding server-only backend code (`src/lib/mcp/*`, server `src/lib/ai/*`, `src/lib/security/*`, `src/app/api/*` ≈ 19,500 LOC), HabitFlow's **client codebase is ~94,200 LOC**:
- **Bucket A (Immediate 100% Shared):** ~66 files / **~14,764 LOC (15.7% of client LOC)**
- **Bucket B (Shared via 7 Thin Adapters):** ~123 files / **~21,163 LOC (22.5% of client LOC)**
- **Total Shared Across Web + Android:** **~189 files / ~35,927 LOC (~38.1% of client LOC; ~85%+ of all non-UI business logic, stores, calculations, parsers, and sync code!)**

### Path Comparison Matrix (Android-Only Evaluation)

| Dimension | **Option A: Expo (RN New Arch) + Turborepo Monorepo** *(Selected — D1)* | **Option B: Capacitor Android Wrapper** *(Evaluated & Rejected)* |
|---|---|---|
| **Shared Client Code** | **~189 files / ~35,927 LOC (~38.1% total, ~85%+ business logic)** shared natively via `packages/*` | ~95% web bundle reused inside Android WebView |
| **Android UX & 60fps Ceiling** | **True native views:** `@shopify/flash-list`, `@gorhom/bottom-sheet`, Reanimated UI-thread 60fps, Skia charts, native keyboard/back-gesture handling | Bounded by Chromium WebView; heavy finance ledgers, sticky habit grids, and bottom sheets still suffer DOM reflow / soft-keyboard resize quirks |
| **Offline Storage Durability** | **Native `expo-sqlite` + Drizzle ORM** on Android filesystem (zero browser eviction risk, < 50ms cold reads) | IndexedDB inside Android WebView can be cleared on low-storage pressure unless rewritten onto `@capacitor-community/sqlite` (which requires the same `LocalDatabaseAdapter` work anyway!) |
| **Android Native Superpowers** | First-class Kotlin Expo Modules / Config Plugins for `READ_SMS`, `NotificationListenerService`, `react-native-health-connect`, `react-native-android-widget`, `expo-camera`, `expo-local-authentication`, `expo-notifications` | Possible via custom Capacitor Kotlin plugins, but Android Home Screen Widgets still must be authored natively, and background JS execution inside a dead WebView is fragile |
| **Time to Daily-Driver APK** | **6–8 weeks** across 6 parallel `/swarm` phases (Phase 0–4 MVP, Phase 5 V1.1) | 1–2 weeks for initial WebView wrapper, +3–4 weeks for SQLite/SMS/Widget Kotlin bridges (net savings shrink fast) |
| **Long-Term Maintenance** | Two thin declarative UI shells (`apps/web` + `apps/mobile`) over ONE shared logic/store/sync core | One UI, but perpetual CSS/WebView/safe-area/keyboard hacks and zero native gesture polish |

**Verdict:** Because Wave-1 and Wave-2 already extracted 23 headless controllers, 73 modular Zustand store files, and 66 pure-TS engines (with **zero** `dexie-react-hooks` coupling), skipping Capacitor and going straight to **Expo (React Native New Architecture) + Turborepo** captures maximum engineering leverage without paying double migration tax.

---

## 3. Target Monorepo Topology & Dependency Rules

### 3.1 Folder Tree (`npm` Workspaces + Turborepo)

```text
HabitFlow/
├── package.json                       # Root npm workspaces + turbo scripts (preserves package-lock.json)
├── turbo.json                         # Cached pipeline: typecheck, lint, test, build
├── tsconfig.base.json                 # Shared strict TS config (strict: true, target: ES2022)
├── vercel.json                        # Root Directory / buildCommand pointing to apps/web (zero-breakage)
├── apps/
│   ├── web/                           # Existing Next.js 16 app (moved incrementally in Phase 0)
│   │   ├── src/                       # Web-only UI, App Router pages, /api/ai/*, /api/mcp/*, Dexie adapter
│   │   ├── next.config.ts             # transpilePackages: ['@habitflow/*']
│   │   ├── vitest.config.ts
│   │   └── package.json
│   └── mobile/                        # Android-only Expo SDK 53+ (RN New Arch, Hermes, Kotlin plugins)
│       ├── app/                       # Expo Router file-based routes ((tabs), modals, auth, settings)
│       ├── components/                # NativeWind + FlashList + BottomSheet + Victory Skia UI
│       ├── db/                        # Expo SQLite + Drizzle schema (27 tables), migrations, adapter
│       ├── native-modules/            # Custom Expo Kotlin modules (sms-reader, notification-listener, widget-bridge)
│       ├── plugins/                   # Expo config plugins (AndroidManifest permissions, services, Health Connect)
│       ├── maestro/                   # Maestro Android E2E YAML flows
│       ├── app.config.ts              # Strictly android-only config (package: tech.habitflow.app)
│       ├── eas.json                   # development, preview, production-apk (Android APK + EAS Update)
│       ├── metro.config.js            # Monorepo workspace root + symlink/node_modules resolution
│       └── package.json
└── packages/
    ├── core/                          # @habitflow/core — Bucket A pure TS (types, calculations, analytics, finance/fitness/SMS/capture parsers, adapters.ts)
    ├── ai-contracts/                  # @habitflow/ai-contracts — Zod schemas, AI request/response types, ApiClientAdapter
    ├── storage/                       # @habitflow/storage — LocalDatabaseAdapter interface + shared 27-table repository helpers & parity test suite
    ├── sync-engine/                   # @habitflow/sync-engine — SyncCoordinator, 9 domain synchronizers, conflict-resolution, fitness-daily-merge, column-fallback
    ├── controllers/                   # @habitflow/controllers — Shared Zustand stores (73 files) + 23 headless controller hooks via DI Context
    └── ui-tokens/                     # @habitflow/ui-tokens — Canonical 6 themes × Light/Dark + 7 accents -> Web oklch CSS + Android sRGB Hex/NativeWind
```

### 3.2 Workspace, TypeScript, Metro & Boundary Config

```json
// Root package.json (key sections)
{
  "name": "habitflow-monorepo",
  "private": true,
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "dev:web": "turbo run dev --filter=@habitflow/web",
    "dev:mobile": "npm --workspace=@habitflow/mobile run start:android",
    "typecheck": "turbo run typecheck",
    "lint": "turbo run lint",
    "test": "turbo run test",
    "build:web": "turbo run build --filter=@habitflow/web"
  }
}
```

```json
// turbo.json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build:tokens": { "outputs": ["dist/**", "generated/**"] },
    "typecheck": { "dependsOn": ["^build:tokens"], "outputs": [] },
    "lint": { "outputs": [] },
    "test": { "dependsOn": ["^build:tokens"], "outputs": ["coverage/**"] },
    "build": { "dependsOn": ["^build:tokens", "^build"], "outputs": [".next/**", "dist/**"] }
  }
}
```

- **Metro Monorepo Config (`apps/mobile/metro.config.js`):** Configure `watchFolders = [monorepoRoot]`, `config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules'), path.resolve(monorepoRoot, 'node_modules')]`, and `config.resolver.disableHierarchicalLookup = false` (required for hoisted `npm` workspaces on Windows). Add `react-native-get-random-values` + `expo-crypto` entry polyfill for `crypto.randomUUID()`.
- **Next.js Transpilation (`apps/web/next.config.ts`):** Add `transpilePackages: ['@habitflow/core', '@habitflow/ai-contracts', '@habitflow/storage', '@habitflow/sync-engine', '@habitflow/controllers', '@habitflow/ui-tokens']`.
- **Hard Dependency Rules (Enforced via ESLint `no-restricted-imports` + `tsconfig.json`):**
  1. `packages/core` & `packages/ai-contracts`: **FORBIDDEN** from importing `react`, `react-dom`, `react-native`, `next/*`, `dexie`, `expo-*`, `sonner`, or referencing `window`/`document`/`localStorage`.
  2. `packages/storage` & `packages/sync-engine`: **FORBIDDEN** from importing `react-dom`, `next/*`, `dexie`, `expo-sqlite`, or UI libraries (only `LocalDatabaseAdapter` + `@supabase/supabase-js`).
  3. `packages/controllers`: May import `react`, `zustand`, `@habitflow/core`, `@habitflow/storage`, `@habitflow/sync-engine`, `@habitflow/ai-contracts`; **FORBIDDEN** from importing `react-dom`, `next/*`, `dexie`, `sonner`, `@radix-ui/*`, `framer-motion`, or `react-native`.
  4. `apps/mobile`: **FORBIDDEN** from importing anything from `apps/web` or `next/*` or `dexie`.

```mermaid
flowchart TD
  Web["apps/web (Next.js 16 + Dexie + Tailwind)"] --> Controllers["packages/controllers (Zustand + 23 Hooks)"]
  Mobile["apps/mobile (Expo Android + SQLite + NativeWind)"] --> Controllers
  Web --> Tokens["packages/ui-tokens (oklch CSS / sRGB Hex)"]
  Mobile --> Tokens
  Controllers --> Sync["packages/sync-engine (27-Table Sync)"]
  Controllers --> Storage["packages/storage (LocalDatabaseAdapter)"]
  Controllers --> AI["packages/ai-contracts (Zod + API Client)"]
  Sync --> Storage
  Sync --> Core["packages/core (Pure TS Engines + Types)"]
  Storage --> Core
  AI --> Core
```

### 3.3 Zero-Breakage Guarantee for `apps/web`
- During **Phase 0**, move Web into `apps/web` cleanly (updating [vercel.json](file:///c:/Users/abhis/Downloads/HabitFlow/vercel.json) and GitHub Actions working directory), or use incremental workspace re-exports so every existing `@/lib/*` import continues resolving without a big-bang rewrite.
- After **every single phase**, `apps/web` must pass: `npx tsc --noEmit`, `npm test` (Vitest 55+ suites / 401+ tests), `npm run build` (`next build --webpack`), Playwright E2E, and CodeScene delta gate.

---

## 4. Data Layer & Offline Sync Parity Plan (Dexie ↔ Expo SQLite ↔ Supabase)

### 4.1 Why Expo SQLite + Drizzle ORM Wins (D3)
- **Expo SQLite (`expo-sqlite` next-gen JSI synchronous/async API) + Drizzle ORM (`drizzle-orm/expo-sqlite`):** Zero external SaaS cost, compiles directly on Android with zero native C++ build fragility, supports SQLite `WAL` mode + `PRAGMA foreign_keys = OFF` (matching Dexie's flexible offline sync order) + atomic `withTransactionAsync`, and lets us implement `LocalDatabaseAdapter` with **100% parity** against our existing 31 files in `src/lib/sync/`.
- **Why NOT PowerSync or WatermelonDB:** PowerSync adds a third-party managed sync server and conflicts with Web's custom Dexie sync engine (causing split-brain rules unless Web is rewritten too). WatermelonDB mandates a custom Supabase pull/push RPC protocol, throwing away our battle-tested `SyncCoordinator`, `upsertRowsWithColumnFallback` (PostgREST schema-drift resilience), and `fitness-daily-merge.ts`.

### 4.2 Exact 27-Table Mapping (Dexie v19 ↔ Expo SQLite / Drizzle ↔ Supabase)

All 27 tables from [db.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/db.ts#L54-L437) and [realtime-registrar.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engine-helpers/realtime-registrar.ts#L4-L32):

| # | Domain | Dexie Table (`db.ts` v19) | SQLite / Supabase Table | Key Compound & Secondary Indexes (SQLite DDL) | Delete / Tombstone Rule | Conflict & Merge Rule |
|---|---|---|---|---|---|---|
| 1 | Core | `habits` | `habits` | `(user_id, archived, order_index)`, `(user_id, updated_at)` | Soft archive (`archived=1`, `archived_at`) | `generation_counter` > local; dedup by `name+category` |
| 2 | Core | `completions` | `completions` | `UNIQUE(habit_id, date)`, `(user_id, date)`, `(user_id, updated_at)` | Hard/status reset | `generation_counter` > local; `onConflict: habit_id,date` |
| 3 | Core | `goals` | `goals` | `(user_id, archived)`, `(user_id, status)`, `(user_id, updated_at)` | Hard delete (cascades `milestones`) | `generation_counter` > local; dedup by `lower(title)` |
| 4 | Core | `milestones` | `milestones` | `(goal_id, order_index)`, `(user_id, updated_at)` | Hard delete | `generation_counter` > local |
| 5 | Core | `userSettings` | `user_settings` | `UNIQUE(user_id)` | None (singleton per user) | `generation_counter` > local + `mergeGamificationFields` (`Math.max` XP/gems/level) |
| 6 | Core | `tasks` | `tasks` | `(user_id, status)`, `(parent_task_id)`, `(user_id, updated_at)` | Soft archive (`status='archived'`, recursive children) | `generation_counter` > local |
| 7 | Core | `moodLogs` | `mood_logs` | `UNIQUE(user_id, date)`, `(user_id, updated_at)` | None | `generation_counter` then `updated_at`; same-date dedup |
| 8 | Finance | `financeCategories` | `finance_categories` | `(user_id, slug)`, `(user_id, archived, order_index)` | Soft `deleted_at` + `is_archived` | `shouldApplyRemote` + `resolveCategoryConflict` (remaps tx `categoryId`) |
| 9 | Finance | `financeAccounts` | `finance_accounts` | `(user_id, type, archived)` | Soft `deleted_at` + `is_archived` | `shouldApplyRemote` + `resolveAccountConflict` (dedups zero-balance defaults) |
| 10 | Finance | `financeTransactions` | `finance_transactions` | `(user_id, month_key)`, `(user_id, date)`, `(account_id)`, `(category_id)`, `(split_group_id)`, `(paid_statement_id)` | `deleted_at` tombstone -> remote delete (`deleteOnTombstone`) | `shouldApplyRemote` (`gen` then `updated_at`) |
| 11 | Finance | `financeBudgets` | `finance_budgets` | `(user_id, month_key)` | `deleted_at` tombstone | `shouldApplyRemote` (`payday` tag note compatibility) |
| 12 | Finance | `monthlyCommitments` | `monthly_commitments` | `(user_id, is_active, due_day_of_month)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 13 | Finance | `debtRecords` | `debt_records` | `(user_id, direction, status, bucket_type)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 14 | Finance | `debtInstallments` | `debt_installments` | `(user_id, debt_id)`, `(transaction_id)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 15 | Finance | `emiTrackers` | `emi_trackers` | `(user_id, status, billing_day_of_month)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 16 | Finance | `financeSipPlans` | `finance_sip_plans` | `(user_id, is_active, sip_day_of_month)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 17 | Finance | `financeCategorizationRules` | `finance_categorization_rules` | `(user_id, is_active, category_id)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 18 | Finance | `financeRecurringBills` | `finance_recurring_bills` | `(user_id, is_active, due_day_of_month)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 19 | Finance | `financeNetWorthSnapshots` | `finance_net_worth_snapshots` | `(user_id, month_key)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 20 | Finance | `creditCardStatements` | `credit_card_statements` | `UNIQUE(account_id, cycle_key)`, `(user_id, status, due_date)` | `deleted_at` tombstone | `shouldApplyRemote` |
| 21 | Fitness | `fitnessProfiles` | `fitness_profiles` | `(user_id)` | Soft `deleted_at` | `isDirty` guard + `shouldApplyRemoteRecord` |
| 22 | Fitness | `fitnessDailyLogs` | `fitness_daily_logs` | `UNIQUE(user_id, date)` | Soft `deleted_at` | **Field-level `mergeDailyLogWithRemote`** (`Math.max` on `waterMl` & `steps`, recency on scalars) |
| 23 | Fitness | `mealTemplates` | `meal_templates` | `(user_id, is_pinned, order_index)` | Soft `deleted_at` | `isDirty` guard + `shouldApplyRemoteRecord` |
| 24 | Fitness | `mealLogs` | `meal_logs` | `(user_id, date)`, `(linked_transaction_id)` | Soft `deleted_at` | `isDirty` guard + `shouldApplyRemoteRecord` |
| 25 | Fitness | `workoutSessions` | `workout_sessions` | `(user_id, date)`, `(workout_type)` | Soft `deleted_at` | `isDirty` guard + `shouldApplyRemoteRecord` |
| 26 | Fitness | `supplementInventory` | `supplement_inventory` | `(user_id, is_active, anchor_block)` | Soft `deleted_at` | `isDirty` guard + `shouldApplyRemoteRecord` |
| 27 | Fitness | `supplementLogs` | `supplement_logs` | `(user_id, date)`, `(supplement_id)` | Soft `deleted_at` | `isDirty` guard + `shouldApplyRemoteRecord` |

*Plus 2 mobile-local-only internal tables:*
- `_sync_outbox`: Durable SQLite replacement for `localStorage['habit_sync_pending']` (`PendingOperation` queue — never lost on Android process kill!).
- `_kv_meta`: Durable key-value table for sync watermarks (`habit_sync_last_at_<userId>`, `sync_version_<userId>`), theme/accent prefs, and SMS/Notification ingestion deduplication hashes (`sms_dedup_hash`).

### 4.3 Simultaneous Web + Android Sync Safety
- **Exact Hook Parity:** Every `ExpoSqliteTableAdapter.add()` and `.update()` replicates [db.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/db.ts#L439-L460):
  - On `add(obj)`: if `obj.isDirty !== false`, force `isDirty = 1` and `generationCounter = obj.generationCounter ?? 1`.
  - On `update(id, mods)`: if `mods.isDirty === false`, apply cleanly (sync-ack bypass, leaving `generationCounter` unchanged); otherwise increment `generationCounter = existing.generationCounter + 1` and set `isDirty = 1`.
- **JSON Column Normalization:** Nested objects/arrays (`metadata`, `tags`, `scheduledDays`, `subcategories`, `exercises`, `gymScheduleDays`, `hindiAliases`, `restedHabitIds`, `stats`, `unlockedThemes`, `dashboardLayout`, `financialLink`, `fitnessLink`) are stored as SQLite `TEXT` JSON columns with typed Drizzle `$type<T>()` serialization so mobile & web objects are structurally identical.
- **UUID Compatibility:** Replace direct `crypto.randomUUID()` calls inside shared packages with `generateUuid()` (`crypto.randomUUID()` on Web/Node, `expo-crypto.randomUUID()` on Android).
- **Network & Foreground Triggers:** Replace `window.addEventListener('online' | 'focus')` in [lifecycle-listeners.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engine-helpers/lifecycle-listeners.ts) with an injectable `NetworkLifecycleAdapter`: on Android, wire `@react-native-community/netinfo` + React Native `AppState` (`active` transition with existing 60s cooldown) + Supabase Realtime (`postgres_changes` channel reconnected on foreground).

### 4.4 Security & Local Data Protection (D6)
- **Supabase Session Tokens:** Stored exclusively in Android Keystore-backed **`expo-secure-store`** via a custom `SupabaseStorageAdapter` passed into `createClient(url, anonKey, { auth: { storage: secureStoreAdapter, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } })`.
- **Database at Rest:** Relies on Android OS File-Based Encryption (FBE, mandatory on Android 10+) without SQLCipher overhead, preserving < 50ms DB open times.
- **Finance Privacy Lock:** Android `BiometricPrompt` (`expo-local-authentication`) gates entry to the Finance tab and `DataVaultCard` export/wipe, with configurable auto-relock on `AppState` backgrounding (`FLAG_SECURE` screen-capture protection option via `expo-screen-capture` for Finance screens).

### 4.5 1-to-1 Data Layer Parity Test Plan
In `packages/storage/src/__tests__/adapter-parity.test.ts`, run the **exact same Vitest contract suite** against **both** `DexieAdapter` (`fake-indexeddb`) and `SqliteAdapter` (`better-sqlite3` in Node CI, verifying the identical Drizzle SQLite queries used by `expo-sqlite`):
1. Mirrors [dexie-mutations.test.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/__tests__/dexie-mutations.test.ts): create sets `isDirty: true, generationCounter: 1`; sync ack `{ isDirty: false }` preserves counter; subsequent update increments `generationCounter` to `2` and flips `isDirty: true`.
2. Replays [finance-sync.test.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/__tests__/finance-sync.test.ts), [fitness-sync-and-fixes.test.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/__tests__/fitness-sync-and-fixes.test.ts), and [sync-engine-completion.test.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/__tests__/sync-engine-completion.test.ts) against the SQLite adapter.
3. Cross-device simulation test: mutate a `fitnessDailyLog` (`waterMl: 2000`, `steps: 4000`) on Dexie and (`waterMl: 1500`, `steps: 7500`) on SQLite concurrently against a mocked Supabase table -> assert both converge to `{ waterMl: 2000, steps: 7500 }` with zero lost fields.

---

## 5. Auth, Backend Connectivity & AI 2.0 Compatibility

### 5.1 Android Supabase Auth Flow
- **Email / Password:** Direct `supabase.auth.signInWithPassword` / `signUp` with session persisted in `expo-secure-store`.
- **Native Android Google Sign-In:** Use `@react-native-google-signin/google-signin` (native Android Credential Manager / Google Play Services — far smoother than browser OAuth redirects!) -> retrieve Google `idToken` -> `supabase.auth.signInWithIdToken({ provider: 'google', token: idToken })`. Configure Android SHA-1 debug + release fingerprints and Web Client ID in Google Cloud Console & Supabase Auth Providers.
- **Password Reset Deep Link:** Register Android custom scheme `habitflow://auth/reset-password` in `app.config.ts` (`scheme: "habitflow"`) and add `habitflow://**` to Supabase Auth Redirect URLs; handle incoming URI in `apps/mobile/app/auth/reset-password.tsx` via `expo-linking` + `supabase.auth.setSession` / `exchangeCodeForSession`.
- **Session Refresh Lifecycle:** Attach `AppState.addEventListener('change', ...)` calling `supabase.auth.startAutoRefresh()` on `active` and `stopAutoRefresh()` on `background`.

### 5.2 Critical Phase 0 Upgrade: Dual Cookie + Bearer JWT Auth on All 15 `/api/ai/*` Routes (D5)

Audit verified that **5 routes** (`coach`, `finance-qa`, `transcribe-audio`, `universal-capture`, `weekly-review`) rely strictly on `createServerSupabaseClient()` cookies (`401` from Android), and **10 routes** (`analyze-goal`, `generate-habit-description`, `generate-milestones`, `generate-subtasks`, `parse-expense`, `personalize-quote`, `prioritize-task`, `recommend-habits`, `scan-receipt`, `suggest-habit-stacks`) currently have **no auth and no `rateLimit()`**.

Create ONE shared server helper `apps/web/src/lib/supabase/api-auth.ts` (~75 LOC, zero breaking changes to Web cookies):

```typescript
// apps/web/src/lib/supabase/api-auth.ts
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from './server';
import { rateLimit, rateLimitResponse, type RateLimitConfig } from '@/lib/security/rate-limit';
import type { Database } from './types';

function extractBearerJwt(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token.trim() : null;
}

export async function authenticateApiRequest(
  req: NextRequest,
  limitConfig: RateLimitConfig = { limit: 25, windowMs: 60_000 }
) {
  const bearerToken = extractBearerJwt(req);
  const supabase = bearerToken
    ? createClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${bearerToken}` } },
        }
      )
    : await createServerSupabaseClient();

  const { data: { user }, error } = bearerToken
    ? await supabase.auth.getUser(bearerToken)
    : await supabase.auth.getUser();

  if (error || !user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const rl = await rateLimit(req, limitConfig);
  if (!rl.success) return { error: rateLimitResponse(rl.retryAfter) };

  return { supabase, user, error: null };
}
```

- **Why RLS & Outbound MCP Stay Intact:** Passing `{ global: { headers: { Authorization: `Bearer ${bearerToken}` } } }` ensures `loadUserExternalMcpSnippets(supabase, user.id)` in `coach` and `finance-qa` executes under the Android user's RLS JWT automatically!
- **Android Audio MIME Fix:** Update [transcribe-audio/route.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/app/api/ai/transcribe-audio/route.ts#L8) `ALLOWED_MIME_PREFIXES` to include `'audio/m4a'`, `'audio/x-m4a'`, and `'audio/aac'` alongside `'audio/mp4'`, and configure Android `expo-audio` recording preset to AAC-LC in `.m4a`/`audio/mp4` (< 4 MB cap).
- **CORS & Middleware:** [middleware.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/middleware.ts#L145) already excludes `/api`, and React Native Android `fetch` does not enforce browser CORS. Web continues sending same-origin cookies automatically.
- **Base URL Configuration:** Mobile reads `EXPO_PUBLIC_API_BASE_URL` (default `https://habitflow.tech`, overridable to LAN IP `http://192.168.x.x:3000` in dev).

### 5.3 AI 2.0 Compatibility & Offline Graceful Degradation
All 4 AI 2.0 pipelines already work out-of-the-box once Bearer JWT auth lands:
1. **Universal Capture Graph (`/api/ai/universal-capture`):** When offline on Android, `useQuickCaptureController` automatically falls back to `@habitflow/core`'s pure-TS `universal-parser.ts` + `chrono-node` — 100% functional on airplanes/subways!
2. **Finance Q&A ReAct Loop (`/api/ai/finance-qa`):** When offline, falls back locally to `@habitflow/core`'s `buildDeterministicFinanceAnswer` (`qa-analyzer.ts`)!
3. **Coach Swarm (`/api/ai/coach`):** Caches latest daily briefing in SQLite `_kv_meta` for instant offline reading.
4. **Weekly Review Graph (`/api/ai/weekly-review`):** Computes full quantitative stats locally via `weekly-review-analytics.ts`, showing an "AI Narrative requires internet — retry when online" banner offline.

---

## 6. Design System & Native UI Replacement Map

### 6.1 Shared Token Pipeline (`packages/ui-tokens`) — Solving the `oklch(...)` Catch
[tokens.css](file:///c:/Users/abhis/Downloads/HabitFlow/src/app/styles/tokens.css) (825 LOC) and [themes.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/themes.ts) (244 LOC) define **6 themes** (`obsidian-mint`, `warm-stone-forest`, `monochrome-cobalt`, `nordic-amber`, `sandstone-terracotta`, `deep-sea-cyan`) × Light/Dark + **7 accent overrides** (`mint`, `forest`, `cobalt`, `amber`, `terracotta`, `cyan`, `ink`) using CSS `oklch(...)`.

- **Architecture:** Author one canonical TypeScript token source in `packages/ui-tokens/src/themes-source.ts` + a deterministic build script (`culori` devDependency) that generates:
  1. `packages/ui-tokens/generated/tokens.css` -> exact `oklch(...)` CSS custom properties consumed by `apps/web` (Tailwind v4 — zero visual regression).
  2. `packages/ui-tokens/generated/native-themes.ts` -> precomputed **sRGB Hex** palettes (`#0b0d0e`, `#10b981`, etc.) consumed by NativeWind v4 `vars()` theme provider + Android `StatusBar` / `NavigationBar` (`expo-navigation-bar` edge-to-edge theming) + Victory Skia chart color arrays!
- **Typography & Spacing:** Map Geist Sans/Mono (`@expo-google-fonts/inter` or bundled Geist `.ttf` via `expo-font`) with `fontVariant: ['tabular-nums']` on all Finance `₹` figures, streaks, and timers.

### 6.2 Exact 1-to-1 Web → Android Native Library Replacement Map

| UI Concern | Web (`apps/web`) | Android Native (`apps/mobile`) | Justification & Pain-Point Fixes |
|---|---|---|---|
| **Navigation & Bottom Bar** | Next.js App Router + [MobileNav.tsx](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/layout/MobileNav.tsx) (5-slot: Home, Fitness/Habits, Center `+` Capture FAB, Finance/Analytics, More Sheet) | **Expo Router** (`Tabs` + Modal Stack + Deep Links `habitflow://...`) + `@gorhom/bottom-sheet` More Drawer | Mirrors exact 5-slot mental model & module visibility flags (`habitOnlyMode`, `showFitness`, `showFinance`, `showTasks`, `showGoals`). Eliminates Web swipe-conflict bugs (`overflow-x-` fixes in `MobileNav.tsx`) and Android soft-nav bar clipping from [mobile-ui-fixes.md](file:///c:/Users/abhis/Downloads/HabitFlow/mobile-ui-fixes.md) via `react-native-safe-area-context`. |
| **High-FPS Lists & Habit Grid** | HTML `div` + `@tanstack/react-virtual` + sticky CSS grid ([mobile-grid-scroll.md](file:///c:/Users/abhis/Downloads/HabitFlow/mobile-grid-scroll.md)) | **`@shopify/flash-list`** + synchronized horizontal `ScrollView` / dedicated **Daily Check-In Card Mode** + **Pinned Month Matrix Mode** | Recycled native Android views eliminate scroll jank on 1,000+ Finance transactions (`ActivityLedgerList`), Friend Ledgers, and Habit Grid; auto-scrolls to Today column on mount without cramped `w-32` clipping. |
| **Modals & Bottom Sheets** | Radix `Dialog` / `Popover` / `Select` (`AddTransactionModal`, `QuickCaptureModal`, `CategoryPickerSheet`) | **`@gorhom/bottom-sheet`** + `expo-haptics` + `KeyboardAvoidingView` (`softwareKeyboardLayoutMode: "resize"`) | Thumb-reachable Android bottom sheets with native swipe-to-dismiss, snap points, and zero Android keyboard overlap. |
| **Charts (Finance, Fitness, Analytics)** | Recharts (`SpendingTrendChart`, `OverviewCategoryDonut`, `BodyTrendCharts`, Pulse tabs) | **`victory-native` (XL, powered by `@shopify/react-native-skia`)** | **Justification vs `react-native-gifted-charts`:** Skia renders directly on Android's GPU at 60fps with smooth gesture scrub tooltips and zero SVG bridge lag on multi-series body/cashflow charts. The ~5 MB Skia `.so` overhead is irrelevant for a personal sideloaded APK (unlike size-constrained Play Store instant apps). |
| **Animations & Sensory Feedback** | Framer Motion + [sensory-engine.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/feedback/sensory-engine.ts) (`useFeedback`) | **`react-native-reanimated` v3** + **`react-native-gesture-handler`** + **`expo-haptics`** + **`expo-audio`** | UI-thread spring animations (matching `motionPresets` in [design-tokens.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/design-tokens.ts#L154-L189)); `SensoryAdapter` maps all 9 `SensoryEventType`s to Android `Haptics.impactAsync`/`notificationAsync` + bundled crisp `.wav` chimes. |
| **Alerts & Notifications** | [UnifiedAlertManager.tsx](file:///c:/Users/abhis/Downloads/HabitFlow/src/components/alerts/UnifiedAlertManager.tsx) + browser `Notification` + `sonner` | **`@habitflow/core` `alert-computation.ts`** + **`expo-notifications`** (Android channels) + Reanimated Toast | True background Android notification channels (Bill/CC due in 3 days, 80% budget envelope, Streak Recovery, Sunday Reset) even when app is closed. |
| **Drag & Drop Reordering** | `@dnd-kit/core` + `@dnd-kit/sortable` | **`react-native-draggable-flatlist`** (gated behind explicit Reorder Mode, matching [PLAN-mobile-10x-performance.md](file:///c:/Users/abhis/Downloads/HabitFlow/docs/PLAN-mobile-10x-performance.md#L93)) | Prevents accidental drags while scrolling vertically on touch screens. |

---

## 7. Feature-by-Feature MVP vs. V1.1 Scope (All 6 Domains)

Both tiers ship as signed Android APKs; **MVP (Phases 0–4)** delivers an everyday full-power Life OS driver, while **V1.1 Fast Follow (Phase 5)** completes deep analytics and remaining Android OS widgets/Health Connect integrations.

| Domain | **MVP — Phases 0–4 (Daily Driver Android APK)** | **V1.1 Fast Follow — Phase 5 (Complete Parity & Deep OS)** |
|---|---|---|
| **Core Shell & Auth** | Splash (< 1.2s), Email/Password + Native Google Sign-In, `habitflow://` Password Reset, 6 Themes × Light/Dark + 7 Accents, 5-Slot Bottom Bar + More Sheet, Sync Status Badge/Panel & Manual Sync, Conflict Resolver modal, Settings & JSON Data Vault, Biometric Finance Lock | Guided Onboarding Wizard & Feature Tour, Automated scheduled Vault cloud/local backup reminders |
| **Dashboard & Quick Capture** | Momentum Hero, Today's Habits/Tasks/Mood Check-In, Finance Overview card, **10-Second Voice + Text Quick Capture** (`/api/ai/transcribe-audio` + `/api/ai/universal-capture` + offline fallback), AI Coach Daily Briefing card | Weekly Review Sunday Reset full interactive wizard (`/api/ai/weekly-review`), Customizable Bento Widget Layout drag-reorder |
| **Habits** | Daily Check-in Cards + Pinned-Name Swipeable Month Grid (auto-scrolled to Today), Quantitative value logging, Rest Day / Streak Freeze / Streak Recovery, Quit Mode + 10-Min Urge Surf timer, Create/Edit Habit Form (all 4 frequency types & anchor blocks) | Habit Share Card PNG generator (`react-native-view-shot`), AI Habit Stack Suggestions & AI Description Generator |
| **Tasks & Focus** | Today/Upcoming/All Tasks list, Subtasks tree, Quick Notes, Priority/Due Date (`chrono-node`), **Background-resilient Pomodoro Timer** (Focus, Short/Long Break, 2-Min Starter, Urge Surf, Gym Rest via `usePomodoroController` + Android Foreground notification) | Eisenhower Matrix 2×2 interactive mobile board, AI Task Prioritizer & AI Subtask Breakdown |
| **Finance (India-First)** | Overview (`₹` safe spend, cashflow, credit utilization), Accounts & Credit Cards (billing cycles, dual-bucket statements, Pay Card, Reconcile), Activity Ledger (`@shopify/flash-list` + filters), **Fast Haptic Add Transaction Bottom Sheet** + Split Transactions, Monthly Budgets + Payday Cycle, Trackers (Bills/Subs, EMIs, SIPs, Commitments, Friends Per-Friend Ledgers + UPI Settlement Share), **Ask Finances AI Drawer** (`/api/ai/finance-qa`), **Native Auto-SMS (`READ_SMS`/`RECEIVE_SMS`) + UPI Notification Capture + Camera Receipt Scanner (`/api/ai/scan-receipt`)** | Debt Payoff Snowball/Avalanche Simulator charts (`debt-payoff-sim.ts`), Interactive Bill Calendar Grid (`bill-calendar-events.ts`), Net Worth Historical Trend & CSV Export |
| **Fitness & Goals** | **Fuel Tab** (Meals, Indian staple templates, Protein/Calorie Macro Rings, Water quick-add, Sleep/Weight/Steps bio check-in, Low-Energy Mode, Meal-to-Finance matcher), **Gym Tab** (Active workout session, exercise library, live rest timer, PR tracking), **Supplements ROI Tab**, **Routine & Quit Tab**, **Goals & Milestones** (create/edit, Focus Goal, progress, Finance/Fitness links) | AI SMART Goal Analysis & Milestone Generator (`/api/ai/analyze-goal`, `/api/ai/generate-milestones`), **Android Health Connect** bidirectional/inbound sync, Body Trend Charts (`BodyTrendCharts`) |
| **Analytics** | Compact inline domain sparklines on Dashboard/Finance/Fitness | **Full Analytics Hub:** Pulse Cross-Domain Correlations (`life-os-aggregator.ts`), Habits/Finance/Fitness Victory Skia chart tabs, **Year in Review** shareable story slides |

---

## 8. Android-Only Native Superpowers (With Platform Policy Reality Checks)

> [!NOTE]
> **Policy Reality vs. Personal Sideload Advantage**
> Every superpower below documents both the exact Android Expo/Kotlin implementation AND the Google Play policy reality (so if you ever decide to publish publicly later, you know exact compliance gates), while leveraging your **personal sideloaded APK** decision (D2) to unlock 100% capability immediately.

### 8.1 Android Bank SMS & UPI Auto-Transaction Capture (3-Tier Pipeline)
- **Google Play Policy Reality Check:** Google Play strictly prohibits `READ_SMS` and `RECEIVE_SMS` for personal finance apps (apps requesting it without being the default SMS handler are rejected). Play-compliant apps are forced onto `NotificationListenerService` + Share Intent + SMS User Consent API.
- **Our Personal Sideload Architecture (All 3 Channels -> 1 Shared Parser):**
  1. **Channel 1 — Full Android SMS Inbox Batch Scan + Live Listener (`READ_SMS` + `RECEIVE_SMS`):** Custom local Expo Module (`apps/mobile/native-modules/android-sms-capture`) using Android `ContentResolver` (`Telephony.Sms.Inbox.CONTENT_URI`) for historical 30/90-day batch import and a `BroadcastReceiver` for real-time incoming bank SMS (`HDFC`, `ICICI`, `SBI`, `Axis`, `Kotak`, `AMEX`, `IDFC`).
  2. **Channel 2 — Real-Time UPI/Bank Push Capture (`NotificationListenerService`):** Custom Kotlin service (`HabitFlowNotificationListener`) listening to whitelisted packages (`com.google.android.apps.nbu.paisa.user` [GPay], `com.phonepe.app` [PhonePe], `net.one97.paytm` [Paytm], `com.dreamplug.androidapp` [CRED], plus major Indian bank apps) — catches UPI/card alerts that don't send SMS!
  3. **Channel 3 — Android Share Sheet (`ACTION_SEND`) & Clipboard Quick-Parse:** Native Android Intent filter replacing [manifest.json](file:///c:/Users/abhis/Downloads/HabitFlow/public/manifest.json#L66-L74)'s PWA `share_target`, handling both shared text AND shared GPay/PhonePe payment screenshots (routed straight to `/api/ai/scan-receipt`).
  - **Shared Parsing Core:** All 3 channels feed raw text into `@habitflow/core`'s already-extracted **`sms-parser.ts` + `sms-extractors.ts`**, deduplicated via SHA-256 `(amount + date + merchant/ref)` stored in `_kv_meta`, queuing drafts with `needsReview: true` and firing a 1-tap "Confirm ₹450 Zomato (UPI)" notification!

### 8.2 Android Health Connect (Steps, Sleep, Weight, Workouts)
- **Modules:** `react-native-health-connect` + Expo Config Plugin declaring `android.permission.health.READ_STEPS`, `READ_SLEEP`, `READ_WEIGHT`, `READ_EXERCISE`, `WRITE_WEIGHT`, `WRITE_EXERCISE` and the `ACTION_SHOW_PERMISSIONS_RATIONALE` intent activity.
- **Policy Reality Check:** Play Store requires a formal Health Connect declaration review; on personal sideloaded APKs on Android 14+ (system Health Connect) or Android 13 (Health Connect app), permissions work immediately after user consent.
- **Zero-Clobber Sync Design:** Inbound steps/sleep/weight write into `fitnessDailyLogs` using the exact `Math.max` merge logic from [fitness-daily-merge.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/sync/engines/fitness-daily-merge.ts#L118-L119) so manual logs on Web and Health Connect reads on Android never overwrite higher step counts.

### 8.3 Android Home Screen App Widgets
- **Modules:** `react-native-android-widget` (pure Jetpack Glance / RemoteViews via Expo config plugin, zero manual XML maintenance).
- **3 Widgets:**
  1. **Today's Habits Quick-Check Widget (4×2):** Displays up to 5 active habits with 1-tap check-in click actions that mutate SQLite (`isDirty = 1`) and schedule an immediate background sync.
  2. **Daily Safe Spend Widget (2×2):** Displays remaining `₹` daily safe spend & monthly budget progress bar (respects optional privacy mask toggle when Biometric Lock is enabled!).
  3. **10-Second Capture Launcher (2×1 / 4×1):** 1-tap deep links into `habitflow://capture?mode=voice`, `habitflow://capture?mode=text`, and `habitflow://finance/scan-receipt`.

### 8.4 Native Android Camera Receipt Scanner
- **Modules:** `expo-camera` (or `expo-image-picker` with camera/gallery toggle) + `expo-image-manipulator` (auto-resize to max `1400px` wide, JPEG `0.78` quality -> keeps payload < 350 KB) -> base64 POST to `POST /api/ai/scan-receipt` with `Authorization: Bearer <jwt>` + last 50 local `recentTransactions` for 24h duplicate warning detection!

### 8.5 Android Biometric Finance Vault
- **Modules:** `expo-local-authentication` (`BiometricPrompt` supporting Fingerprint, Face, and PIN fallback) + `expo-screen-capture` (`usePreventScreenCapture()` on Finance & Vault screens).
- **Behavior:** Optional toggle in Settings (`financeBiometricLock`); when enabled, switching to the Finance tab or opening `DataVaultCard` triggers `authenticateAsync()`, caches unlock for a configurable grace window (e.g., 2 minutes), and immediately re-locks on `AppState` -> `background`.

### 8.6 Background Pomodoro & Smart Local Notifications
- **Modules:** `expo-notifications` (Android high-priority channels: `pomodoro_active`, `pomodoro_complete`, `finance_alerts`, `habit_nudges`) + `@notifee/react-native` (optional Android Foreground Service persistent countdown notification if ongoing lock-screen timer bar is desired) + `expo-background-task` (Android WorkManager periodic 6-hour alert scan).
- **Drift-Free Architecture:** [pomodoro-store.ts](file:///c:/Users/abhis/Downloads/HabitFlow/src/lib/stores/pomodoro-store.ts#L29) **already stores wall-clock `endsAt` epoch ms**! On Android, starting a timer both persists `endsAt` into `_kv_meta` AND schedules an exact `expo-notifications` trigger at `endsAt`. If Android kills JS in background, the OS still rings on time, and reopening the app calls `syncFromClock()` to finalize the session cleanly.

---

## 9. Phased Execution Roadmap (`/habitflow-graph` & `/swarm`)

Each phase is independently shippable, strictly enforces modular files (< 350 LOC) for CodeScene Code Health, and defines non-overlapping parallel `/swarm` worker boundaries plus deterministic verification gates.

### Phase 0 — Backend API Hardening & Monorepo Workspace Foundation
- **Goal:** Upgrade all 15 `/api/ai/*` routes for Android Bearer JWT + rate limiting, scaffold Turborepo + `npm` workspaces, and move Next.js into `apps/web` with **zero regression** to Web build/tests/Vercel.
- **Preconditions:** Approved plan; clean `git status` on a dedicated feature branch.
- **Files Created / Modified:**
  - `[NEW]` `turbo.json`, `tsconfig.base.json`, root `package.json` (`workspaces: ["apps/*", "packages/*"]`)
  - `[MOVE]` Existing Next.js app -> `apps/web/` + update [vercel.json](file:///c:/Users/abhis/Downloads/HabitFlow/vercel.json) & `.github/workflows/*.yml`
  - `[NEW]` `apps/web/src/lib/supabase/api-auth.ts` + unit tests `api-auth.test.ts`
  - `[MODIFY]` All 15 `apps/web/src/app/api/ai/*/route.ts` to call `authenticateApiRequest(req)` + add `audio/m4a`, `audio/x-m4a`, `audio/aac` to `transcribe-audio/route.ts`
  - `[NEW]` Skeleton `packages/{core,ai-contracts,storage,sync-engine,controllers,ui-tokens}/package.json`
- **`/swarm` Execution Split:**
  - *Sequential Graph Gate 0A:* Move Web -> `apps/web` & wire root `npm` workspaces + `turbo.json` (single worker so lockfile/paths stay atomic).
  - *Parallel Swarm 0B (2 workers + `@verifier`):*
    - `@api-auth`: Implement `api-auth.ts`, migrate all 15 `/api/ai/*` routes, add Bearer + Cookie + 401 + 429 Vitest tests.
    - `@tokens-pkg`: Build `packages/ui-tokens` canonical TS source + `oklch` -> sRGB Hex generator (`tokens.css` + `native-themes.ts`) and wire `apps/web` to consume generated `tokens.css`.
    - `@verifier`: Run full Web verification matrix.
- **Acceptance Criteria & Verification:**
  - `npm run typecheck` (0 errors), `npm test` (all 55+ Web Vitest suites + new `api-auth.test.ts` pass), `npm run build:web` succeeds, Playwright `e2e/sync-engine.spec.ts` passes, curl smoke test with Supabase Bearer JWT against `/api/ai/universal-capture` & `/api/ai/scan-receipt` returns `200`, unauthenticated call returns `401`.
- **Rollback:** Revert branch commit (zero DB migrations, zero Supabase schema changes, Web cookies unchanged).

### Phase 1 — Shared Core Extraction, Storage Adapter & 27-Table Sync Engine
- **Goal:** Extract Bucket A pure engines into `packages/core` & `packages/ai-contracts`, define `LocalDatabaseAdapter` in `packages/storage` with `DexieAdapter`, extract `packages/sync-engine` (all 27 tables) and `packages/controllers` (73 Zustand stores + DI hooks), and re-point `apps/web` to consume them.
- **Preconditions:** Phase 0 green.
- **Files Created / Modified:**
  - `[NEW]` `packages/core/src/*` (~66 Bucket A files + `adapters.ts` + `date/ist.ts` + `uuid.ts`)
  - `[NEW]` `packages/ai-contracts/src/*` (`schemas.ts`, `types.ts`, `capture-state.ts`, `coach-swarm-types.ts`, `api-client.ts`)
  - `[NEW]` `packages/storage/src/*` (`database-adapter.ts`, `dexie-adapter.ts`, `adapter-parity.test.ts`)
  - `[NEW]` `packages/sync-engine/src/*` (31 sync files parameterized over `LocalDatabaseAdapter`, `KeyValueStorageAdapter`, `NetworkLifecycleAdapter`)
  - `[NEW]` `packages/controllers/src/*` (73 Zustand store files + `PlatformProvider` DI context + Wave-1/2 headless hooks)
  - `[MODIFY]` `apps/web/src/lib/*` -> thin re-exports / Web adapter wiring (`DexieAdapter`, `SonnerNotifier`, `NextNav`, `WebSensory`)
- **`/swarm` Execution Split (4 parallel workers + `@verifier`):**
  - `@core-pkg`: Move Bucket A pure TS files into `packages/core` & `packages/ai-contracts` + unit tests.
  - `@storage-pkg`: Design & implement `LocalDatabaseAdapter` + `DexieAdapter` + parity contract test suite in `packages/storage`.
  - `@sync-pkg`: Port `src/lib/sync/*` into `packages/sync-engine` using injected adapters (strictly no `@/lib/db` or `localStorage`).
  - `@web-wiring`: Update `apps/web` ESLint boundary rules, `next.config.ts` `transpilePackages`, and `PlatformProvider` bindings once packages build.
  - `@verifier`: Verify Web Vitest, `tsc --noEmit`, ESLint boundary enforcement, `npm run build:web`, and CodeScene gate.
- **Acceptance Criteria & Verification:**
  - ESLint blocks any `next/*`, `dexie`, `react-dom`, or `sonner` import inside `packages/*`.
  - `npm run test` & `npm run build:web` 100% green; `apps/web` bundle size does not regress above Phase 0 baseline.
- **Rollback:** Clean revert per package; Web re-export barrels isolate blast radius.

### Phase 2 — Expo Android Shell, Expo SQLite + Drizzle (27 Tables), Auth & Sync Parity
- **Goal:** Boot `apps/mobile` on Android (Expo SDK 53+, New Architecture, NativeWind v4, Expo Router), implement `ExpoSqliteDrizzleAdapter` covering all 27 tables + `_sync_outbox` + `_kv_meta`, wire Supabase Auth (`expo-secure-store` + Native Google Sign-In + `habitflow://` reset), and prove live bidirectional sync with Web.
- **Preconditions:** Phase 1 green.
- **Files Created / Modified:**
  - `[NEW]` `apps/mobile/` scaffold (`app.config.ts` Android-only, `metro.config.js`, `eas.json`, `babel.config.js`, `tailwind.config.js`, `jest.config.js`)
  - `[NEW]` `apps/mobile/db/schema.ts` (all 27 Drizzle SQLite tables + indexes, split modularly by domain: `schema-core.ts`, `schema-finance.ts`, `schema-fitness.ts` to stay < 350 LOC each!), `sqlite-adapter.ts`, `migrations/`
  - `[NEW]` `apps/mobile/adapters/` (`secure-store-auth.ts`, `android-sensory.ts`, `android-lifecycle.ts`, `android-api-client.ts`, `android-notifier.ts`)
  - `[NEW]` `apps/mobile/app/` (`_layout.tsx`, `(auth)/login.tsx`, `auth/reset-password.tsx`, `(tabs)/_layout.tsx` 5-slot nav + More BottomSheet, `settings.tsx`, `sync-status.tsx`)
- **`/swarm` Execution Split (3 parallel workers + `@verifier`):**
  - `@mobile-db`: Drizzle 27-table schema (`schema-core/finance/fitness.ts`), migrations, `ExpoSqliteDrizzleAdapter`, and parity Vitest suite against `better-sqlite3`.
  - `@mobile-auth-adapters`: `expo-secure-store` Supabase client, Google Sign-In config plugin, `habitflow://` deep link handler, and all 5 Android `PlatformProvider` adapters.
  - `@mobile-shell`: Expo Router 5-slot navigation matching `MobileNav.tsx`, NativeWind theme provider (6 themes × 2 modes + 7 accents from `packages/ui-tokens`), Login/Settings/Sync Status/Conflict Resolver screens.
  - `@verifier`: Run `npx expo-doctor`, `jest-expo`, SQLite vs Dexie parity test suite, and build first `preview` Android APK via EAS / local Gradle (`npx expo prebuild --platform android`).
- **Acceptance Criteria & Verification:**
  - `adapter-parity.test.ts` passes identically on both Dexie and SQLite across all 27 tables.
  - Signing in on Android emulator/device pulls real user data from Supabase; toggling offline, mutating a habit/transaction, and reconnecting pushes dirty records and clears `isDirty` (matching `e2e/sync-engine.spec.ts`).
- **Rollback:** Delete `apps/mobile` workspace; zero impact on `apps/web` or Supabase.

### Phase 3 — Core Life OS Daily Driver (Dashboard, Quick Capture, Habits, Tasks & Background Pomodoro)
- **Goal:** Ship native Android screens for Dashboard, Voice+Text 10-Second Universal Capture, Habits (Cards + Sticky Month Grid), Tasks (Subtasks + Filters), and Background-resilient Pomodoro Timer backed by `@habitflow/controllers`.
- **Preconditions:** Phase 2 APK boots and syncs live data.
- **Files Created / Modified:**
  - `[NEW]` `apps/mobile/app/(tabs)/index.tsx` (Dashboard) + `components/dashboard/*` (Momentum Hero, Mood Check-in, Today's Habits/Tasks, Finance Overview card, AI Coach card)
  - `[NEW]` `apps/mobile/components/quick-capture/*` (Bottom Sheet + `expo-audio` voice recorder -> `/api/ai/transcribe-audio` -> `/api/ai/universal-capture` + offline fallback)
  - `[NEW]` `apps/mobile/app/habits/*` & `components/habits/*` (FlashList Daily Check-In + Pinned-Name Scrollable Month Grid + Habit Form Sheet + Urge Surf / Freeze / Rest actions)
  - `[NEW]` `apps/mobile/app/tasks/*` & `components/tasks/*` (FlashList Task Cards, Subtasks, Quick Notes, Filter chips)
  - `[NEW]` `apps/mobile/components/pomodoro/*` + `services/background-timer.ts` (`endsAt` persistence + Android notification triggers)
- **`/swarm` Execution Split (4 parallel workers + `@verifier`):**
  - `@dashboard-capture`: Dashboard screen + Voice/Text Universal Capture bottom sheet + Coach card.
  - `@habits-ui`: Habits Daily Cards + Pinned Month Grid + Habit Form modal + sensory haptics.
  - `@tasks-pomodoro`: Tasks screen + Subtasks + Background-resilient Pomodoro pill & timer modal.
  - `@mobile-ui-kit`: Reusable NativeWind primitives (`Card`, `Button`, `Chip`, `BottomSheetModal`, `ProgressRing`, `EmptyState`, `Header`).
  - `@verifier`: Component tests (`@testing-library/react-native`), `tsc --noEmit`, Maestro `habit-loop.yaml` + `quick-capture.yaml`, CodeScene LOC check.
- **Acceptance Criteria & Verification:**
  - All screens scroll at 60fps on Android, zero overflow at `360dp` width; Pomodoro fires Android notification accurately when app is backgrounded/killed; Maestro `habit-loop.yaml` passes green.
- **Rollback:** Feature-flag routes in `apps/mobile`; zero impact on Web.

### Phase 4 — India-First Finance, Fitness/Goals & Core Android Superpowers (MVP Complete APK)
- **Goal:** Deliver complete Finance & Fitness/Goals domains PLUS **Auto-SMS (`READ_SMS`/`RECEIVE_SMS`)**, **UPI `NotificationListenerService`**, **Android Share Sheet**, **Camera Receipt Scanner**, and **Biometric Finance Vault** — shipping a feature-complete MVP Personal Android APK!
- **Preconditions:** Phase 3 green.
- **Files Created / Modified:**
  - `[NEW]` `apps/mobile/app/(tabs)/finance/*` & `components/finance/*` (Overview, Accounts/Credit Cards + Statements + Pay/Reconcile, FlashList Activity Ledger, Fast Haptic Add Transaction Sheet, Monthly Budgets, 5 Tracker sub-tabs + Friends UPI Share, Ask Finances AI Drawer)
  - `[NEW]` `apps/mobile/app/(tabs)/fitness/*` & `apps/mobile/app/goals/*` (Fuel Tab + Macro Rings + Meal Estimator, Gym Active Workout + Rest Timer, Supplements ROI, Routine & Quit, Goals & Milestones)
  - `[NEW]` `apps/mobile/native-modules/android-sms-capture/` (Kotlin Expo Module for `READ_SMS` + `RECEIVE_SMS` + `NotificationListenerService` + `ACTION_SEND` Share Intent) + `plugins/withAndroidCapturePermissions.ts`
  - `[NEW]` `apps/mobile/components/finance/ReceiptCameraScanner.tsx` (`expo-camera` + `expo-image-manipulator` -> `/api/ai/scan-receipt`)
  - `[NEW]` `apps/mobile/components/security/BiometricFinanceGate.tsx` (`expo-local-authentication` + `expo-screen-capture`)
- **`/swarm` Execution Split (4 parallel workers + `@verifier`):**
  - `@finance-ui`: Finance tabs, Add Transaction Sheet, Credit Card statements, Budgets, Trackers, Ask Finances AI Drawer, Biometric Gate.
  - `@fitness-goals-ui`: Fuel, Gym, Supplements ROI, Routine/Quit, Goals & Milestones screens.
  - `@android-capture-native`: Kotlin Expo Module (`READ_SMS`, `RECEIVE_SMS`, `NotificationListenerService`, Share Intent), Expo Config Plugin, deduplication bridge -> `@habitflow/core/sms-parser`, plus Camera Receipt Scanner.
  - `@alerts-notifications`: Android `expo-notifications` channels + WorkManager background scan running `alert-computation.ts`.
  - `@verifier`: Unit tests for SMS/Notification dedup & Finance/Fitness controllers, `npx expo prebuild --platform android`, Android APK build + device verification of SMS/UPI capture & Biometric lock.
- **Acceptance Criteria & Verification:**
  - Real Indian bank SMS & GPay/PhonePe notification text parses via `@habitflow/core` into draft transactions with zero duplicate imports; Camera receipt scan returns structured items with 24h duplicate warning; BiometricPrompt blocks unauthenticated access to Finance tab; Web syncs all Finance/Fitness writes cleanly.
- **Rollback:** Native Kotlin modules isolated via Expo config plugins; can disable individual native permissions without affecting JS bundle.

### Phase 5 — V1.1 Fast Follow: Analytics Hub, Android Health Connect, Home Screen Widgets & Full Maestro E2E
- **Goal:** Ship full Victory Skia Analytics Hub (Pulse, Habits, Finance, Fitness, Year in Review), Weekly Review Sunday Reset, Eisenhower Matrix, **Android Health Connect** sync, **3 Android Home Screen Widgets**, and full CI/Maestro E2E automation.
- **Preconditions:** Phase 4 MVP APK verified on physical Android device.
- **Files Created / Modified:**
  - `[NEW]` `apps/mobile/app/analytics/*` & `components/analytics/*` (`victory-native` Skia charts for Pulse, Cashflow, Body Trends, Discipline Radar, Year in Review + `react-native-view-shot` share)
  - `[NEW]` `apps/mobile/app/weekly-review.tsx`, `components/tasks/EisenhowerMatrix.tsx`, `components/finance/DebtPayoffSimulator.tsx`, `components/finance/BillCalendar.tsx`
  - `[NEW]` `apps/mobile/services/health-connect.ts` (`react-native-health-connect` + config plugin + `fitness-daily-merge.ts` integration)
  - `[NEW]` `apps/mobile/widgets/*` (`react-native-android-widget`: Habit Quick-Check, Daily Safe Spend, Capture Launcher)
  - `[NEW]` `apps/mobile/maestro/*` (`journey.yaml`, `habit-loop.yaml`, `sync-engine.yaml`, `finance-capture.yaml`) + `.github/workflows/mobile-ci.yml`
- **`/swarm` Execution Split (4 parallel workers + `@verifier`):**
  - `@analytics-skia`: Victory Skia Analytics Hub, Body Trend Charts, Year in Review, Debt Payoff & Bill Calendar.
  - `@health-connect`: Android Health Connect service, permissions rationale screen, and `fitness-daily-merge` sync tests.
  - `@android-widgets`: 3 Android Home Screen Widgets + SQLite quick-toggle bridge.
  - `@maestro-ci`: Complete Maestro E2E flows + GitHub Actions CI + EAS Update OTA workflow.
  - `@verifier`: Full monorepo green check (`typecheck`, Web Vitest, Mobile Jest, Web `build`, Android release APK build, Maestro suite, CodeScene delta).
- **Acceptance Criteria & Verification:**
  - Health Connect imports steps/sleep/weight without overwriting higher manual values; tapping Habit Widget updates SQLite & reflects on Web after sync; all 4 Maestro flows + all Web tests pass green.
- **Rollback:** Widgets & Health Connect are self-contained Expo plugins; OTA JS updates can roll back instantly via `eas update:republish`.

---

## 10. Testing, CI/CD & Android APK / OTA Release Pipeline

### 10.1 Automated Testing Pyramid
- **`packages/*` & `apps/web` (Vitest):**
  - `npm test` runs all existing 55+ Web test suites + new `packages/core`, `packages/ai-contracts`, `packages/storage` (dual Dexie + SQLite parity suite), and `packages/sync-engine` suites.
- **`apps/mobile` (Jest `jest-expo` + `@testing-library/react-native`):**
  - Screen, BottomSheet, BiometricGate, and Android adapter unit/integration tests (`npm --workspace=@habitflow/mobile test`).
- **Mobile E2E (Maestro YAML — translating existing Playwright specs):**
  - `apps/mobile/maestro/journey.yaml` <- translates [e2e/journey.spec.ts](file:///c:/Users/abhis/Downloads/HabitFlow/e2e/journey.spec.ts) (Login -> Demo/Sync load -> Habits -> Tasks -> Goals -> Analytics -> Sign Out).
  - `apps/mobile/maestro/habit-loop.yaml` <- translates [e2e/habit-loop.spec.ts](file:///c:/Users/abhis/Downloads/HabitFlow/e2e/habit-loop.spec.ts) (Create hard habit -> Complete today -> Assert streak = 1 -> Uncheck -> Assert streak = 0 -> Delete).
  - `apps/mobile/maestro/sync-engine.yaml` <- translates [e2e/sync-engine.spec.ts](file:///c:/Users/abhis/Downloads/HabitFlow/e2e/sync-engine.spec.ts) (Airplane mode / mock offline -> Optimistic toggle -> Verify SQLite `isDirty = 1` -> Reconnect -> Tap Sync -> Assert `All Synced` & `isDirty = 0`).
  - `apps/mobile/maestro/finance-capture.yaml` <- Add Transaction haptic sheet + mock SMS/Share Intent import -> Verify Ledger + Budget update.

### 10.2 Android-Only EAS Build & Instant OTA Update Pipeline (No Play Store)

```json
// apps/mobile/eas.json (Android-only personal distribution)
{
  "cli": { "version": ">= 15.0.0", "appVersionSource": "remote" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "channel": "development"
    },
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "channel": "preview"
    },
    "production-apk": {
      "distribution": "internal",
      "android": { "buildType": "apk", "gradleCommand": ":app:assembleRelease" },
      "channel": "production",
      "autoIncrement": true
    }
  }
}
```

- **Day-to-Day Updates (Zero APK Reinstall):** Push JS/UI/business-logic changes directly to your Android phone in ~60 seconds via **`eas update --branch production`** (Expo `runtimeVersion: { policy: "appVersion" }` ensures native Kotlin/SQLite plugin changes bump the APK version cleanly while pure JS fixes ship OTA).
- **Native APK Builds:** Build signed Android `.apk`s via `eas build --platform android --profile production-apk` (cloud) or `eas build --local --platform android --profile production-apk` (free local Android SDK / Gradle build), install directly via QR download link or `adb install`.
- **GitHub Actions CI (`.github/workflows/mobile-ci.yml`):** Runs alongside [codecov.yml](file:///c:/Users/abhis/Downloads/HabitFlow/.github/workflows/codecov.yml), [codescene.yml](file:///c:/Users/abhis/Downloads/HabitFlow/.github/workflows/codescene.yml), and `security-scan.yml` on every PR touching `packages/**` or `apps/mobile/**`:
  1. `npm ci --legacy-peer-deps`
  2. `npx turbo run typecheck lint test` (Vitest + `jest-expo` + Dexie/SQLite parity)
  3. `npx expo-doctor` & `apps/web` `next build --webpack` regression gate
  4. Optional tag-triggered Android APK build uploaded as a private GitHub Release asset for 1-tap phone download.

---

## 11. User Review & Final Approval Gate

> [!TIP]
> **All 6 Key Architectural Decisions Are Already Locked!**
> During our `/grill-me` review, you confirmed:
> 1. **Architecture:** Expo (RN New Arch) + Turborepo Monorepo (skipping Capacitor)
> 2. **Platform & Distribution:** Strictly **Android-only**, **personal sideloaded APK + EAS Update OTA** (no iOS, no Google Play Store) — unlocking full `READ_SMS` + `RECEIVE_SMS` + `NotificationListenerService` + Health Connect
> 3. **SQLite Sync Layer:** Custom Expo SQLite + Drizzle ORM adapter matching all 27 tables & existing Supabase Sync Engine
> 4. **Package Manager:** Keep **`npm` workspaces** (`package-lock.json`)
> 5. **AI & Backend Auth:** Harden **all 15 `/api/ai/*` routes** in Phase 0 (dual Cookie + Bearer JWT + `rateLimit()` + Android `audio/m4a` MIME) — and audit confirmed **all 4 AI 2.0 graphs/loops are already shipped**
> 6. **Local DB Security:** Android FBE + `expo-secure-store` + Android `BiometricPrompt` Finance Vault

### Final Pre-Execution Sanity Check (Confirm Before Phase 0 Starts)
- **Charting Engine:** Proceeding with **`victory-native` (Skia)** for 60fps interactive Android charts (let me know if you prefer lighter SVG-only `react-native-gifted-charts`).
- **Android Build Execution:** Plan supports both **EAS Cloud Build** (free tier 30 Android builds/mo) and **Local Gradle APK Build** (`--local` if Android Studio/SDK is installed on your machine).
- **Strict Read-Only Status:** Zero changes have been made to `src/`, `package.json`, or repository configuration.

**Reply "Approve Phase 0" (or click Proceed) when you're ready to begin Phase 0 execution.**
