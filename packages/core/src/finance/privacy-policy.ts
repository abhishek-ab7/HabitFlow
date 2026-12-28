export const FINANCE_LOCK_TIMEOUT_OPTIONS = [0, 30, 60, 120, 300, 900] as const;
export type FinanceLockTimeoutSeconds = (typeof FINANCE_LOCK_TIMEOUT_OPTIONS)[number];

export const DEFAULT_FINANCE_LOCK_TIMEOUT_SECONDS: FinanceLockTimeoutSeconds = 60;

export interface FinancePrivacyPolicy {
  lockEnabled: boolean;
  lockTimeoutSeconds: FinanceLockTimeoutSeconds;
  biometricsEnabled: boolean;
  pinHash: string | null;
  pinSalt: string | null;
  /** Balanced privacy defaults: summaries hidden while locked, quick expense allowed. */
  showHomeSummary: boolean;
  showBudgetProgress: boolean;
  showWidgetTotals: boolean;
  showNotificationAmounts: boolean;
  allowQuickExpenseWhileLocked: boolean;
  /** Explicit opt-in required before sending detailed financial records to external AI. */
  aiFinanceOptIn: boolean;
}

export const DEFAULT_FINANCE_PRIVACY_POLICY: FinancePrivacyPolicy = {
  lockEnabled: false,
  lockTimeoutSeconds: DEFAULT_FINANCE_LOCK_TIMEOUT_SECONDS,
  biometricsEnabled: false,
  pinHash: null,
  pinSalt: null,
  showHomeSummary: false,
  showBudgetProgress: false,
  showWidgetTotals: false,
  showNotificationAmounts: false,
  allowQuickExpenseWhileLocked: true,
  aiFinanceOptIn: false,
};

export type FinanceSurface =
  | 'home_summary'
  | 'budget_progress'
  | 'widget_totals'
  | 'notification_amounts'
  | 'quick_expense'
  | 'finance_details'
  | 'transactions'
  | 'account_balances'
  | 'financial_edits'
  | 'ai_analysis'
  | 'background_capture'
  | 'bill_reminders';

export interface FinanceSurfaceAccessInput {
  showFinance: boolean;
  isUnlocked: boolean;
  isForeground: boolean;
  policy: FinancePrivacyPolicy;
  surface: FinanceSurface;
  backgroundCaptureAuthorized?: boolean;
}

export interface FinanceSurfaceAccessResult {
  allowed: boolean;
  redacted: boolean;
  reason?:
    | 'finance_hidden'
    | 'finance_locked'
    | 'app_backgrounded'
    | 'ai_opt_in_required'
    | 'background_not_authorized';
}

export function isValidFinanceLockTimeout(value: number): value is FinanceLockTimeoutSeconds {
  return (FINANCE_LOCK_TIMEOUT_OPTIONS as readonly number[]).includes(value);
}

export function normalizeFinancePrivacyPolicy(
  raw?: Partial<FinancePrivacyPolicy> | null
): FinancePrivacyPolicy {
  const timeout = Number(raw?.lockTimeoutSeconds);
  const lockTimeoutSeconds: FinanceLockTimeoutSeconds = isValidFinanceLockTimeout(timeout)
    ? timeout
    : DEFAULT_FINANCE_LOCK_TIMEOUT_SECONDS;

  return {
    lockEnabled: raw?.lockEnabled === true,
    lockTimeoutSeconds,
    biometricsEnabled: raw?.biometricsEnabled === true,
    pinHash: typeof raw?.pinHash === 'string' && raw.pinHash.length > 0 ? raw.pinHash : null,
    pinSalt: typeof raw?.pinSalt === 'string' && raw.pinSalt.length > 0 ? raw.pinSalt : null,
    showHomeSummary: raw?.showHomeSummary === true,
    showBudgetProgress: raw?.showBudgetProgress === true,
    showWidgetTotals: raw?.showWidgetTotals === true,
    showNotificationAmounts: raw?.showNotificationAmounts === true,
    allowQuickExpenseWhileLocked: raw?.allowQuickExpenseWhileLocked !== false,
    aiFinanceOptIn: raw?.aiFinanceOptIn === true,
  };
}

export function shouldAutoLockFinance(
  leftAtMs: number | null,
  nowMs: number,
  timeoutSeconds: number
): boolean {
  if (leftAtMs === null) return false;
  const normalizedTimeout = Math.max(0, Number.isFinite(timeoutSeconds) ? timeoutSeconds : 0);
  if (normalizedTimeout === 0) return true;
  return nowMs - leftAtMs >= normalizedTimeout * 1000;
}

export function hasFinanceAuthMethod(policy: FinancePrivacyPolicy): boolean {
  return Boolean(policy.biometricsEnabled || (policy.pinHash && policy.pinSalt));
}

