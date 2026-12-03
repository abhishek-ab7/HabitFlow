import type { CaptureAction, CaptureSource } from '@habitflow/ai-contracts';

export interface CaptureQuickChip {
  id: string;
  label: string;
  prompt: string;
}

export const CAPTURE_QUICK_CHIPS: readonly CaptureQuickChip[] = [
  {
    id: 'zomato-upi',
    label: 'Paid 250 Zomato UPI',
    prompt: 'Paid 250 Zomato UPI',
  },
  {
    id: 'water-500',
    label: 'Drank 500ml water',
    prompt: 'Drank 500ml water',
  },
  {
    id: 'pr-review',
    label: 'Finish PR review tomorrow',
    prompt: 'Finish PR review tomorrow',
  },
  {
    id: 'protein-shake',
    label: 'Had 30g protein shake',
    prompt: 'Had 30g protein shake',
  },
  {
    id: 'gym-workout',
    label: '45 min strength workout',
    prompt: 'Did 45 min strength workout',
  },
] as const;

export function formatInrAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(safe).toLocaleString('en-IN');
  return safe < 0 ? `-₹${abs}` : `₹${abs}`;
}

export function getCaptureSourceLabel(source: CaptureSource | null): string {
  if (source === 'gemini') return 'AI Graph';
  return 'Offline Local Parser';
}

export function getActionDomainLabel(kind: CaptureAction['kind']): string {
  switch (kind) {
    case 'expense':
      return 'Expense';
    case 'meal':
      return 'Meal';
    case 'workout':
      return 'Workout';
    case 'bio':
      return 'Bio & Hydration';
    case 'supplement':
      return 'Supplement';
    case 'task':
      return 'Task';
    default:
      return 'Entry';
  }
}

export function getActionTitle(action: CaptureAction): string {
  switch (action.kind) {
    case 'expense':
      return action.title || 'Untitled Expense';
    case 'meal':
      return action.name || 'Logged Meal';
    case 'workout':
      return action.title || 'Workout Session';
    case 'supplement':
      return action.supplementName || 'Supplement';
    case 'task':
      return action.title || 'New Task';
    case 'bio':
      return 'Daily Bio Update';
    default:
      return 'Capture Entry';
  }
}

export function getActionSubtitle(action: CaptureAction): string {
  switch (action.kind) {
    case 'expense': {
      const parts = [formatInrAmount(action.amount)];
      if (action.accountName) parts.push(action.accountName);
      if (action.categoryName) parts.push(action.categoryName);
      if (action.isJunkFood) parts.push('Junk food');
      return parts.join(' · ');
    }
    case 'meal': {
      const parts = [`${Math.round(Number(action.calories ?? 0))} kcal`];
      if (Number(action.proteinG ?? 0) > 0) parts.push(`${Math.round(Number(action.proteinG))}g protein`);
      if (action.mealType) parts.push(action.mealType);
      return parts.join(' · ');
    }
    case 'workout': {
      const parts = [`${Math.round(Number(action.durationMinutes ?? 0))} min`];
      if (Number(action.estimatedCaloriesBurned ?? 0) > 0) {
        parts.push(`~${Math.round(Number(action.estimatedCaloriesBurned))} kcal`);
      }
      if (action.workoutType) parts.push(action.workoutType);
      return parts.join(' · ');
    }
    case 'bio': {
      const parts: string[] = [];
      if (action.waterDeltaMl) parts.push(`+${action.waterDeltaMl}ml water`);
      if (action.stepsDelta) parts.push(`+${action.stepsDelta.toLocaleString('en-IN')} steps`);
      if (action.stepsExact !== undefined) {
        parts.push(`${action.stepsExact.toLocaleString('en-IN')} steps`);
      }
      if (action.sleepHours !== undefined) parts.push(`${action.sleepHours}h sleep`);
      if (action.weightKg !== undefined) parts.push(`${action.weightKg}kg`);
      if (action.energyLevel !== undefined) parts.push(`Energy ${action.energyLevel}/5`);
      return parts.length > 0 ? parts.join(' · ') : `Date ${action.date ?? ''}`.trim();
    }
    case 'supplement': {
      const servings = Number(action.servings ?? 1);
      return `${servings} serving${servings === 1 ? '' : 's'}`;
    }
    case 'task': {
      const parts = [`${(action.priority ?? 'medium').toUpperCase()} priority`];
      if (action.dueDate) parts.push(`Due ${action.dueDate}`);
      if (action.isUrgent) parts.push('Urgent');
      return parts.join(' · ');
    }
    default:
      return '';
  }
}

export interface CaptureDraftSummary {
  totalCount: number;
  enabledCount: number;
  totalExpenseInr: number;
  domainCounts: Record<CaptureAction['kind'], number>;
  summaryLine: string;
}

export function summarizeCaptureDrafts(actions: readonly CaptureAction[]): CaptureDraftSummary {
  const safeActions: readonly CaptureAction[] = Array.isArray(actions) ? actions : [];
  const domainCounts: Record<CaptureAction['kind'], number> = {
    expense: 0,
    meal: 0,
    workout: 0,
    bio: 0,
    supplement: 0,
    task: 0,
  };

  let enabledCount = 0;
  let totalExpenseInr = 0;

  for (const action of safeActions) {
    if (!action || !action.enabled) continue;
    enabledCount += 1;
    if (Object.prototype.hasOwnProperty.call(domainCounts, action.kind)) {
      domainCounts[action.kind] += 1;
    }
    if (action.kind === 'expense' && action.txType === 'expense') {
      totalExpenseInr += Number.isFinite(action.amount) ? action.amount : 0;
    }
  }

  const parts: string[] = [];
  if (domainCounts.expense > 0) {
    parts.push(`${domainCounts.expense} expense${domainCounts.expense === 1 ? '' : 's'}`);
  }
  if (domainCounts.meal > 0) {
    parts.push(`${domainCounts.meal} meal${domainCounts.meal === 1 ? '' : 's'}`);
  }
  if (domainCounts.workout > 0) {
    parts.push(`${domainCounts.workout} workout${domainCounts.workout === 1 ? '' : 's'}`);
  }
  if (domainCounts.bio > 0) parts.push('bio update');
  if (domainCounts.supplement > 0) {
    parts.push(`${domainCounts.supplement} supplement${domainCounts.supplement === 1 ? '' : 's'}`);
  }
  if (domainCounts.task > 0) {
    parts.push(`${domainCounts.task} task${domainCounts.task === 1 ? '' : 's'}`);
  }

  const summaryLine =
    enabledCount === 0
      ? 'No items selected to commit'
      : `Ready to commit: ${parts.join(', ')}`;

  return {
    totalCount: safeActions.length,
    enabledCount,
    totalExpenseInr,
    domainCounts,
    summaryLine,
  };
}

export function appendTranscriptToText(existing: string, transcript: string): string {
  const cleanTranscript = transcript.trim();
  if (!cleanTranscript) return existing;
  const cleanExisting = existing.trim();
  if (!cleanExisting) return cleanTranscript;
  return `${cleanExisting} ${cleanTranscript}`;
}

export function formatRecordingDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor((Number.isFinite(durationMs) ? durationMs : 0) / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}
