# Personal OS research for HabitFlow

Official documentation reviewed on 30 December 2026. The examples and tradeoffs below are inferences from the documented behavior. No product accounts or personal data were used.

## Personal logging review

The owner chose reducing manual entry across expenses, meals, workouts and habits as the first priority. They want verified events logged once and guesses or potential duplicates held for approval. This review covers the local source at `6d81904` and selected tests. It does not establish what is running on a particular device.

### Where manual work and uncertainty enter

| Area | What the code does | Why it matters |
|---|---|---|
| Expenses | [Android notifications](../apps/mobile/native-modules/android-sms-capture/android/src/main/java/tech/habitflow/smscapture/NotificationHelper.kt#L37) prompt for confirmation. [Smart capture](../apps/mobile/services/sms-capture-bridge.ts#L276) separately evaluates approved merchant rules and amount limits. I found only a [test](../apps/mobile/services/__tests__/smart-background-capture.test.ts#L90) calling that processor. | The processor's review branch stores uncertain items as transactions. [Notification writes](../apps/mobile/services/notification-actions.ts#L174) use an [insert that also adjusts the account balance](../packages/controllers/src/vault-mutations.ts#L59). The review flag alone does not hold the financial change for approval. |
| Meals | [Android's transaction form](../apps/mobile/components/finance/AddTransactionSheet.tsx#L507) invokes [meal logging](../apps/mobile/components/finance/transaction-modal/tx-modal-helpers.ts#L129) for purchases categorized as junk food. Other dining uses a separate opt-in. The [estimate](../packages/core/src/fitness/finance-bridge-helpers.ts#L78) can fall back to price. | Spending ₹300 on a shared order establishes the purchase. It gives no reliable evidence of who ate what or the portion size. |
| Workouts | [Sync Today and history](../apps/mobile/components/fitness/HealthConnectCard.tsx#L276) import [Health Connect sessions](../apps/mobile/services/health-connect.ts#L387) with a source identifier, duration and an empty exercise list. | Importing the same source ID twice is guarded. A separate voice log of that workout has a [different source](../packages/controllers/src/hooks/useQuickCaptureController.ts#L169). Sets, reps and load cannot be inferred from duration. |
| Habits | [Web fitness rules](../apps/web/src/lib/stores/mediator/fitness-event-handler.ts#L25) cover workouts, steps and sleep. Android [Quick Capture](../packages/controllers/src/hooks/useQuickCaptureController.ts#L142) saves multiple kinds of records but has no habit completion action. [Live voice](../packages/ai-contracts/src/live-tool-catalog.ts#L461) chooses the first matching habit name. | Saying “walk” can match both “morning walk” and “walk after dinner”. A single match chosen by list order is weak evidence. |

**A second source of duplicate risk.** The [web capture controller](../apps/web/src/components/quick-capture/useQuickCaptureController.ts#L131) retains ambiguity and duplicate warnings. The [Android controller](../packages/controllers/src/hooks/useQuickCaptureController.ts#L105) retains actions, source and summary. Its save loop checks which actions are enabled. A selectable preview does not guarantee that a warning was shown.

**What the tests establish.** All 29 tests passed in the six Android suites for Health Connect, SMS capture, smart background capture, notification actions, capture helpers and Daily Brief. This verifies the covered functions with fixtures. Background delivery on a phone, recognition accuracy and the amount of time saved remain unmeasured.

### Relevant product comparisons

- [axio](https://www.axio.co.in/blogs/managing-money-with-axio) describes using transactional SMS to track bank, UPI, credit card and wallet expenses automatically. Its public overview does not establish how it handles two similar purchases or a shared order.
- [Habitify](https://docs.habitify.me/health-connect-integration) lets users link one habit to a Health Connect metric and goal. It records completion when the threshold is reached and allows manual overrides. [Android's aggregation documentation](https://developer.android.com/health-and-fitness/health-connect/aggregate-data) explains how overlapping activity and sleep sources are handled. HabitFlow's [daily step import](../apps/mobile/services/health-connect.ts#L362) sums raw records, so overlapping sources can inflate the total.
- [MacroFactor Describe](https://help.macrofactorapp.com/en/articles/216-log-foods-with-describe) accepts spoken or typed meal descriptions, then lets users correct foods and portions before logging. This separates the effort of describing food from the effort of searching for each ingredient.
- [Hevy](https://help.hevyapp.com/hc/en-us/articles/36957110114455-Health-Connect-Not-Receiving-Hevy-Data-Here-s-How-to-Fix-It) documents sharing workout data through Health Connect. That establishes an exchange path, without guaranteeing a receiving app imports every set.

### Decision log

| Decision | Alternative considered | Reason |
|---|---|---|
| Focus first on reducing repeated logging | Daily scheduling, inbox triage or weekly planning | The owner selected the four logging workflows as the priority. |
| Auto-log verified events and request approval for uncertain entries or possible duplicates | Approve everything or correct mistakes afterward | The owner wants fewer manual steps while retaining control over guesses. |
| Include automatic workout tracking, expense capture, broader life logging, MCP improvements, rule-based automation and personal memory | Address capture in isolation | The owner also identified repeated prompts, switching apps, difficulty interpreting data and missed follow-through. |
| Allow preapproved, reversible actions within explicit limits | Require approval for every routine action | The owner chose bounded autonomy. Sending messages, changing commitments and sensitive financial changes still require approval. Autonomous payments are out of scope. |

### Confirmed scope

The owner chose to extend HabitFlow with shared TypeScript rules, Android capture and MCP access via the existing Gemini connection. See the [approved design and decision log](PLAN-habitflow-personal-os.md).

The [existing MCP briefing](../apps/web/src/lib/mcp/tools/briefing-insights.ts#L10) provides a starting point for daily context. [Settings](../apps/web/src/lib/mcp/tools/mood-settings-handlers.ts#L136) expose profile and app preferences. The review found no dedicated MCP tools for inspecting, correcting or deleting long-term personal memories. Approval to design these capabilities does not grant access to personal accounts or enable automatic changes.

## Other personal OS comparisons

### Sunsama — daily planning and rollover

**Documented behavior.** In [Legacy Daily Planning](https://help.sunsama.com/docs/usage-guides/daily-planning/legacy/), Sunsama compares estimated work with a daily limit and shows the projected finish time. Users can defer tasks or reserve calendar time. [Autoplan, currently in beta](https://help.sunsama.com/docs/usage-guides/daily-planning/), uses connected tools, priorities and calendar commitments to create or move tasks. Users can review the changes and undo individual actions or the entire run.

[At midnight](https://help.sunsama.com/docs/getting-started/basics/task-rollover-and-recurring-tasks-the-basics/), unfinished tasks move to the next day. Repeated rollovers can trigger archiving at a configurable threshold. When the next occurrence of a recurring task arrives, Sunsama removes the older unedited copy. Edits such as logged time preserve it.

**Example and tradeoff.** An unfinished passport renewal appears tomorrow without re-entry. A missed, untouched daily walk leaves just tomorrow's walk. That keeps the list short, but counting outstanding walks would understate how many days were missed.

### Reclaim — flexible routines and deadlines

**Documented behavior.** [Reclaim 2.0 Habit rules](https://help.reclaim.ai/en/articles/15280604-reclaim-2-0-faq) determine whether a recurring activity can move within a window, shorten, skip a day or keep its slot during a conflict. [Tasks](https://help.reclaim.ai/en/articles/11325700-habits-vs-tasks-vs-focus-time-when-to-use-each-in-reclaim) use estimated effort, priority and due date to reserve work time around meetings. [Scheduling can fail](https://help.reclaim.ai/en/articles/5903945-why-isn-t-reclaim-scheduling-something) if no eligible slot meets the minimum duration and no lower-priority item can move.

**Example and tradeoff.** A meeting displaces a 30-minute lunch walk. A rule allowing a 20-minute minimum could save the walk in a shorter gap. A separate 45-minute renewal task due Friday could still go unscheduled if it requires one uninterrupted session. Flexibility helps only within the limits set for each activity.

### Notion Custom Agents — recurring and event-driven work

**Documented behavior.** [Custom Agents](https://www.notion.com/help/guides/build-your-first-custom-agent) can run on a schedule or when an event occurs, such as a page being added to a database. They can compile weekly reports from task records. [Resource permissions and agent sharing](https://www.notion.com/help/custom-agents-sharing-and-permissions) are separate. The agent uses its own access, so someone who can interact with it may learn information from rows they cannot open directly.

**Example and tradeoff.** Every Friday, an agent with read access to a task database and edit access to a weekly review page could list completed errands and overdue renewals. That saves manual compilation. Sharing the agent could also expose private errand details even if the database stays restricted.