export function evaluateFinanceSurfaceAccess(
  input: FinanceSurfaceAccessInput
): FinanceSurfaceAccessResult {
  const { showFinance, isUnlocked, isForeground, policy, surface } = input;
  const effectivelyUnlocked = !policy.lockEnabled || (isForeground && isUnlocked);

  // Background capture & bill reminders keep running when Finance is hidden if authorized
  if (surface === 'background_capture') {
    if (input.backgroundCaptureAuthorized === false) {
      return { allowed: false, redacted: true, reason: 'background_not_authorized' };
    }
    return { allowed: true, redacted: !showFinance || !effectivelyUnlocked };
  }

  if (surface === 'bill_reminders') {
    const showAmounts = showFinance && (effectivelyUnlocked || policy.showNotificationAmounts);
    return { allowed: true, redacted: !showAmounts };
  }

  if (!showFinance) {
    return { allowed: false, redacted: true, reason: 'finance_hidden' };
  }

  if (!isForeground && policy.lockEnabled && surface !== 'notification_amounts' && surface !== 'widget_totals') {
    return { allowed: false, redacted: true, reason: 'app_backgrounded' };
  }

  // Always protected while locked: detailed views, transactions, account balances, edits, and AI
  if (
    surface === 'finance_details' ||
    surface === 'transactions' ||
    surface === 'account_balances' ||
    surface === 'financial_edits'
  ) {
    if (!effectivelyUnlocked) {
      return { allowed: false, redacted: true, reason: 'finance_locked' };
    }
    return { allowed: true, redacted: false };
  }

  if (surface === 'ai_analysis') {
    if (!effectivelyUnlocked) {
      return { allowed: false, redacted: true, reason: 'finance_locked' };
    }
    if (!policy.aiFinanceOptIn) {
      return { allowed: false, redacted: true, reason: 'ai_opt_in_required' };
    }
    return { allowed: true, redacted: false };
  }

  // Customizable surfaces while locked
  if (surface === 'home_summary') {
    const allowed = effectivelyUnlocked || policy.showHomeSummary;
    return { allowed, redacted: !allowed, reason: allowed ? undefined : 'finance_locked' };
  }

  if (surface === 'budget_progress') {
    const allowed = effectivelyUnlocked || policy.showBudgetProgress;
    return { allowed, redacted: !allowed, reason: allowed ? undefined : 'finance_locked' };
  }

  if (surface === 'widget_totals') {
    const allowed = !policy.lockEnabled || policy.showWidgetTotals;
    return { allowed, redacted: !allowed, reason: allowed ? undefined : 'finance_locked' };
  }

  if (surface === 'notification_amounts') {
    const allowed = !policy.lockEnabled || policy.showNotificationAmounts;
    return { allowed, redacted: !allowed, reason: allowed ? undefined : 'finance_locked' };
  }

  if (surface === 'quick_expense') {
    const allowed = effectivelyUnlocked || policy.allowQuickExpenseWhileLocked;
    return { allowed, redacted: !effectivelyUnlocked, reason: allowed ? undefined : 'finance_locked' };
  }

  return { allowed: false, redacted: true, reason: 'finance_locked' };
}

// ============================================================================
// Pure-JS Salted SHA-256 PIN Hashing (works offline across Web, Node & Hermes)
// ============================================================================

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Hex(message: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < message.length; i += 1) {
    const code = message.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length + 8) % 64 !== 0) bytes.push(0);

  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  bytes.push(
    (highBits >>> 24) & 0xff,
    (highBits >>> 16) & 0xff,
    (highBits >>> 8) & 0xff,
    highBits & 0xff,
    (lowBits >>> 24) & 0xff,
    (lowBits >>> 16) & 0xff,
    (lowBits >>> 8) & 0xff,
    lowBits & 0xff
  );

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Array<number>(64);
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const idx = offset + i * 4;
      w[i] =
        ((bytes[idx] << 24) |
          (bytes[idx + 1] << 16) |
          (bytes[idx + 2] << 8) |
          bytes[idx + 3]) >>>
        0;
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

const PIN_STRETCH_ITERATIONS = 512;

export function isValidFinancePin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hashFinancePin(pin: string, salt: string): string {
  const cleanPin = pin.trim();
  let digest = sha256Hex(`habitflow-pin-v1:${salt}:${cleanPin}`);
  for (let i = 0; i < PIN_STRETCH_ITERATIONS; i += 1) {
    digest = sha256Hex(`${digest}:${salt}:${i}`);
  }
  return digest;
}

export function createFinancePinCredentials(pin: string): { pinHash: string; pinSalt: string } {
  if (!isValidFinancePin(pin)) {
    throw new Error('Finance PIN must be 4 to 6 digits.');
  }
  const pinSalt = generateSalt();
  return {
    pinSalt,
    pinHash: hashFinancePin(pin, pinSalt),
  };
}

export function verifyFinancePin(
  pin: string,
  pinHash: string | null | undefined,
  pinSalt: string | null | undefined
): boolean {
  if (!pinHash || !pinSalt || !isValidFinancePin(pin)) return false;
  const candidate = hashFinancePin(pin, pinSalt);
  if (candidate.length !== pinHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.charCodeAt(i) ^ pinHash.charCodeAt(i);
  }
  return diff === 0;
}
