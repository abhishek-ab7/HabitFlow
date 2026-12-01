import { z } from 'zod';

// Pure-TS Zod v4 Schemas & Contracts for Weekly Review (Zero DOM / Next.js imports)

export const HabitProposalSchema = z.object({
  id: z.string(),
  domain: z.literal('habit'),
  habitId: z.string(),
  title: z.string(),
  rationale: z.string(),
  actionType: z.enum(['set_two_minute_floor', 'adjust_target_days', 'shift_reminder_time']),
  payload: z.object({
    twoMinuteVersion: z.string().optional(),
    targetDaysPerWeek: z.number().int().min(1).max(7).optional(),
    reminderTime: z.string().optional(),
  }),
});

export const FinanceProposalSchema = z.object({
  id: z.string(),
  domain: z.literal('finance'),
  title: z.string(),
  rationale: z.string(),
  actionType: z.enum(['adjust_category_budget', 'flag_subscription_review', 'set_spend_alert']),
  payload: z.object({
    categoryId: z.string().optional(),
    suggestedLimitINR: z.number().positive().optional(),
    subscriptionName: z.string().optional(),
  }),
});

export const MitProposalSchema = z.object({
  id: z.string(),
  domain: z.literal('task'),
  title: z.string(),
  rationale: z.string(),
  actionType: z.literal('preselect_mits'),
  payload: z.object({
    taskIds: z.array(z.string()).min(1).max(3),
  }),
});

export const WeeklyReviewProposalSchema = z.discriminatedUnion('domain', [
  HabitProposalSchema,
  FinanceProposalSchema,
  MitProposalSchema,
]);

export const WeeklyReviewOutputSchema = z.object({
  rootCause: z.object({
    headline: z.string(),
    explanation: z.string(),
    primaryDomain: z.enum(['habit', 'finance', 'fitness', 'task', 'cross_domain']),
  }),
  proposals: z.array(WeeklyReviewProposalSchema).max(3),
  source: z.enum(['gemini', 'deterministic']),
});

export const WeeklyReviewDigestInputSchema = z.object({
  todayIso: z.string().min(4),
  weeklyCompletionRate: z.coerce.number().min(0).max(100),
  bestHabitName: z.string().nullable().optional(),
  bestHabitRate: z.coerce.number().nullable().optional(),
  safeToSpendMonthly: z.coerce.number(),
  safeToSpendDaily: z.coerce.number(),
  junkSpend14dInr: z.coerce.number().nonnegative(),
  emptyKcal14d: z.coerce.number().nonnegative(),
  topTriggerLabel: z.string().nullable().optional(),
  triggerMultiplier: z.coerce.number().nullable().optional(),
  workouts7dCount: z.coerce.number().nonnegative(),
  avgSteps7d: z.coerce.number().nonnegative(),
  catalog: z.object({
    habits: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          targetDaysPerWeek: z.coerce.number().optional(),
        })
      )
      .max(25),
    categories: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          slug: z.string(),
          monthlyBudgetLimit: z.coerce.number().optional(),
        })
      )
      .max(25),
    tasks: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          priority: z.string(),
        })
      )
      .max(15),
  }),
});

export type HabitProposal = z.infer<typeof HabitProposalSchema>;
export type FinanceProposal = z.infer<typeof FinanceProposalSchema>;
export type MitProposal = z.infer<typeof MitProposalSchema>;
export type WeeklyReviewProposal = z.infer<typeof WeeklyReviewProposalSchema>;
export type WeeklyReviewOutput = z.infer<typeof WeeklyReviewOutputSchema>;
export type WeeklyReviewDigestInput = z.infer<typeof WeeklyReviewDigestInputSchema>;
