# Web Finance Page Redesign — "Editorial Mercury Calm"

## 1. Understanding Summary
- **What is being built:** A full UI/UX redesign of the **Web Finance page** (`apps/web`) covering the top header, 4-tab navigation (`Overview`, `Activity`, `Bills & Plans`, `Accounts`), and all four tab layouts.
- **Why it exists:** Eliminate header crowding, duplicate CTAs (`Ask AI`, `Budgets`, `SMS`), nested double-tab navigation (6 sub-tabs inside `Bills & Debt`), monospace prose noise, and analytics duplication — turning Finance into a calm, decision-first daily money workspace.
- **Who it is for:** HabitFlow web users (desktop & mobile web) managing personal INR finances (UPI, Bank, Cash, Credit Cards, SIPs, EMIs, Bills, Commitments, and Friend ledgers).
- **Hero & Layout Direction:** **Editorial Mercury Calm** — anchored on Overview by a **Net Worth & Cash Balance + 30-day sparkline | Top Accounts** hero, followed by **Monthly Pulse (Safe-to-Spend + Income/Spent/Invested) | Upcoming Bills**, and **Top Categories (max 5) | Recent Activity (max 5)**, with deep 4-mode charts linking cleanly to `/analytics?tab=finance`.
- **Header & Secondary Tooling:** Ultra-lean header (`Finance` + Month switcher + Private Mode eye toggle + `+ Add` split button + quiet Ask AI icon + `⋯` overflow). Secondary tools across `Activity` (filters/CSV/Report), `Bills & Plans` (6 tracker types → unified view + Calendar toggle), and `Accounts` (row actions, Categories, Reset) are tucked behind clean triggers/collapsibles.
- **Explicit Non-Goals:**
  - No changes to `apps/mobile` (Expo app) in this pass.
  - No backend, Supabase schema, sync engine, or Zustand store data-model changes.
  - No functional redesign of the inner forms/flows of existing modals (`AddTransactionModal`, `MonthlyBudgetModal`, `SmsImportModal`, `AskFinancesDrawer`, credit card & friend dialogs).

## 2. Non-Functional Requirements & Explicit Assumptions
- **Theme & Accessibility:** Strictly uses HabitFlow's existing CSS semantic tokens (`--background`, `--card`, `--border`, `--primary`, `--muted-foreground`, etc.) so all **6 themes × Light/Dark modes** work automatically, with WCAG AA contrast and `tabular-nums` sans-serif for numbers.
- **Privacy:** The **Private Mode** eye toggle masks `₹` amounts across the Finance page (`₹••••`) and persists locally via `localStorage` (`habitflow:finance-private-mode`, off by default, hydrated post-mount to prevent SSR mismatch).
- **Performance & Scale:** Keeps dynamic lazy-loading for non-Overview tabs, preserves paginated/deferred ledger rendering and `React.memo` row isolation in `Activity`, and avoids unnecessary re-renders or layout shift.
- **Compatibility & Reliability:** Preserves all existing URL deep links (`?tab=`, `?sms=`, `?ask=1`, `?add=1`), custom events (`open-finance-add-entry`), `Activity` keyboard triage shortcuts (`/`, `j/k`, `r/e/d`), Guided Tour class anchors (`tour-finance-*`, `tour-safe-to-spend`, `tour-finance-sms`), and existing unit/render tests.
- **Mobile Web Polish:** Header fits cleanly on a single row on `390px` viewports without wrapping into cluttered pill walls, and underline tab labels stay scannable.

## 3. Final Design Specification

### 3.1 Shell, Header, Navigation & Shared Primitives
- **Container:** `max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:py-7 md:pb-12 space-y-6`.
- **Typography Reset:** Sans-serif (`font-sans`) with `tabular-nums` for all monetary values and counts; no `font-mono` on prose, subtitles, or dates.
- **Single-Row Header:**
  - Left: `Finance` heading + compact Month stepper (`‹ Dec 2026 ›`).
  - Right: Private Mode eye toggle (`Eye`/`EyeOff`), quiet Ask AI icon (`Sparkles`), primary **`+ Add` split button** (`Add Transaction`, `Import SMS`, `Monthly Budgets`), and **`⋯` overflow menu** (`Deep Analytics`, `Export CSV`, `Guided Tour`).
- **Flat Underline Tab Bar:** `Overview · Activity · Bills & Plans · Accounts` with hairline bottom border and `2px` active indicator; `Activity` displays a subtle badge only when `needsReviewCount > 0`.
- **Shared Primitives (`apps/web/src/components/finance/shared/`):**
  - `FinancePrivacyContext` (`FinancePrivacyProvider`, `useFinancePrivacy`, `FinanceAmount`).
  - `FinanceCard` (consistent `rounded-2xl border border-border/80 bg-card` wrapper).
  - `buildDailyLiquidBalanceSeries` (pure 30-day backwards balance reconstruction from liquid accounts and transactions).

### 3.2 Overview Tab — 3-Row Mercury Canvas
- **Conditional Notice Banner:** Single slim inline banner rendered only when `needsReviewCount > 0` or a `critical` anomaly exists.
- **Row 1 (`7 / 5` split):**
  - `BalanceHeroCard`: Toggleable `Liquid Cash` (30-day daily sparkline) / `Net Worth` (6-month trend), dominant `<FinanceAmount />`, compact `↗ in` / `↘ out` monthly deltas, and borderless Recharts `AreaChart` (zero Y-axis, zero gridlines, zero legend).
  - `TopAccountsCard`: Up to 5 active accounts as single-line rows + `View all →`.
