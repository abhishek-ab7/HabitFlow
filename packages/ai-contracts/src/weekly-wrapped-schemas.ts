import { z } from 'zod';

export const WeeklyWrappedNarrationInputSchema = z.object({
  periodLabel: z.string().min(1).max(80),
  txFingerprint: z.string().min(1).max(120),
  totalSpentInr: z.number().nonnegative(),
  prevWeekSpentInr: z.number().nonnegative(),
  deltaPct: z.number().nullable(),
  totalIncomeInr: z.number().nonnegative(),
  totalInvestedInr: z.number().nonnegative(),
  txCount: z.number().int().nonnegative(),
  topCategoryName: z.string().max(80).nullable(),
  topCategorySharePct: z.number().min(0).max(100),
  topMerchantName: z.string().max(80).nullable(),
  noSpendDaysCount: z.number().int().min(0).max(7),
  peakSpendDayLabel: z.string().max(40).nullable(),
  peakSpendAmountInr: z.number().nonnegative(),
  junkSpendInr: z.number().nonnegative(),
  workoutCount: z.number().int().min(0),
  habitCompletionRatePct: z.number().min(0).max(100).nullable(),
  localInsights: z.array(z.string().max(240)).max(6),
});

export const WeeklyWrappedNarrationOutputSchema = z.object({
  badgeTitle: z.string().min(1).max(60),
  slideHeadlines: z.array(z.string().min(1).max(160)).min(1).max(6),
  aiTakeaway: z.string().min(1).max(400),
});

export type WeeklyWrappedNarrationInput = z.infer<typeof WeeklyWrappedNarrationInputSchema>;
export type WeeklyWrappedNarrationOutput = z.infer<typeof WeeklyWrappedNarrationOutputSchema>;
