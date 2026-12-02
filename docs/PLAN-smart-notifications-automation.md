# Smart Background Automation & Interactive Notifications (Android)

**Status:** Design Approved — Ready for Implementation  
**Target Platform:** Android (`apps/mobile`, `platforms: ["android"]`)  
**Branch:** `app`

---

## 1. Understanding Summary

HabitFlow Android will gain zero-friction background automation and actionable shade notifications across three flows:

1. **Instant UPI / Bank SMS Confirm Notification:** When `HabitFlowNotificationListener` or `HabitFlowSmsReceiver` captures a financial alert in the background, parse amount, type (`expense`/`income`), and merchant on-device immediately and post a `"Log ₹385 at Swiggy?"` notification with **`Approve`**, **`Edit`**, and **`Ignore`** actions.
2. **Interactive Habit & Bill Reminder Notifications:** Habit reminders expose **`Done`** and **`Snooze 1h`**; 3-day Bill/EMI alerts expose **`Mark Paid`** and **`Snooze 1d`**—updating local SQLite, sync queue, and home-screen widgets without opening the app.
3. **Ongoing Pomodoro Foreground Service & Auto-Checkoff:** Active Focus / Urge-Surf timers display a persistent notification with **`Pause/Resume`**, **`+5m`**, and **`Complete`** controls, and automatically check off any linked habit upon completion.

### Explicit Non-Goals
- No silent/unconfirmed auto-logging of unknown alerts.
- No Android Quick Settings Tiles or App Icon Shortcuts in this scope.
- No changes to `apps/web`.

---

## 2. Assumptions & Constraints

- **Android-only:** All native Kotlin receivers, services, and `expo-notifications` categories are gated to Android (`Platform.OS === 'android'`).
- **On-device privacy:** All SMS/UPI parsing runs locally in Kotlin; no raw SMS/notification text leaves the device.
- **File size discipline:** Every touched TypeScript/Kotlin file in `apps/mobile/` stays under **350 LOC**.
- **Local-first & widget sync:** Background mutations use `openAndroidHabitFlowDb()`, enqueue sync records, and call `requestWidgetUpdate()` for `HabitsWidget`, `SafeSpendWidget`, and `QuickExpenseWidget`.
- **Web parity intact:** `apps/web` tests and build must remain green.

---

## 3. Decision Log

| Decision | Choice | Rationale |
|---|---|---|
| Architecture | **Hybrid Native Kotlin Poster + Headless JS / SQLite Action Bridge** (Approach 1) | Native Kotlin guarantees <1s UPI/SMS alerts and reliable Pomodoro countdowns even when JS is killed; Headless JS reuses existing `openAndroidHabitFlowDb()`, sync queue, and widget refresh logic without duplicating SQLite schema in Kotlin. |
| UPI/SMS Deduplication | 2-minute `amount + normalizedMerchant` window | Prevents duplicate notifications when both a bank SMS and a UPI app notification fire for the same payment. |
| Habit & Bill Actions | `expo-notifications` categories + `Notifications.registerTaskAsync` | Native-feeling action buttons that wake a headless background task for `Done`, `Snooze 1h`, `Mark Paid`, and `Snooze 1d`. |
| Pomodoro Persistence | Android `ForegroundService` (`specialUse`: `pomodoro_timer`) + `SharedPreferences` | Native chronometer countdown avoids JS background throttling and keeps `pomodoro-store.ts` in sync on app resume. |
| Failure Fallback | Idempotent keys + `SharedPreferences` pending-action queue | If background SQLite is locked or headless boot fails, actions replay cleanly on the next widget update or app foreground. |

---

## 4. Final Design

### 4.1 Notification Channels
1. `habitflow_upi_confirm` (`IMPORTANCE_HIGH`) — Instant UPI/SMS confirm prompts (`Approve`, `Edit`, `Ignore`).
2. `habitflow_habit_reminders` (`IMPORTANCE_HIGH`) — Habit reminders (`Done`, `Snooze 1h`).
3. `habitflow_bill_reminders` (`IMPORTANCE_HIGH`) — 3-day Bill/EMI alerts (`Mark Paid`, `Snooze 1d`).
4. `habitflow_pomodoro_ongoing` (`IMPORTANCE_LOW`, silent) — Persistent timer (`Pause/Resume`, `+5m`, `Complete`).

### 4.2 Native Kotlin Components (`apps/mobile/native-modules/android-sms-capture/`)
- `FinancialAlertParser.kt`: Regex/heuristic parser for INR amounts, debit/credit classification, merchant extraction, and 2-minute dedup key.
- `NotificationHelper.kt`: Channel creation & `NotificationCompat` builders for UPI confirm + Pomodoro completion alerts.
- `NotificationActionReceiver.kt`: Handles `Approve`, `Ignore`, and Pomodoro shade actions (`Pause/Resume`, `+5m`, `Complete`), updating `CapturedEventStore` / `PomodoroForegroundService` and dispatching `HabitFlowHeadlessActionService` (`HeadlessJsTaskService`).
- `PomodoroForegroundService.kt`: Countdown service with `setUsesChronometer(true)` + `setChronometerCountDown(true)` and `SharedPreferences` state sync.
- `AndroidManifest.xml` (module): Declares `NotificationActionReceiver`, `HabitFlowHeadlessActionService`, `PomodoroForegroundService` (`foregroundServiceType="specialUse"`), and `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_SPECIAL_USE` / `POST_NOTIFICATIONS` permissions.

### 4.3 TypeScript & Headless Action Bridge (`apps/mobile/`)
- `services/alert-notifications.ts`: Registers `habitflow_upi_confirm`, `habitflow_habit_reminders`, `habitflow_bill_reminders`, `habitflow_pomodoro_ongoing` channels and `HABIT_REMINDER` / `BILL_REMINDER` notification categories.
- `services/notification-actions.ts`: Headless action executor (`approveCapture`, `completeHabit`, `snoozeHabit`, `markBillPaid`, `snoozeBill`, `completePomodoroLinkedHabit`) using `openAndroidHabitFlowDb()` + sync queue + `requestWidgetUpdate()` + pending-queue replay.
- `services/headless-tasks.ts`: Registers `Notifications.registerTaskAsync` and `AppRegistry.registerHeadlessTask('HabitFlowNotificationAction', ...)`.
- `app/finance.tsx` (or capture modal route): Handles `habitflow://finance/capture?...` deep-link pre-fill from **`Edit`** action.
- `packages/controllers/src/stores/pomodoro-store.ts` & mobile bridge: Syncs timer start/pause/resume/+5m/stop with `PomodoroForegroundService`.

### 4.4 Verification Plan
- **Unit tests (`@habitflow/mobile`):** Parser parity, dedup window, idempotent `Approve`/`Done`/`Snooze`/`Mark Paid`/Pomodoro auto-checkoff handlers, and pending-queue replay.
- **Static checks:** `npm run typecheck`, `npm run build:web`, `@habitflow/web` & `@habitflow/controllers` test suites.
- **Device/Emulator (`emulator-5554`):** Signed release APK build, simulated SMS broadcast via `adb`, shade action verification (`Approve`, `Edit`, `Ignore`, `Done`, `Snooze 1h`, `Mark Paid`, `Snooze 1d`), and Pomodoro countdown + linked habit auto-checkoff.
