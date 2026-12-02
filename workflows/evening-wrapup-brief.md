# Workflow Spec: Evening 30-Sec Wrap-Up Loop

- **Trigger:** Scheduled daily at `21:30` local time (`habitflow://daily-brief?mode=evening`) or on-demand from Home / More.
- **Data Aggregated (Local-First):**
  - Unreviewed (`needsReview: true`) Finance transactions from SMS/UPI capture or Quick Expense Widget.
  - Unchecked active habits scheduled for today.
  - Today's Mood check-in status.
- **Push-Right Checkpoint:** Pending bank/UPI alerts and incomplete habits are staged automatically throughout the day so the user reviews once at night in under 30 seconds.
- **Brief Layout & Actions:**
  1. Pending Expense Review list with 1-tap `Approve` or `Delete`.
  2. Remaining Today's Habits with 1-tap `Complete` checkboxes.
  3. 1-tap Mood Check-In row (`Great`, `Calm`, `Okay`, `Low`).
