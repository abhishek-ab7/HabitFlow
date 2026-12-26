// Feature-Specific AI Request & Response Contracts

export interface MilestoneGenerationInput {
  goal: {
    id: string;
    title: string;
    description?: string;
    deadline: string;
    areaOfLife: string;
  };
  userContext?: {
    userLevel?: number;
    currentMilestones?: number;
    timelinePreference?: 'aggressive' | 'balanced' | 'relaxed';
  };
}

export interface GeneratedMilestone {
  title: string;
  description: string;
  suggestedDeadline: string;
  difficulty: 'easy' | 'medium' | 'hard';
  reasoning: string;
  orderIndex: number;
  estimatedTimeWeeks: number;
}

export interface MilestoneGenerationOutput {
  goalId: string;
  milestones: GeneratedMilestone[];
  totalEstimatedWeeks: number;
  confidenceScore: number;
  alternativeApproaches?: string[];
}

export interface HabitStackingInput {
  existingHabits: Array<{
    id: string;
    name: string;
    category: string;
    currentStreak: number;
    completionRate: number;
  }>;
  userContext?: {
    availableTimeSlots?: string[];
    strugglingCategories?: string[];
    topPerformingHabits?: string[];
  };
  forceRefresh?: boolean;
}

export interface HabitStack {
  name: string;
  description: string;
  triggerHabitId: string;
  stackedHabitIds: string[];
  suggestedOrder: string[];
  reasoning: string;
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedTimeMinutes: number;
  expectedSuccessRate: number;
}

export interface HabitStackingOutput {
  stacks: HabitStack[];
  topRecommendation: string;
  tips: string[];
}

export interface QuotePersonalizationInput {
  userContext: {
    userName: string;
    currentMood?: 'struggling' | 'motivated' | 'neutral' | 'accomplished';
    recentActivity?: {
      completedHabitsToday: number;
      missedStreak?: boolean;
      upcomingDeadline?: string;
      recentWin?: string;
    };
    goals?: Array<{ title: string; progress: number }>;
  };
  context?: 'morning' | 'evening' | 'struggling' | 'celebrating' | 'general';
  forceRefresh?: boolean;
}

export interface PersonalizedQuote {
  quote: string;
  author?: string;
  relevanceScore: number;
  context: string;
  reasoning: string;
  actionableInsight?: string;
}

export interface QuotePersonalizationOutput {
  primaryQuote: PersonalizedQuote;
  alternativeQuotes?: PersonalizedQuote[];
}

export interface HabitDescriptionInput {
  habit: {
    name: string;
    category: string;
  };
  userGoals?: Array<{ title: string; areaOfLife: string }>;
  generateTips?: boolean;
}

export interface HabitDescriptionOutput {
  description: string;
  benefits: string[];
  tips: string[];
  difficultyAssessment: 'beginner' | 'intermediate' | 'advanced';
  estimatedTimeMinutes: number;
  scientificBacking?: string;
  commonPitfalls?: string[];
}

export interface ExpenseParseInput {
  rawText: string;
  categories?: Array<{ id: string; name: string; slug: string; subcategories?: string[] }>;
  commitments?: Array<{ id: string; title: string; recipientName: string }>;
  debts?: Array<{
    id: string;
    personName: string;
    direction: 'borrowed' | 'lent';
    remainingAmount: number;
  }>;
  accounts?: Array<{ id: string; name: string; type: string }>;
}

export interface ExpenseParseOutput {
  title: string;
  amount: number;
  type: 'expense' | 'income' | 'transfer';
  categorySlug: string;
  categoryName: string;
  subcategory?: string;
  paymentMethodType?: 'upi' | 'bank' | 'cash' | 'credit_card' | 'wallet';
  matchedCommitmentRecipient?: string | null;
  matchedCommitmentId?: string | null;
  commitmentContributionType?: 'direct_payment' | 'offset_expense' | null;
  matchedDebtPerson?: string | null;
  matchedDebtId?: string | null;
  notes?: string;
  tags: string[];
  confidence: number;
}

export interface ParsedExpenseApiResult {
  title: string;
  amount: number;
  type: 'expense' | 'income' | 'investment';
  categorySlug: string;
  subcategory: string;
  paymentMethodType: 'upi' | 'bank' | 'cash' | 'credit_card' | 'wallet';
  date: string;
  suggestedCommitmentKeyword: string | null;
  tags: string[];
  confidence: number;
}

export interface ParseExpenseApiResponse {
  data: ParsedExpenseApiResult;
  source: 'gemini' | 'deterministic';
}

export interface SmartGoalDimensionScore {
  score: number;
  feedback: string;
}

export interface SmartGoalAnalysisInput {
  goal: {
    id: string;
    title: string;
    description?: string;
    deadline?: string;
    areaOfLife?: string;
    milestones?: Array<{ title: string; completed?: boolean }>;
  };
  forceRefresh?: boolean;
}

export interface SmartGoalAnalysisOutput {
  specific: SmartGoalDimensionScore;
  measurable: SmartGoalDimensionScore;
  achievable: SmartGoalDimensionScore;
  relevant: SmartGoalDimensionScore;
  timebound: SmartGoalDimensionScore;
  overallScore: number;
  recommendations: string[];
}

export interface TranscribeAudioInput {
  audioBase64: string;
  mimeType: string;
}

export interface TranscribeAudioOutput {
  transcript: string;
}

export interface FinanceQaHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface FinanceQaInput {
  question: string;
  context?: Record<string, unknown>;
  history?: FinanceQaHistoryMessage[];
}

export interface FinanceQaOutput {
  answer: string;
  source: 'gemini' | 'local';
  model: string;
  steps?: number;
  toolCallsUsed?: string[];
  fallbackReason?: string;
}

export interface ReceiptImagePayload {
  data: string;
  mimeType: string;
  fileName?: string;
}

export interface ScannedReceiptDuplicateWarning {
  existingTxId: string;
  existingTitle: string;
  amount: number;
  date: string;
  reason: string;
}

export interface ScannedReceiptDraft {
  id: string;
  title: string;
  merchantName: string;
  amount: number;
  type: 'expense' | 'income' | 'investment';
  date: string;
  categorySlug: string;
  paymentMethodType: 'upi' | 'bank' | 'cash' | 'credit_card' | 'wallet';
  referenceId?: string;
  notes?: string;
  confidence: number;
  fileName?: string;
  sourceImageIndex?: number;
  extractionSource?: 'gemini' | 'offline_ocr';
  isMultiTransactionImage?: boolean;
  duplicateWarning?: ScannedReceiptDuplicateWarning;
}

export interface ScanReceiptInput {
  images: ReceiptImagePayload[];
  categories?: Array<{ id: string; name: string; slug: string }>;
  recentTransactions?: Array<{ id: string; title: string; amount: number; date: string }>;
}

export interface ScanReceiptOutput {
  items: ScannedReceiptDraft[];
}
