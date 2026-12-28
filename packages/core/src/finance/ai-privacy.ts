/**
 * Sensitive financial identifier redaction & AI privacy gating.
 * Ensures account numbers, raw bank SMS bodies, UPI IDs, card numbers, and
 * credentials never leave the device in AI prompts or responses.
 */

const BLOCKED_AI_FIELD_KEYS = new Set([
  'rawtext',
  'rawsms',
  'smsbody',
  'accountnumber',
  'cardnumber',
  'upiid',
  'vpa',
  'ifsc',
  'pinhash',
  'pinsalt',
  'contactinfo',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'password',
]);

const SENSITIVE_TEXT_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  // Raw SMS/Notification prefixes carrying full bank message text
  {
    pattern: /Imported from SMS\/Notification:\s*[\s\S]*$/gi,
    replacement: '[REDACTED_BANK_SMS]',
  },
  // UPI Virtual Payment Addresses (e.g., user@okaxis, 9876543210@ybl, merchant@icici)
  {
    pattern: /\b[a-zA-Z0-9._-]{2,}@(?:ok(?:axis|hdfcbank|icici|sbi)|ybl|ibl|axl|paytm|upi|apl|sbi|icici|hdfcbank|barodampay|kotak|fbl|indus|rbl|yesbank|pingpay|waaxis|wahdfcbank|waicici|wasbi|airtel|jio|slice|cred)\b/gi,
    replacement: '[REDACTED_UPI]',
  },
  // Indian IFSC codes (4 letters + 0 + 6 alphanumeric)
  {
    pattern: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,
    replacement: '[REDACTED_IFSC]',
  },
  // Masked or full bank account / card references (e.g., A/c XX1234, Acct **4321, Card ending 9876)
  {
    pattern: /\b(?:a\/c|acct|account|card)\s*(?:no\.?|number|ending|#)?\s*[:\-]?\s*[xX*\d]{4,18}\b/gi,
    replacement: '[REDACTED_ACCOUNT]',
  },
  // UTR / IMPS / NEFT / UPI transaction reference numbers
  {
    pattern: /\b(?:utr|rrn|ref(?:\s*no\.?|\s*id)?|imps|neft|rtgs|upi\s*ref)[:\s\/#-]*[a-zA-Z0-9]{8,24}\b/gi,
    replacement: '[REDACTED_REF]',
  },
  // Standalone 10-19 digit sequences (bank accounts, card numbers, phone/UTR numbers)
  {
    pattern: /\b(?:\d[\s-]?){10,19}\b/g,
    replacement: '[REDACTED_NUMBER]',
  },
  // OTPs, PINs, Bearer tokens
  {
    pattern: /\b(?:otp|pin|passcode|mpin|cvv)\s*(?:is|:|-)?\s*\d{3,8}\b/gi,
    replacement: '[REDACTED_SECRET]',
  },
  {
    pattern: /\bBearer\s+[A-Za-z0-9\-._~+\/]+=*\b/gi,
    replacement: '[REDACTED_TOKEN]',
  },
];

export function redactSensitiveFinanceText(text: string): string {
  if (!text) return text;
  let cleaned = text;
  for (const { pattern, replacement } of SENSITIVE_TEXT_PATTERNS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  return cleaned;
}

export function sanitizeFinanceContextForAi<T>(input: T, depth = 0): T {
  if (depth > 8 || input === null || input === undefined) return input;

  if (typeof input === 'string') {
    return redactSensitiveFinanceText(input) as unknown as T;
  }

  if (Array.isArray(input)) {
    return input.map((item) => sanitizeFinanceContextForAi(item, depth + 1)) as unknown as T;
  }

  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      if (BLOCKED_AI_FIELD_KEYS.has(key.toLowerCase())) {
        continue;
      }
      out[key] = sanitizeFinanceContextForAi(value, depth + 1);
    }
    return out as T;
  }

  return input;
}

export interface AiFinanceAccessCheckInput {
  showFinance: boolean;
  isFinanceLocked: boolean;
  aiFinanceOptIn: boolean;
}

export interface AiFinanceAccessCheckResult {
  allowed: boolean;
  reason?: 'finance_hidden' | 'finance_locked' | 'ai_opt_in_required';
  message?: string;
}

export function checkAiFinanceAccess(input: AiFinanceAccessCheckInput): AiFinanceAccessCheckResult {
  if (!input.showFinance) {
    return {
      allowed: false,
      reason: 'finance_hidden',
      message: 'Finance is currently hidden. Enable the Finance module in Settings to use financial AI.',
    };
  }
  if (input.isFinanceLocked) {
    return {
      allowed: false,
      reason: 'finance_locked',
      message: 'Finance Vault is locked. Unlock Finance to allow AI financial analysis.',
    };
  }
  if (!input.aiFinanceOptIn) {
    return {
      allowed: false,
      reason: 'ai_opt_in_required',
      message:
        'Personalized financial AI is turned off. Enable "Personalized Financial AI" in Finance Privacy Settings to let AI analyze your transactions.',
    };
  }
  return { allowed: true };
}
