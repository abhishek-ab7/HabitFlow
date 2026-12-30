# HabitFlow automation and memory

Approved scope, 30 December 2026. Baseline commit `6d81904`. See [research and alternatives](personal-os-research.md).

## Understanding

- Extend HabitFlow for one person's Android and web workflow. Gemini remains the conversational interface.
- Capture workouts and expenses automatically when the source, account and rule are unambiguous.
- Connect verified activity to explicitly linked habits. Never infer meal consumption or individual exercise sets from a purchase or session.
- Reduce repeated prompts through Daily Brief reminders, suggested next actions and weekly feedback.
- Keep personal memory editable and removable. Only explicitly shared entries are available through MCP.
- Keep the system useful offline. Assume a typical personal history, a target of 30 seconds for routine review, and no new paid service. No money movement or external messaging.

## Decisions

| Choice | Alternative considered | Reason |
|---|---|---|
| Existing HabitFlow and its MCP server | Independent assistant | The user already uses Gemini with HabitFlow. |
| Shared TypeScript rules and Android capture | Android-only or server-side rules | Reuse across clients and retain local processing. |
| Extend the last four commits | Replace Health Connect | Existing Settings, history, exports and Daily Brief remain useful. |
| Exact repeats are ignored. Ambiguous evidence becomes a draft | Store tentative financial and nutrition records | Unapproved entries must have no effect on totals. |
| Private by default, sharing per entry, review suggestions | Automatically learn and publish inferences | The owner controls what becomes a memory and what Gemini can retrieve. |

## Capture and automation

Use explicitly enabled sources and per-user storage. Never process an event under a different account after logout. Check permissions per data type. On resume or supported background work, read external workouts, steps, sleep and weight. Exclude HabitFlow's own records. Keep manual details when reconciling, use local calendar days and guard against overlapping providers. Group exports by type and count only successful batches. Preserve retryable work on failures.

Approved merchant rules apply only to unambiguous amounts, accounts and categories within limits. Identify exact transaction references or source IDs separately from similar purchases. Keep possible duplicates and unknowns in a private review queue. Approval must recheck existing records before posting. Rejection must not change balances. Any inferred meal needs explicit confirmation. Explicitly linked habit completions are idempotent and respect rest days and manual corrections.

## Gemini and memory

Reuse the existing account-scoped MCP connection. Provide daily context, next actions, review counts, weekly trends and goal blockers from synced data. Keep raw SMS, private memories and pending suggestions out of context. The owner can edit, link, approve, share, unshare or delete entries. A suggestion cannot make itself trusted or shared. Fail closed for missing permissions or unavailable storage. Offline changes must be clearly distinguished from changes already published to Gemini.

## Review decisions

- Accepted both replay objections. A capture draft can only be approved on its originating Android installation. Check its durable identifier inside the balance transaction. Treat matching references on other synced records as duplicates. Never queue public sharing offline. Recheck the current owner and revision for online edits. Deletion or revocation invalidates prior share requests.

- Accepted both constraint objections. Filter private and proposed entries before computing any derived MCP output. Preserve existing stable Health Connect client record IDs and versions across retries and test interrupted acknowledgement.

- Accepted both usability objections. Label device-only review counts with where to approve. Sharing changes and deletions require an online acknowledgement. On failure explain that previous visibility remains in effect.

## Verification

Exercise Android resume and background permission fallback, replay after interruption, mixed export types, duplicate detection, cross-account isolation, unchanged pending balances, explicit meal consent, linked habit rules, daily scheduling, MCP scope checks and memory visibility. Use synthetic data only for tests. Validate native integrations separately from mocks.