- **Row 2 (`6 / 6` split):**
  - `MonthlyPulseCard`: Safe-to-Spend daily/monthly buffer (or graceful `"Spent this month"` if no budget is set), slim `h-1.5` pace bar with ideal-pace tick, collapsible `"How it's calculated"`, and `Income · Spent · Invested` footer.
  - `UpcomingBillsCard`: Next 4 obligations within 30 days with due status and 1-click `Pay` / `Settle` / `Log SIP` action + `View all →`.
- **Row 3 (`5 / 7` split):**
  - `OverviewCategorySection`: Top 5 categories as clean `h-1.5` progress rows (no Pace/Donut toggle), clicking drills into `Activity`.
  - `OverviewRecentTransactions`: Latest 5 transactions with `View all →`.
- **Quiet Footer Link:** `"Deep Analytics (Forecast, Cash Flow & Trends) →"` navigating to `/analytics?tab=finance`.

### 3.3 Activity, Bills & Plans, and Accounts Tabs
- **Activity Tab:** Single-row sticky toolbar (`Search`, Type pills, `Filters` Popover holding Category/Account/Needs Review/Date/Amount filters, and `⋯` menu holding Report/SMS/CSV Import/Export). Active filter chips render below only when filters are active. Preserves `React.memo` row isolation and keyboard shortcuts.
- **Bills & Plans Tab (`TrackersTab`):** Eliminates the 6 nested sub-tabs. Features a top `Due Next 30d` summary + `List | Calendar` toggle, a compact vertical `Due Soon` list (capped at 5 with expand), a single row of category filter chips (`All · Bills & Subs · EMIs · SIPs · Commitments · Friends`), and collapsible hairline sections.
- **Accounts Tab:** Compact `AccountsSummaryHeader` (`Net Worth`, `Assets` vs `Liabilities` bar, `+ Add Account`), Liquid Accounts + Credit Cards with quiet `⋯` row menus on both desktop and mobile, and collapsed-by-default `Categories & Budgets` and `Data Management & Fresh Start` disclosures at the bottom.

### 3.4 Edge Cases & Verification
- Empty states for zero accounts, unset budget, and zero upcoming bills stay calm and actionable.
- Private Mode masks all `<FinanceAmount />` outputs and hides sparkline hover values.
- Verified via Vitest (`finance-mercury-primitives.test.tsx` + existing finance suite including `ActivityTransactionRow.render.test.tsx`), `tsc --noEmit`, `eslint`, and `next build`.

## 4. Decision Log
1. **Scope:** Web Finance full redesign (Header + all 4 tabs) · *Alternatives:* Overview-only, Web+Mobile · *Why:* Biggest clutter reduction with clean, focused delivery.
2. **Hero Anchor:** Mercury-style Balance/Net Worth + 30D Sparkline | Top Accounts · *Alternatives:* Safe-to-Spend hero, 4-KPI Monarch strip · *Why:* Immediate grounded financial anchor; surfaces Net Worth without hiding it in Tab 4.
3. **Navigation:** 4 flat underline tabs (`Overview · Activity · Bills & Plans · Accounts`), zero nested sub-tab bars · *Alternatives:* 3 tabs, left sidebar · *Why:* Eliminates the 6-sub-tab maze in `Bills & Debt` while keeping mental model familiar.
4. **Header:** Single-row Mercury bar + Private Mode + `+ Add` split button + `⋯` · *Alternatives:* 2-action bar, pill strip · *Why:* Removes 6-button mobile wrap and 3× duplicate CTAs.
5. **Deep Charts:** Delegate 4-mode charts to `/analytics?tab=finance` · *Alternatives:* Inline drawer, keep on Overview · *Why:* Prevents duplicating `FinanceAnalyticsTab` and keeps Overview calm.
6. **Visual Style:** Editorial Mercury Calm honoring all 6 HabitFlow CSS themes · *Alternatives:* Soft Copilot cards, dense ledger · *Why:* Crisp hairline hierarchy without breaking theme switching.
7. **Secondary Tools:** Popover/overflow/collapsible menus; preserve 100% of existing modals & store · *Alternatives:* Redesign modals too · *Why:* YAGNI — fixes clutter with zero backend/store risk.

---

## 5. Mobile Parity (`apps/mobile` — Android / Expo)
- **Header & Quick Actions:** Lean single-row header (`Finance`, compact Month pill, Private Mode eye toggle persisted via `expo-secure-store`, `+` button for `AddTransactionSheet`, and `⋯` opening `FinanceQuickActionsSheet` for Scan Receipt, Auto-SMS Import, Monthly Budgets, and Ask Finances AI), replacing the 2×2 pill grid on Overview.
- **4-Tab Hairline Underline Bar:** Equal-width `Overview · Activity · Bills · Accounts` bar with `2px` active indicator and `Activity` pending-review badge — eliminates horizontal chip clipping.
- **Overview Stack:** Conditional review notice banner → Balance Hero (`Liquid Cash | Net Worth` toggle + borderless `react-native-svg` 30-day sparkline + In/Out deltas) → Top Accounts (max 4) → Monthly Pulse (Safe-to-Spend + pace bar + Income/Spent/Invested) → Upcoming Bills (next 4 within 30d) → Recent Activity (max 5).
- **Decluttered Activity / Bills / Accounts:** Activity uses Search + `Filters` `ModalSheet` + Type row and removes redundant row pencils; Bills uses `Due next 30d` summary + `List | Calendar` toggle + filter chips + collapsible sections; Accounts uses compact `True Net Worth` hero + single grouped hairline card for Bank/UPI/Investments + Credit Cards + bottom `Categories & Budgets` row.

