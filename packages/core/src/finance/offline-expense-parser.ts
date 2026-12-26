import { getIstIsoDate } from '../date';
import { generateUuid } from '../uuid';
import type {
  FinanceAccount,
  FinanceCategorizationRule,
  FinanceCategory,
  FinanceTransaction,
  MonthlyCommitment,
} from '../types';
import { addDays, normalizeIsoDate } from './credit-card-cycles';
import {
  extractMerchantOrTitle,
  extractReferenceId,
  matchCategorizationRule,
} from './sms-extractors';

const OFFLINE_REF_ID_PATTERN =
  /(?:upi\s*ref|ref|utr|txn|rrn)\.?(?:\s*(?:no|id|#)\.?)*\s*[.:#-]?\s*([a-z0-9]{6,22})/i;

export function extractOfflineReferenceId(text: string): string | undefined {
  const match = text.match(OFFLINE_REF_ID_PATTERN);
  if (match?.[1]) return match[1];
  return extractReferenceId(text);
}

export interface OfflineExpenseParserContext {
  todayIso?: string;
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  rules?: FinanceCategorizationRule[];
  existingTransactions?: FinanceTransaction[];
  commitments?: MonthlyCommitment[];
}

export interface DuplicateMatchWarning {
  existingTxId: string;
  existingTitle: string;
  amount: number;
  date: string;
  reason: string;
}

export type OfflinePaymentMethodType = 'upi' | 'bank' | 'cash' | 'credit_card' | 'wallet';

export interface OfflineParsedExpense {
  id: string;
  rawText: string;
  title: string;
  merchantName: string;
  amount: number;
  type: 'expense' | 'income' | 'investment';
  categoryId: string;
  categorySlug: string;
  subcategory?: string;
  accountId: string;
  paymentMethodType: OfflinePaymentMethodType;
  date: string;
  referenceId?: string;
  suggestedCommitmentKeyword: string | null;
  tags: string[];
  matchedRuleId?: string;
  learnedFromHistory?: boolean;
  confidence: number;
  duplicateWarning?: DuplicateMatchWarning;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const EXPENSE_LEXICON_RULES: Array<{ pattern: RegExp; slug: string; subcategory?: string }> = [
  {
    pattern:
      /\b(momos?|samosa|pakora|chaat|pani\s*puri|golgappa|jalebi|fries|chips|kurkure|lays|ice\s*cream|baskin|pastry|brownie|waffle|donut|burger|pizza|dominos|kfc|mcdonald|cold\s*drink|coke|pepsi|maggi|vada\s*pav|junk\s*food)\b/i,
    slug: 'junk-food',
    subcategory: 'Fast Food & Street',
  },
  {
    pattern:
      /\b(zomato|swiggy|chai|tea|coffee|cafe|starbucks|biryani|lunch|dinner|breakfast|nashta|khana|dabba|tiffin|canteen|dhaba|restaurant|roti|thali|dining|food)\b/i,
    slug: 'food-dining',
    subcategory: 'Online Delivery',
  },
  {
    pattern:
      /\b(zepto|blinkit|instamart|bigbasket|dmart|kirana|sabzi|sabji|milk|doodh|paneer|eggs|anda|fruits|phal|ration|atta|chawal|grocery|groceries|supermarket|vegetables|dairy|mother\s*dairy)\b/i,
    slug: 'groceries-household',
    subcategory: 'Supermarket',
  },
  {
    pattern:
      /\b(uber|ola|rapido|metro|auto|rickshaw|cab|taxi|petrol|diesel|tel|fuel|hpcl|bpcl|iocl|indianoil|fastag|irctc|train|bus|flight|indigo|makemytrip|parking|toll)\b/i,
    slug: 'transport-fuel',
  },
  {
    pattern:
      /\b(apollo|pharmeasy|1mg|netmeds|dawai|dawa|medicine|tablet|doctor|clinic|hospital|pharmacy|medical|health|whey|protein|creatine|omega|vitamin|multivitamin|supplement)\b/i,
    slug: 'medical-supplements',
  },
  {
    pattern:
      /\b(bijli|electricity|bescom|tata\s*power|mahavitaran|wifi|broadband|jio|airtel|vi|bsnl|recharge|paani|water|gas|cylinder|lpg|indane|hp\s*gas|bbps|power|bill)\b/i,
    slug: 'utilities-bills',
  },
  {
    pattern:
      /\b(mom|mother|mummy|amma|maa|dad|father|papa|parents|ghar|family|gift|rakhi|ferns)\b/i,
    slug: 'family-commitments',
  },
  {
    pattern:
      /\b(netflix|spotify|hotstar|prime|youtube|sony|bookmyshow|pvr|inox|movie|cinema|gym|cult|subscription)\b/i,
    slug: 'entertainment-subscriptions',
  },
  {
    pattern:
      /\b(emi|loan|kist|cred|credit\s*card\s*bill|repay|udhar|udhaar|bajaj|installment)\b/i,
    slug: 'emis-debt-repayment',
  },
  {
    pattern:
      /\b(amazon|flipkart|myntra|ajio|nykaa|meesho|shopping|zara|h&m|decathlon|croma|reliance\s*digital)\b/i,
    slug: 'shopping-personal-care',
  },
];

const PAYMENT_METHOD_RULES: Array<{ pattern: RegExp; method: OfflinePaymentMethodType }> = [
  { pattern: /\bdebit\s*card\b/i, method: 'bank' },
  {
    pattern:
      /\b(credit\s*card|cc|slice|hdfc\s*card|axis\s*card|icici\s*card|sbi\s*card|amex|card\s*(?:xx|\*\*|ending|no\.?|#)?\s*[x*\d]*\d{2,4})\b/i,
    method: 'credit_card',
  },
  { pattern: /\b(cash|nakad)\b/i, method: 'cash' },
  { pattern: /\b(wallet|paytm\s*wallet|amazon\s*pay(?:\s*balance)?)\b/i, method: 'wallet' },
  { pattern: /\b(neft|imps|rtgs|netbanking|net\s*banking|a\/c|acct|bank)\b/i, method: 'bank' },
  { pattern: /\b(upi|gpay|google\s*pay|phonepe|paytm|bhim|vpa)\b/i, method: 'upi' },
];

const INVESTMENT_CUE =
  /\b(sip|mutual\s*fund|mf|nifty|index\s*fund|stocks?|zerodha|groww|kuvera|coin|ppf|nps|fd|rd|invested|invest|nivesh|gold\s*etf|sovereign\s*gold)\b/i;

const INCOME_CUE =
  /\b(received|credited|deposited|salary|cashback|refund|bonus|dividend|mila|mile|aaya|aaye|waapas)\b/i;

const EXPENSE_VERB_CUE =
  /\b(debited|spent|paid|sent|withdrawn|deducted|bought|ordered|kharch|kharcha|diya|diye|bheja|bheje|khaya|piya|liya|liye|bhara|karaya)\b/i;

const GENERIC_MERCHANT_STOPWORDS = new Set([
  'upi',
  'pay',
  'pvt',
  'ltd',
  'india',
  'payments',
  'payment',
  'technologies',
  'tech',
  'services',
  'private',
  'limited',
  'quick',
  'expense',
  'income',
  'entry',
  'sms',
]);

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

function isRejectedNonTransaction(text: string): boolean {
  const lower = text.toLowerCase();
  const isOtpNotice = /\b(otp|one\s*time\s*password|verification\s*code|do\s*not\s*share)\b/.test(
    lower
  );
  if (isOtpNotice && !/\b(debited|credited|spent|paid|sent|received)\b/.test(lower)) {
    return true;
  }
  if (
    /\b(failed|declined|unsuccessful|rejected|cancelled|canceled|reversed|pending|expired)\b/.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

function stripNonAmountTokens(text: string, allowDebitMinusPrefix = false): string {
  let cleaned = text
    .replace(
      /(?:avl\.?\s*bal(?:ance)?|available\s*bal(?:ance)?|closing\s*bal(?:ance)?|total\s*bal(?:ance)?|bal(?:ance)?\s*(?:is|:)?|limit\s*(?:left|avl)?|credit\s*limit)\s*(?:rs\.?|inr|\u20B9)?\s*[\d,]+(?:\.\d{1,2})?/gi,
      ' '
    )
    .replace(
      /(?:upi\s*ref|ref|utr|txn|rrn)\.?(?:\s*(?:no|id|#)\.?)*\s*[.:#-]?\s*[a-z0-9]{6,22}/gi,
      ' '
    )
    .replace(/(?:a\/c|acct?|card|xx+)\s*(?:no\.?)?\s*[x*\d]{2,}/gi, ' ')
    .replace(/(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g, ' ')
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\b/gi, ' ')
    .replace(
      /\b\d{1,2}(?:st|nd|rd|th)?[\s-]*(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:(?:[\s,-]+(?:19|20)\d{2})|(?:[,-]\s*\d{2}))?\b/gi,
      ' '
    )
    .replace(
      /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:(?:[\s,-]+(?:19|20)\d{2})|(?:[,-]\s*\d{2}))?\b/gi,
      ' '
    )
    .replace(/\b\d+\s*(?:days?|din)\s*(?:ago|pehle|pahle)\b/gi, ' ')
    .replace(/\b(?:nifty|sensex|bse|nse|sector|phase|block|plot|flat|room|floor)\s*\d+\b/gi, ' ');

  if (!allowDebitMinusPrefix) {
    cleaned = cleaned.replace(
      /(?:^|[\s,(])-(?:(?:\u20B9|rs\.?|inr)\s*)?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?\s*k?\b/gi,
      ' '
    );
  }

  return cleaned;
}

function parseMatchedNumber(rawNum: string, hasKSuffix: boolean): number {
  const numeric = parseFloat(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  const scaled = hasKSuffix ? numeric * 1000 : numeric;
  if (scaled > 10_000_000) return 0;
  return roundCurrency(scaled);
}

export function extractOfflineAmount(
  text: string,
  options?: { allowDebitMinusPrefix?: boolean }
): number {
  const allowDebitMinusPrefix = Boolean(options?.allowDebitMinusPrefix);
  if (!allowDebitMinusPrefix) {
    // Reject explicitly negative numbers unless preceded by nothing suggesting a positive amount
    // Note: stripNonAmountTokens removes negative tokens like -100, -250, -₹100, -Rs 100
  }
  const cleaned = stripNonAmountTokens(text, allowDebitMinusPrefix);

  const currencyPrefixRegex =
    /(?:\u20B9|rs\.?|inr)\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(k)?\b/gi;
  for (const match of cleaned.matchAll(currencyPrefixRegex)) {
    const amt = parseMatchedNumber(match[1], Boolean(match[2]));
    if (amt > 0) return amt;
  }

  const currencySuffixRegex =
    /\b(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(k\b|rs\.?|inr|rupees|bucks|\/-)/gi;
  for (const match of cleaned.matchAll(currencySuffixRegex)) {
    const amt = parseMatchedNumber(match[1], match[2].toLowerCase() === 'k');
    if (amt > 0) return amt;
  }

  const verbAmountRegex =
    /(?:debited|credited|spent|paid|sent|received|kharch|kharcha|diya|diye|bheja|bheje|mila|mile|aaya|aaye|invested)\s*(?:by|of|for|with)?\s*(?:\u20B9|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(k)?\b/i;
  const verbMatch = cleaned.match(verbAmountRegex);
  if (verbMatch) {
    const amt = parseMatchedNumber(verbMatch[1], Boolean(verbMatch[2]));
    if (amt > 0) return amt;
  }

  const standaloneMatches = Array.from(
    cleaned.matchAll(/\b(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/g)
  );
  for (let i = standaloneMatches.length - 1; i >= 0; i--) {
    const amt = parseMatchedNumber(standaloneMatches[i][1], false);
    if (amt > 0) return amt;
  }

  return 0;
}

function normalizeYear(rawYear: string): string {
  return rawYear.length === 2 ? `20${rawYear}` : rawYear;
}

export function extractOfflineDate(text: string, todayIso: string): string {
  const isoMatch = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const dmyNumeric = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
  if (dmyNumeric) {
    const dayNum = parseInt(dmyNumeric[1], 10);
    const monthNum = parseInt(dmyNumeric[2], 10);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${normalizeYear(dmyNumeric[3])}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    }
  }

  const dmyText = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:(?:[\s,-]+((?:19|20)\d{2}))|(?:[,-]\s*(\d{2})))?\b/i
  );
  if (dmyText) {
    const dayNum = parseInt(dmyText[1], 10);
    const month = MONTH_MAP[dmyText[2].toLowerCase()];
    if (month && dayNum >= 1 && dayNum <= 31) {
      const rawYear = dmyText[3] || dmyText[4];
      const year = rawYear ? normalizeYear(rawYear) : todayIso.slice(0, 4);
      return `${year}-${month}-${String(dayNum).padStart(2, '0')}`;
    }
  }

  const mdyText = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:(?:[\s,-]+((?:19|20)\d{2}))|(?:[,-]\s*(\d{2})))?\b/i
  );
  if (mdyText) {
    const month = MONTH_MAP[mdyText[1].toLowerCase()];
    const dayNum = parseInt(mdyText[2], 10);
    if (month && dayNum >= 1 && dayNum <= 31) {
      const rawYear = mdyText[3] || mdyText[4];
      const year = rawYear ? normalizeYear(rawYear) : todayIso.slice(0, 4);
      return `${year}-${month}-${String(dayNum).padStart(2, '0')}`;
    }
  }

  const lower = text.toLowerCase();
  if (/\b(day\s+before\s+yesterday|parso)\b/.test(lower)) {
    return addDays(todayIso, -2);
  }
  if (/\b(yesterday|kal)\b/.test(lower)) {
    return addDays(todayIso, -1);
  }
  if (/\b(today|aaj)\b/.test(lower)) {
    return todayIso;
  }

  const daysAgoMatch = lower.match(/\b(\d+)\s*(?:days?|din)\s*(?:ago|pehle|pahle)\b/);
  if (daysAgoMatch) {
    const offset = parseInt(daysAgoMatch[1], 10);
    if (Number.isFinite(offset) && offset >= 0 && offset <= 365) {
      return addDays(todayIso, -offset);
    }
  }

  return todayIso;
}

function inferOfflineTxType(text: string): 'expense' | 'income' | 'investment' {
  const lower = text.toLowerCase();
  const hasIncomeCue = INCOME_CUE.test(lower);
  const hasExpenseVerb = EXPENSE_VERB_CUE.test(lower);
  const hasInvestmentCue = INVESTMENT_CUE.test(lower);

  if (hasIncomeCue && !hasExpenseVerb) {
    return 'income';
  }
  if (hasInvestmentCue && !/\b(dividend|refund|cashback|redeemed|credited)\b/.test(lower)) {
    return 'investment';
  }
  return 'expense';
}

function detectOfflinePaymentMethod(text: string): {
  method: OfflinePaymentMethodType;
  explicitlySpecified: boolean;
} {
  const matched = PAYMENT_METHOD_RULES.find((r) => r.pattern.test(text));
  if (matched) return { method: matched.method, explicitlySpecified: true };
  return { method: 'upi', explicitlySpecified: false };
}

function cleanTitleCasing(raw: string): string {
  return raw
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (w.length > 3 && w === w.toUpperCase()) {
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ')
    .slice(0, 80);
}

function extractNaturalMerchantOrTitle(
  text: string,
  type: 'expense' | 'income' | 'investment'
): { title: string; hasExplicitMerchant: boolean } {
  const isBankSms = /\b(a\/c|acct|account|debited|credited|trf\s+to|paid\s+to|sent\s+to|vpa)\b/i.test(
    text
  );
  if (isBankSms) {
    const smsExtracted = extractMerchantOrTitle(text, type);
    if (smsExtracted && !/^(sms expense|bank \/ upi credit)$/i.test(smsExtracted)) {
      return { title: smsExtracted.slice(0, 80), hasExplicitMerchant: true };
    }
  }

  let cleaned = stripNonAmountTokens(text);
  cleaned = cleaned
    .replace(
      /(?:\u20B9|rs\.?|inr)\s*\d+(?:[.,]\d+)?\s*k?\b|\b\d+(?:[.,]\d+)?\s*(?:k\b|rs\.?|inr|rupees|bucks|\/-)/gi,
      ' '
    )
    .replace(/\b\d+(?:\.\d{1,2})?\b/g, ' ')
    .replace(
      /\b(spent|paid|bought|ordered|received|credited|debited|got|sent|deposited|withdrawn|deducted|invested|kharch|kharcha|diya|diye|bheja|bheje|khaya|piya|liya|liye|bhara|karaya|mila|mile|aaya|aaye|waapas|for|on|at|to|via|using|by|with|from|in|ko|ka|ki|ke|se|pe|par|mein|me|aaj|kal|parso|today|yesterday|day\s+before\s+yesterday|upi|gpay|google\s*pay|phonepe|paytm|bhim|vpa|cash|nakad|credit\s*card|debit\s*card|cc|card|bank|neft|imps|rtgs|netbanking|wallet|rs|inr|rupees|bucks)\b/gi,
      ' '
    )
    .replace(/[.,;:|!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length >= 2) {
    return { title: cleanTitleCasing(cleaned), hasExplicitMerchant: true };
  }

  if (type === 'income') return { title: 'Income Entry', hasExplicitMerchant: false };
  if (type === 'investment') return { title: 'SIP / Investment', hasExplicitMerchant: false };
  return { title: 'Quick Expense', hasExplicitMerchant: false };
}

function normalizeMerchantKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !GENERIC_MERCHANT_STOPWORDS.has(tok))
    .join(' ')
    .trim();
}

function tokenizeMerchant(normalized: string): string[] {
  return normalized.split(/\s+/).filter((t) => t.length >= 3);
}

interface HistoricalMemoryMatch {
  categoryId?: string;
  accountId?: string;
  cleanMerchantName?: string;
}

function matchLearnedMerchantMemory(params: {
  rawText: string;
  candidateTitle: string;
  type: 'expense' | 'income' | 'investment';
  existingTransactions: FinanceTransaction[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
}): HistoricalMemoryMatch | null {
  const { rawText, candidateTitle, type, existingTransactions, categories, accounts } = params;
  const queryNorm = normalizeMerchantKey(candidateTitle) || normalizeMerchantKey(rawText);
  if (!queryNorm || queryNorm.length < 3) return null;

  const queryTokens = tokenizeMerchant(queryNorm);
  const validCategoryIds = new Set(
    categories.filter((c) => !c.deletedAt && !c.archived).map((c) => c.id)
  );
  const validAccountIds = new Set(
    accounts.filter((a) => !a.deletedAt && !a.archived).map((a) => a.id)
  );

  const catVotes = new Map<string, number>();
  const accVotes = new Map<string, number>();
  let bestLabel: string | undefined;
  let bestLabelScore = 0;

  for (const tx of existingTransactions) {
    if (tx.deletedAt) continue;
    const txLabel = (tx.merchantName || tx.rawMerchant || tx.title || '').trim();
    const txNorm = normalizeMerchantKey(txLabel);
    if (!txNorm || txNorm.length < 3) continue;

    let score = 0;
    if (txNorm === queryNorm) {
      score = 5;
    } else if (txNorm.includes(queryNorm) || queryNorm.includes(txNorm)) {
      score = 3;
    } else if (queryTokens.length > 0) {
      const txTokens = tokenizeMerchant(txNorm);
      const overlap = queryTokens.filter((qt) => txTokens.includes(qt)).length;
      if (overlap > 0) score = overlap;
    }

    if (score <= 0) continue;
    if (tx.type === type) score += 1;

    if (tx.categoryId && validCategoryIds.has(tx.categoryId)) {
      catVotes.set(tx.categoryId, (catVotes.get(tx.categoryId) ?? 0) + score);
    }
    if (tx.accountId && validAccountIds.has(tx.accountId)) {
      accVotes.set(tx.accountId, (accVotes.get(tx.accountId) ?? 0) + score);
    }
    if (score > bestLabelScore && txLabel) {
      bestLabelScore = score;
      bestLabel = txLabel;
    }
  }

  if (catVotes.size === 0 && accVotes.size === 0) return null;

  let topCategoryId: string | undefined;
  let topCatVotes = 0;
  for (const [id, votes] of catVotes.entries()) {
    if (votes > topCatVotes) {
      topCatVotes = votes;
      topCategoryId = id;
    }
  }

  let topAccountId: string | undefined;
  let topAccVotes = 0;
  for (const [id, votes] of accVotes.entries()) {
    if (votes > topAccVotes) {
      topAccVotes = votes;
      topAccountId = id;
    }
  }

  return {
    categoryId: topCategoryId,
    accountId: topAccountId,
    cleanMerchantName: bestLabel,
  };
}

function detectLexiconCategory(
  text: string,
  type: 'expense' | 'income' | 'investment'
): { slug: string; subcategory?: string; matchedLexicon: boolean } {
  if (type === 'income' || type === 'investment') {
    return { slug: 'investments-savings', matchedLexicon: true };
  }
  const matched = EXPENSE_LEXICON_RULES.find((r) => r.pattern.test(text));
  if (matched) {
    return { slug: matched.slug, subcategory: matched.subcategory, matchedLexicon: true };
  }
  return { slug: 'shopping-personal-care', matchedLexicon: false };
}

function inferCommitmentKeyword(text: string, commitments: MonthlyCommitment[]): string | null {
  const lower = text.toLowerCase();
  for (const c of commitments) {
    if (c.deletedAt || !c.isActive) continue;
    const recipient = c.recipientName?.trim().toLowerCase();
    const title = c.title?.trim().toLowerCase();
    if (recipient && recipient.length >= 3 && lower.includes(recipient)) return recipient;
    if (title && title.length >= 3 && lower.includes(title)) return title;
  }
  if (/\b(mother|mom|mummy|amma|maa)\b/.test(lower)) return 'mother';
  if (/\b(father|dad|papa)\b/.test(lower)) return 'father';
  if (/\b(parents|family|ghar)\b/.test(lower)) return 'family';
  return null;
}

function findNamedAccount(
  rawText: string,
  accounts: FinanceAccount[],
  paymentMethodType: OfflinePaymentMethodType,
  explicitMethodInText: boolean
): FinanceAccount | undefined {
  const lower = rawText.toLowerCase();
  const activeAccounts = accounts.filter((a) => !a.deletedAt && !a.archived);

  // Check if user explicitly mentioned an account name (e.g. "Slice", "Axis", "HDFC")
  const namedMatch = activeAccounts.find((acc) => {
    const tokens = acc.name
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !['bank', 'card', 'account', 'upi'].includes(t));
    if (tokens.length === 0) return false;
    return tokens.some((tok) => new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower));
  });

  if (namedMatch && (!explicitMethodInText || namedMatch.type === paymentMethodType)) {
    return namedMatch;
  }

  return undefined;
}

export function findDuplicateTransactionWarning(params: {
  existingTransactions: FinanceTransaction[];
  amount: number;
  date: string;
  title: string;
  referenceId?: string;
}): DuplicateMatchWarning | undefined {
  const { existingTransactions, amount, date, title, referenceId } = params;
  const active = existingTransactions.filter((tx) => !tx.deletedAt);
  if (active.length === 0) return undefined;

  if (referenceId) {
    const refMatch = active.find((tx) => {
      const tags = Array.isArray(tx.tags) ? tx.tags : [];
      return Boolean(
        tx.notes?.includes(referenceId) || tags.includes(`ref:${referenceId}`)
      );
    });
    if (refMatch) {
      return {
        existingTxId: refMatch.id,
        existingTitle: refMatch.title || 'Existing transaction',
        amount: refMatch.amount,
        date: refMatch.date,
        reason: `Matching UTR/Ref (${referenceId}) already logged on ${refMatch.date}.`,
      };
    }
  }

  const itemMs = Date.parse(normalizeIsoDate(date));
  const queryNorm = normalizeMerchantKey(title);
  const queryTokens = tokenizeMerchant(queryNorm);

  const candidates = active.filter((tx) => {
    const txMs = Date.parse(normalizeIsoDate(tx.date));
    const within24h =
      Number.isFinite(itemMs) && Number.isFinite(txMs)
        ? Math.abs(itemMs - txMs) <= 86_400_000
        : normalizeIsoDate(tx.date) === normalizeIsoDate(date);
    const tol = Math.max(1, Math.max(tx.amount, amount) * 0.02);
    return within24h && Math.abs(tx.amount - amount) <= tol;
  });

  if (candidates.length === 0) return undefined;

  let best = candidates[0];
  let bestSim = -1;
  for (const c of candidates) {
    const cNorm = normalizeMerchantKey(c.merchantName || c.title || '');
    const cTokens = tokenizeMerchant(cNorm);
    const sim =
      cNorm && queryNorm && cNorm === queryNorm
        ? 10
        : queryTokens.filter((t) => cTokens.includes(t)).length;
    if (sim > bestSim) {
      bestSim = sim;
      best = c;
    }
  }

  return {
    existingTxId: best.id,
    existingTitle: best.title || 'Existing transaction',
    amount: best.amount,
    date: best.date,
    reason: `Similar ₹${best.amount.toLocaleString('en-IN')} transaction ("${best.title || 'Expense'}") already logged on ${best.date}.`,
  };
}

export function parseOfflineExpenseText(
  rawText: string,
  ctx: OfflineExpenseParserContext
): OfflineParsedExpense | null {
  const text = rawText.trim();
  if (!text || isRejectedNonTransaction(text)) return null;

  const amount = extractOfflineAmount(text);
  if (amount <= 0) return null;

  const todayIso = normalizeIsoDate(ctx.todayIso || getIstIsoDate()) || getIstIsoDate();
  const date = extractOfflineDate(text, todayIso);
  const type = inferOfflineTxType(text);
  const referenceId = extractOfflineReferenceId(text);
  const { title: extractedTitle, hasExplicitMerchant } = extractNaturalMerchantOrTitle(text, type);
  const { method: detectedMethod, explicitlySpecified: explicitMethodInText } =
    detectOfflinePaymentMethod(text);

  const rules = ctx.rules ?? [];
  const existingTransactions = ctx.existingTransactions ?? [];
  const categories = ctx.categories ?? [];
  const accounts = ctx.accounts ?? [];
  const commitments = ctx.commitments ?? [];

  const matchedRule = matchCategorizationRule(text, extractedTitle, rules);
  const memoryMatch = matchedRule
    ? null
    : matchLearnedMerchantMemory({
        rawText: text,
        candidateTitle: extractedTitle,
        type,
        existingTransactions,
        categories,
        accounts,
      });

  const title =
    matchedRule?.cleanMerchantName?.trim() ||
    extractedTitle;

  const lexicon = detectLexiconCategory(text, type);
  const activeCategories = categories.filter((c) => !c.deletedAt && !c.archived);

  let resolvedCategory: FinanceCategory | undefined;
  if (matchedRule) {
    resolvedCategory = activeCategories.find((c) => c.id === matchedRule.categoryId);
  }
  if (!resolvedCategory && memoryMatch?.categoryId) {
    resolvedCategory = activeCategories.find((c) => c.id === memoryMatch.categoryId);
  }
  if (!resolvedCategory) {
    resolvedCategory =
      activeCategories.find((c) => c.slug === lexicon.slug) ??
      activeCategories.find((c) => c.type === type || c.type === 'both') ??
      activeCategories[0];
  }

  const activeAccounts = accounts.filter((a) => !a.deletedAt && !a.archived);
  const namedAccount = findNamedAccount(text, activeAccounts, detectedMethod, explicitMethodInText);
  const learnedAccount =
    !explicitMethodInText && memoryMatch?.accountId
      ? activeAccounts.find((a) => a.id === memoryMatch.accountId)
      : undefined;

  const resolvedAccount =
    namedAccount ??
    learnedAccount ??
    activeAccounts.find((a) => a.type === detectedMethod) ??
    activeAccounts.find((a) => a.isDefault) ??
    activeAccounts[0];

  const finalPaymentMethod: OfflinePaymentMethodType =
    resolvedAccount &&
    !explicitMethodInText &&
    (resolvedAccount.type === 'upi' ||
      resolvedAccount.type === 'bank' ||
      resolvedAccount.type === 'cash' ||
      resolvedAccount.type === 'credit_card' ||
      resolvedAccount.type === 'wallet')
      ? resolvedAccount.type
      : detectedMethod;

  const learnedFromHistory = Boolean(!matchedRule && memoryMatch && (memoryMatch.categoryId || memoryMatch.accountId));

  let confidence = 70;
  if (hasExplicitMerchant) confidence += 10;
  if (lexicon.matchedLexicon) confidence += 6;
  if (learnedFromHistory) confidence += 10;
  if (referenceId) confidence += 10;
  if (matchedRule) confidence += 16;
  confidence = Math.min(100, Math.max(0, Math.round(confidence)));

  const duplicateWarning = findDuplicateTransactionWarning({
    existingTransactions,
    amount,
    date,
    title,
    referenceId,
  });

  const tags = Array.from(
    new Set([...(matchedRule?.defaultTags ?? [])].filter((t) => typeof t === 'string' && t.trim()))
  );

  return {
    id: generateUuid(),
    rawText: text,
    title,
    merchantName: title,
    amount,
    type,
    categoryId: resolvedCategory?.id ?? '',
    categorySlug: resolvedCategory?.slug ?? lexicon.slug,
    subcategory: matchedRule?.subcategory || lexicon.subcategory,
    accountId: resolvedAccount?.id ?? '',
    paymentMethodType: finalPaymentMethod,
    date,
    referenceId,
    suggestedCommitmentKeyword: inferCommitmentKeyword(text, commitments),
    tags,
    matchedRuleId: matchedRule?.id,
    learnedFromHistory: learnedFromHistory || undefined,
    confidence,
    duplicateWarning,
  };
}

function splitMultiExpenseSegments(rawText: string): string[] {
  const primaryChunks = rawText
    .split(/[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const segments: string[] = [];
  for (const chunk of primaryChunks) {
    const subParts = chunk
      .split(/\s*(?:,|\band\b|\baur\b)\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);

    if (subParts.length >= 2) {
      const validAmountParts = subParts.filter((part) => extractOfflineAmount(part) > 0);
      if (validAmountParts.length >= 2) {
        segments.push(...subParts);
        continue;
      }
    }
    segments.push(chunk);
  }
  return segments;
}

export function parseOfflineMultiExpenseText(
  rawText: string,
  ctx: OfflineExpenseParserContext
): OfflineParsedExpense[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const segments = splitMultiExpenseSegments(trimmed);
  const results: OfflineParsedExpense[] = [];

  for (const seg of segments) {
    const parsed = parseOfflineExpenseText(seg, ctx);
    if (parsed) {
      results.push(parsed);
    }
  }

  return results;
}
