<div align="center">
  <img src="./apps/web/public/logo.png" alt="HabitFlow Logo" width="120" />
  <h1>HabitFlow</h1>
  <p>An offline-first personal Life OS monorepo combining <b>Habits, Tasks, SMART Goals, Personal Finance, and Fitness</b> across Web (Next.js 16) and Android (Expo SDK 55), backed by real-time <b>Supabase</b> sync and <b>Gemini 2.5</b> AI.</p>

  <p>
    <a href="https://habitflow.tech"><img src="https://img.shields.io/badge/Live-habitflow.tech-indigo?style=for-the-badge&logo=vercel" alt="Live App" /></a>
    <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js" alt="Next.js" />
    <img src="https://img.shields.io/badge/Expo-SDK_55-000020?style=for-the-badge&logo=expo" alt="Expo SDK 55" />
    <img src="https://img.shields.io/badge/Supabase-28_Tables-3ECF8E?style=for-the-badge&logo=supabase" alt="Supabase" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript" alt="TypeScript" />
  </p>
</div>

---

## Table of Contents

1. [Monorepo Architecture](#monorepo-architecture)
2. [Core Domains & Features](#core-domains--features)
3. [AI Intelligence & MCP Server](#ai-intelligence--mcp-server)
4. [Offline-First Sync Architecture](#offline-first-sync-architecture)
5. [Tech Stack](#tech-stack)
6. [Environment Configuration](#environment-configuration)
7. [Quick Start & Commands](#quick-start--commands)
8. [Testing & CI](#testing--ci)
9. [Deployment](#deployment)

---

## Monorepo Architecture

Managed with **npm workspaces** (`npm@11.5.2`) and **Turborepo** across 8 packages:

```text
HabitFlow/
├── apps/
│   ├── web/                # @habitflow/web — Next.js 16 (App Router), React 19, Tailwind v4, Dexie, Playwright
│   └── mobile/             # @habitflow/mobile — Android-only Expo SDK 55, React Native 0.83, Expo SQLite
├── packages/
│   ├── core/               # @habitflow/core — Pure TS domain types, calculations, analytics, and parsers
│   ├── storage/            # @habitflow/storage — LocalDatabaseAdapter interface & 28-table contracts
│   ├── sync-engine/        # @habitflow/sync-engine — Offline-first Supabase sync engine & mappers
│   ├── controllers/        # @habitflow/controllers — Shared Zustand stores & headless controllers
│   ├── ai-contracts/       # @habitflow/ai-contracts — Shared Zod schemas, AI contracts, and API types
│   └── ui-tokens/          # @habitflow/ui-tokens — Canonical theme tokens shared by Web and Android
└── supabase/
    └── migrations/         # Incremental PostgreSQL migrations & RLS policies
```

---

## Core Domains & Features

### Habits, Tasks & SMART Goals
- **Habit Tracking**: Weekly/monthly grids, dynamic difficulty, archiving, habit stacking, and **Quit habits** with clean-streak tracking and urge timer support.
- **Tasks**: Checklists, subtask decomposition, task notes, Top 3 MITs, and customizable drag-and-drop dashboard widgets.
- **SMART Goals & Milestones**: Deadline tracking, progress-tracked milestones, focus goals, and cross-domain momentum.
- **Analytics**: Cross-domain insights connecting habits, tasks, mood, finance, and fitness.
- **Theme Studio**: Multi-material theme system powered by shared `@habitflow/ui-tokens` across web and Android.

### Personal Finance
- **Accounts, Cards & Cash Flow**: UPI/bank accounts, credit card billing cycles and statements, monthly budgets, recurring bills, monthly commitments, EMIs, SIP plans, and net worth snapshots.
- **Friend Splits & Ledgers**: Multi-friend expense splitting with atomic commits (`commit_friend_split`), debt tracking, and installment settlements.
- **Privacy & Automation**: Privacy masking lock, unified finance calculation engine, and smart categorization rules.
- **Smart Capture**: Multi-transaction OCR receipt scanning, quick SMS paste/import, on-device offline NLP expense parsing, and **PWA share-to-track** inbox.

### Fitness & Life OS
- **Gym Workouts**: Autosave unfinished workout drafts (recovered across reloads/remounts), reusable **workout templates** synced across devices, previous-performance lookup per exercise, unchecked-set confirmation on finish, and paginated history.
- **Nutrition, Body & Supplements**: Meal templates & macro logs, daily body metrics, and supplement inventory/logging.
- **Finance ↔ Fitness Bridges**: Automatic junk-food meal logging from expenses and supplement restock flows from health/supplement transactions.
- **Android Native**: Expo Router app with Expo SQLite, Health Connect integration, biometric lock (`expo-local-authentication`), home screen widgets (`react-native-android-widget`), notifications, and SMS/background capture bridges.

---

## AI Intelligence & MCP Server

Server-side AI runs in `apps/web` using the **`@google/genai` SDK** (`gemini-2.5-flash` default, `gemini-2.5-flash-lite` fast tier) with key failover, caching, and optional Upstash Redis rate limiting. Set `NEXT_PUBLIC_ENABLE_AI_FEATURES=true` to enable AI routes.

| Category | Endpoints |
| :--- | :--- |
| **Coaching & Review** | `/api/ai/coach`, `/api/ai/weekly-review`, `/api/ai/personalize-quote`, `/api/ai/live-token` |
| **Planning & Habits** | `/api/ai/analyze-goal`, `/api/ai/generate-milestones`, `/api/ai/generate-subtasks`, `/api/ai/prioritize-task`, `/api/ai/recommend-habits`, `/api/ai/suggest-habit-stacks`, `/api/ai/generate-habit-description` |
| **Capture & Finance** | `/api/ai/universal-capture`, `/api/ai/parse-expense`, `/api/ai/scan-receipt`, `/api/ai/transcribe-audio`, `/api/ai/finance-qa` |
| **Automation** | `/api/cron/proactive-nudges` |
| **MCP & OAuth** | `/api/mcp`, `/api/mcp/[token]`, `/api/mcp/connections`, `/api/oauth/register`, `/api/oauth/token`, `/api/oauth/revoke` |

---

## Offline-First Sync Architecture

All 28 canonical tables defined in [`packages/storage/src/table-names.ts`](./packages/storage/src/table-names.ts) share one contract across **Web (Dexie v22)**, **Android (Expo SQLite)**, and **Supabase PostgreSQL**:

```mermaid
graph TD
    User(["User Action"]) -->|1. Instant Local Write| LocalDB[("Dexie / Expo SQLite")]
    LocalDB -->|2. Immediate UI Update| UI["Web / Android UI"]

    subgraph SyncEngine ["Shared Sync Engine (@habitflow/sync-engine)"]
        LocalDB -->|3. Dirty records| Sync["Push / Pull Sync"]
        Sync -->|4. Upsert batch| Supabase[("Supabase PostgreSQL + RLS")]
        Supabase -->|5. Realtime changes| Realtime["Supabase Realtime"]
        Realtime -->|6. Merge pull| LocalDB
    end
```

**Synced domains (28 tables):**
- **Productivity (7):** `habits`, `completions`, `goals`, `milestones`, `userSettings`, `tasks`, `moodLogs`
- **Finance (13):** `financeCategories`, `financeAccounts`, `financeTransactions`, `financeBudgets`, `monthlyCommitments`, `debtRecords`, `debtInstallments`, `emiTrackers`, `financeSipPlans`, `financeCategorizationRules`, `financeRecurringBills`, `financeNetWorthSnapshots`, `creditCardStatements`
- **Fitness (8):** `fitnessProfiles`, `fitnessDailyLogs`, `mealTemplates`, `mealLogs`, `workoutSessions`, `workoutTemplates`, `supplementInventory`, `supplementLogs`

---

## Tech Stack

- **Web (`apps/web`)**: Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Radix UI, Framer Motion, Recharts, Dexie 4, Zustand 5
- **Mobile (`apps/mobile`)**: Expo SDK 55 (Android), React Native 0.83, Expo Router, Expo SQLite, FlashList, Reanimated 4, Health Connect, Android Widgets
- **Backend**: Supabase (PostgreSQL, Auth, Realtime, RLS, SQL migrations)
- **AI & Integration**: Google `@google/genai` (Gemini 2.5 Flash / Flash Lite), Model Context Protocol (`@modelcontextprotocol/sdk`, `mcp-handler`), Upstash Redis
- **Tooling & Testing**: Turborepo, ESLint 9, Vitest, React Testing Library, Playwright

---

## Environment Configuration

Create `apps/web/.env.local` (and configure corresponding `EXPO_PUBLIC_*` variables for Android) with your own credentials — never commit `.env*` files:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Google Gemini AI
NEXT_PUBLIC_ENABLE_AI_FEATURES=true
GEMINI_API_KEY=your_gemini_api_key

# Optional Rate Limiting (Upstash Redis)
UPSTASH_REDIS_REST_URL=your_upstash_redis_rest_url
UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_rest_token
```

---

## Quick Start & Commands

### 1. Database Setup
1. Create a project in [Supabase](https://supabase.com).
2. Run [`supabase-schema-fresh.sql`](./supabase-schema-fresh.sql) in the Supabase SQL Editor, then apply any newer migrations from [`supabase/migrations/`](./supabase/migrations/) in chronological order (e.g., `202612280001_finance_calculation_inputs.sql`, `202612280002_add_workout_templates.sql`).

### 2. Install Dependencies
```bash
npm install --legacy-peer-deps
```

### 3. Run Development Servers
```bash
npm run dev:web      # Start Next.js web app at http://localhost:3000
npm run dev:mobile   # Start Expo Android dev server
```

### 4. Workspace Verification
```bash
npm run typecheck    # Typecheck all 8 workspaces via Turbo
npm run lint         # Lint workspaces via Turbo
npm run test         # Run Vitest unit/integration suites
npm run build:web    # Production build for @habitflow/web
```

---

## Testing & CI

### End-to-End Tests (Playwright)
E2E specs live in [`apps/web/e2e/`](./apps/web/e2e/) (auth, dashboard, habit loop, sync engine, features, journey, workout autosave & templates):

```bash
npm --workspace=@habitflow/web run test:e2e
```

### GitHub Actions Workflows
- **Security Scan** (`.github/workflows/security-scan.yml`) — Trivy filesystem vulnerability scan (`CRITICAL,HIGH`, fails on fixable CVEs)
- **Test and Coverage** (`.github/workflows/codecov.yml`) — Web Vitest suite with coverage, production build, and Codecov upload
- **Mobile CI (Android-Only)** (`.github/workflows/mobile-ci.yml`) — Full 8-workspace typecheck, mobile lint, shared package/mobile/web Vitest suites, web build gate, and Android APK release builds on `android-v*` tags or manual dispatch

---

## Deployment

- **Web**: Deploy `apps/web` to Vercel (set `NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, and `GEMINI_API_KEY` in project settings).
- **Android**: Push an `android-v*` git tag (or trigger `workflow_dispatch` on **Mobile CI**) to assemble and publish the release APK to GitHub Releases.

---

## License

This project is private / unlicensed unless a `LICENSE` file is added by the repository owner.
