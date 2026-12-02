# Workflow Spec: Morning Plan Brief Loop

- **Trigger:** Scheduled daily at `08:00` local time (`habitflow://daily-brief?mode=morning`) or on-demand from Home / More.
- **Data Aggregated (Local-First):**
  - Safe-to-Spend today (`₹`) and monthly budget remaining from `@habitflow/controllers` Finance Store.
  - Recurring bills & EMIs due within the next 3 days.
  - Top 3 open Most Important Tasks (sorted by Urgent + Important, then Priority, then Due Date).
- **Push-Right Checkpoint:** All calculations run locally in SQLite before waking the user; notification opens a single decision-ready brief screen.
- **Brief Layout & Actions:**
  1. Safe-to-Spend today card + 3-day upcoming dues list with 1-tap `Mark Paid`.
  2. Top 3 MITs with 1-tap `Done` checkbox.
  3. 1-tap `Start Focus Timer` on top task.
