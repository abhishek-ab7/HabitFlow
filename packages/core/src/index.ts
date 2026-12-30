export const PACKAGE_NAME = '@habitflow/core' as const;

// Domain types & constants
export * from './types';
export * from './adapters';
export * from './uuid';
export * from './date';

// Constants & templates
export * from './constants/workspace-modules';
export * from './constants/goal-templates';
export * from './constants/avatars';
export * from './constants/quotes';
export * from './constants/habit-form-helpers';

// Habit calculations
export * from './calculations';

// Finance pure engines
export * from './finance/format-helpers';
export * from './finance/credit-card-cycles';
export * from './finance/credit-card-cycle-helpers';
export * from './finance/statement-cycle-helpers';
export * from './finance/payday';
export * from './finance/recurring-dates';
export * from './finance/privacy-policy';
export * from './finance/ai-privacy';
export * from './finance/dedup';
export * from './finance/smart-capture-rules';
export * from './finance/ai-action-journal';
export * from './finance/budget-helpers';
export * from './finance/sms-extractors';
export * from './finance/sms-parser';
export * from './finance/sms-import-helpers';
export * from './finance/qa-analyzer';
export * from './finance/qa-handlers-core';
export * from './finance/qa-handlers-lifeos';
export * from './finance/forecast';
export * from './finance/anomalies';
export * from './finance/shared-analytics';
export * from './finance/transaction-classification';
export * from './finance/debt-payoff-sim';
export * from './finance/bill-calendar-events';
export * from './finance/friend-split-helpers';
export * from './finance/friend-split-draft';
export * from './finance/friend-split-plan';
export * from './finance/offline-expense-parser';
export * from './finance/ocr-receipt-parser';
export * from './finance/savings-goals';

// Fitness pure engines
export * from './fitness/shared-analytics';
export * from './fitness/exercise-library';
export * from './fitness/gym-workout-helpers';
export * from './fitness/workout-draft-helpers';
export * from './fitness/previous-performance';
export * from './fitness/meal-estimator';
export * from './fitness/meal-finance-matcher';
export * from './fitness/finance-bridge-helpers';
export * from './fitness/supplement-match-helpers';
export * from './fitness/supplement-meal-bridge';

// Quick capture universal parser
export * from './quick-capture/parser-types';
export * from './quick-capture/parser';
export * from './quick-capture/universal-parser';

// Life OS & Weekly/Yearly analytics
export type { IsoDateStr } from './analytics/life-os-types';
export * from './analytics/life-os-types';
export * from './analytics/life-os-aggregator';
export * from './analytics/life-os-finance';
export * from './analytics/life-os-fitness';
export * from './analytics/life-os-habits';
export * from './analytics/life-os-intelligence';
export * from './analytics/weekly-review-analytics';

// Cross-domain intelligence
export * from './intelligence/insight-types';
export * from './intelligence/cross-domain-insights';

// Unified alerts
export * from './alerts/alert-computation';
export * from './alerts/alert-finance-collectors';
export * from './alerts/alert-proactive-collectors';
export * from './life-automation';
