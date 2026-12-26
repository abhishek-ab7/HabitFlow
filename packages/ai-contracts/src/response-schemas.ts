import { z } from 'zod';
import type { CaptureGraphResult } from './capture-state';
import type { CoachSwarmOutput } from './coach-swarm-types';
import * as prompts from './schemas';
import { WeeklyReviewOutputSchema } from './weekly-review-schemas';
import { WeeklyWrappedNarrationOutputSchema } from './weekly-wrapped-schemas';

const str = z.string();
const num = z.number();
const strings = z.array(str);
const priority = z.enum(['low', 'medium', 'high']);
const transactionType = z.enum(['expense', 'income', 'investment']);
const paymentMethod = z.enum(['upi', 'bank', 'cash', 'credit_card', 'wallet']);
const source = z.enum(['gemini', 'deterministic']);
const specialist = z.enum(['cfo', 'habit', 'fitness', 'goal']);
const action = { id: str.min(1), enabled: z.boolean() };
const duplicate = z.object({
  existingTxId: str, existingTitle: str, amount: num, date: str, reason: str,
});

export const captureResultSchema = z.object({
  detectedDate: str, summary: str, source,
  status: z.enum(['READY_TO_COMMIT', 'AWAITING_HUMAN']),
  detectedDomains: z.array(z.enum(['finance_food', 'fitness_bio', 'tasks'])),
  overallConfidence: num,
  ambiguities: z.array(z.object({
    id: str, actionId: str, field: z.literal('accountId'), question: str,
    options: z.array(z.object({ label: str, value: str })),
  })),
  duplicateWarnings: z.array(duplicate.extend({ id: str, actionId: str })),
  actions: z.array(z.discriminatedUnion('kind', [
    z.object({
      ...action, kind: z.literal('expense'), title: str, amount: num, txType: transactionType,
      accountId: str.optional(), accountName: str, categoryId: str.optional(), categorySlug: str,
      categoryName: str, date: str, isJunkFood: z.boolean(), linkDietMealId: str.optional(),
    }),
    z.object({
      ...action, kind: z.literal('meal'), name: str, calories: num, proteinG: num, carbsG: num,
      fatG: num, mealType: str, isJunk: z.boolean(), templateId: str.nullish(), date: str,
      linkedExpenseActionId: str.optional(),
    }),
    z.object({
      ...action, kind: z.literal('workout'), title: str, workoutType: str, durationMinutes: num,
      estimatedCaloriesBurned: num, exercises: z.array(z.record(str, z.unknown())), date: str,
    }),
    z.object({
      ...action, kind: z.literal('bio'), date: str, stepsDelta: num.optional(), stepsExact: num.optional(),
      waterDeltaMl: num.optional(), sleepHours: num.optional(), energyLevel: num.optional(),
      weightKg: num.optional(), waistInches: num.optional(),
    }),
    z.object({
      ...action, kind: z.literal('supplement'), supplementName: str,
      supplementId: str.optional(), servings: num, date: str,
    }),
    z.object({
      ...action, kind: z.literal('task'), title: str, priority, isUrgent: z.boolean().optional(),
      domainTag: z.enum(['health', 'finance', 'fitness', 'general']).optional(),
      dueDate: str.optional(), dueTime: str.optional(), estimateMinutes: num.optional(),
    }),
  ])),
}) satisfies z.ZodType<CaptureGraphResult>;

const coachSchema = z.object({
  greeting: str, focus: str, quote: str, energyForecast: priority.optional(),
  streaksAtRisk: strings.optional(), quickWins: strings.optional(), goalsDeadline: str.optional(),
  weekMomentum: z.enum(['up', 'down', 'stable']).optional(),
  consultedSpecialists: z.array(specialist).optional(),
  actionProposals: z.array(z.object({
    id: str, specialist, label: str, description: str, kind: z.enum(['create_task', 'navigate']),
    payload: z.object({ title: str.optional(), priority: priority.optional(), target: str.optional() }),
  })).optional(),
  guardrail: z.object({
    handoffsUsed: num, maxHandoffs: num, tokenBudget: num, readOnlyEnforced: z.literal(true),
  }).optional(),
}) satisfies z.ZodType<CoachSwarmOutput>;

export const responseSchemas = {
  '/api/ai/universal-capture': captureResultSchema,
  '/api/ai/transcribe-audio': z.object({ transcript: str }),
  '/api/ai/finance-qa': z.object({
    answer: str, source: z.enum(['gemini', 'local']), model: str, steps: num.optional(),
    toolCallsUsed: strings.optional(), fallbackReason: str.optional(),
  }),
  '/api/ai/coach': coachSchema,
  '/api/ai/weekly-review': WeeklyReviewOutputSchema,
  '/api/ai/weekly-wrapped': WeeklyWrappedNarrationOutputSchema,
  '/api/ai/scan-receipt': z.object({ items: z.array(z.object({
    id: str, title: str, merchantName: str, amount: num, type: transactionType, date: str,
    categorySlug: str, paymentMethodType: paymentMethod, referenceId: str.optional(), notes: str.optional(),
    confidence: num, fileName: str.optional(),
    sourceImageIndex: z.number().int().nonnegative().optional(),
    extractionSource: z.enum(['gemini', 'offline_ocr']).optional(),
    isMultiTransactionImage: z.boolean().optional(),
    duplicateWarning: duplicate.optional(),
  })) }),
  '/api/ai/parse-expense': z.object({ data: z.object({
    title: str, amount: num, type: transactionType, categorySlug: str, subcategory: str,
    paymentMethodType: paymentMethod, date: str, suggestedCommitmentKeyword: str.nullable(),
    tags: strings, confidence: num,
  }), source }),
  '/api/ai/analyze-goal': z.fromJSONSchema(prompts.smartGoalAnalysisSchema),
  '/api/ai/generate-milestones': z.fromJSONSchema(prompts.milestoneGenerationSchema),
  '/api/ai/generate-subtasks': z.fromJSONSchema(prompts.subtaskGenerationSchema),
  '/api/ai/prioritize-task': z.fromJSONSchema(prompts.taskPrioritySchema),
  '/api/ai/recommend-habits': z.fromJSONSchema(prompts.habitRecommendationSchema),
  '/api/ai/suggest-habit-stacks': z.fromJSONSchema(prompts.habitStackingSchema),
  '/api/ai/generate-habit-description': z.fromJSONSchema(prompts.habitDescriptionSchema),
  '/api/ai/personalize-quote': z.fromJSONSchema(prompts.quotePersonalizationSchema),
  '/api/ai/live-token': z.object({ token: str.min(1), model: str.min(1), expiresAt: str.min(1) }),
};

export type IntelligenceRoute = keyof typeof responseSchemas;
