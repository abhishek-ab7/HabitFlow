// Core AI Feature Types and Interfaces

export type AIFeature =
  | 'coach'
  | 'prioritize'
  | 'recommend-habits'
  | 'plan-week'
  | 'burnout-check'
  | 'generate-milestones'
  | 'suggest-stacks'
  | 'parse-task'
  | 'streak-recovery'
  | 'progress-summary'
  | 'motivate'
  | 'enhance-habit'
  | 'analyze-correlations'
  | 'optimize-deadline'
  | 'analyze-goal'
  | 'generate-subtasks'
  | 'parse-expense';

export interface AIRequest<T = unknown> {
  feature: AIFeature;
  data: T;
  userId?: string;
  cacheKey?: string;
  cacheTTL?: number;
}

export interface AIResponse<T = unknown> {
  data: T;
  cached: boolean;
  generatedAt: string;
  feature: AIFeature;
}

export interface AIError {
  feature: AIFeature;
  error: string;
  code: 'RATE_LIMIT' | 'NETWORK' | 'PARSE' | 'VALIDATION' | 'UNKNOWN';
  retryable: boolean;
  retryAfter?: number;
}

export interface CoachFitnessTelemetry {
  avgSleepHours14d?: number | null;
  avgEnergy14d?: number | null;
  workouts14dCount?: number;
  avgSteps14d?: number | null;
  rollingWeightKg?: number | null;
  rollingWeightDeltaKg?: number | null;
  avgProtein14dG?: number | null;
  proteinTargetG?: number | null;
  calorieTarget?: number | null;
  junkSpend14dInr?: number;
  junkEmptyKcal14d?: number;
  fatLossDragKg14d?: number;
}

export interface CoachCrossDomainContext {
  alerts?: Array<{
    title: string;
    description: string;
    metricBadge?: string;
  }>;
  gymCostPerWorkoutInr?: number | null;
  primaryProteinCostPer25gInr?: number | null;
  triggerMultiplier?: number | null;
  topTriggerLabel?: string | null;
  socialFoodSpend30dInr?: number;
  savings70PctMonthlyInr?: number;
}

export interface CoachBriefingInput {
  userData: {
    userName?: string;
    level?: number;
    xp?: number;
    userId?: string;
  };
  context: {
    todayIso?: string;
    unfinishedTasks?: number | string[];
    todaysHabits?: string | string[];
    mode?: 'briefing' | 'suggestion';
    category?: string;
    burnoutRisk?: number;
    topPriorityTask?: string;
    upcomingDeadlines?: Array<{ title: string; daysLeft: number }>;
    fitnessTelemetry?: CoachFitnessTelemetry;
    crossDomainInsights?: CoachCrossDomainContext;
  };
  forceRefresh?: boolean;
}

export interface CoachBriefingOutput {
  greeting: string;
  focus: string;
  quote: string;
  energyForecast?: 'low' | 'medium' | 'high';
  streaksAtRisk?: string[];
  quickWins?: string[];
  goalsDeadline?: string;
  weekMomentum?: 'up' | 'down' | 'stable';
}

export interface TaskPriorityInput {
  task: {
    id: string;
    title: string;
    description?: string;
    due_date?: string;
    priority?: string;
    tags?: string[];
  };
  userContext: {
    completionPatterns?: unknown;
    activeGoals?: Array<{ title: string; deadline: string }>;
    currentTime?: string;
    weekdayStats?: unknown;
  };
}

export interface TaskPriorityOutput {
  taskId: string;
  suggestedPriority: 'low' | 'medium' | 'high';
  reasoning: string;
  estimatedDuration?: string;
  bestTimeSlot?: string;
  dependencies?: string[];
  urgencyScore: number;
}

export interface HabitRecommendationInput {
  goals: Array<{
    id: string;
    title: string;
    description?: string;
    areaOfLife: string;
  }>;
  currentHabits: Array<{
    id: string;
    name: string;
    category: string;
  }>;
  categoryPerformance?: Record<string, number>;
  userLevel?: number;
}

export interface HabitRecommendationOutput {
  recommendations: Array<{
    habitName: string;
    category: string;
    reasoning: string;
    targetDaysPerWeek: number;
    stackWith?: string;
    difficulty: 'easy' | 'medium' | 'hard';
    expectedImpact: 'low' | 'medium' | 'high';
    relatedGoals?: string[];
  }>;
}

export interface BurnoutCheckInput {
  completionRates: {
    last7Days: number;
    last30Days: number;
    previous7Days: number;
  };
  streakData: Array<{
    habitName: string;
    currentStreak: number;
    consecutiveSkips: number;
  }>;
  taskVelocity: {
    current: number;
    baseline: number;
  };
  xpGainRate?: {
    current: number;
    baseline: number;
  };
}

export interface BurnoutCheckOutput {
  burnoutRisk: 'low' | 'medium' | 'high';
  score: number;
  indicators: string[];
  recommendations: string[];
  recoveryPlan?: string;
}

export interface SubtaskGenerationInput {
  title: string;
  description?: string;
}

export interface SubtaskGenerationOutput {
  subtasks: string[];
}

export interface WeeklyPlanInput {
  tasks: Array<{
    id: string;
    title: string;
    priority: string;
    due_date?: string;
    estimatedDuration?: number;
  }>;
  habits: Array<{
    id: string;
    name: string;
    targetDaysPerWeek: number;
  }>;
  goals: Array<{
    id: string;
    title: string;
    deadline: string;
  }>;
  weekdayStats?: Record<string, number>;
}

export interface WeeklyPlanOutput {
  weekPlan: Record<
    string,
    {
      focus: string;
      tasks: string[];
      habits: string[];
      goalProgress?: string;
      estimatedWorkload: string;
      energyLevel: 'low' | 'medium' | 'high';
    }
  >;
  insights: string[];
}
