import { getIstIsoDate } from '../date';
import { generateUuid } from '../uuid';
import { normalizeIsoDate } from './credit-card-cycles';
import {
  extractOfflineAmount,
  extractOfflineDate,
  extractOfflineReferenceId,
  findDuplicateTransactionWarning,
  parseOfflineExpenseText,
  type DuplicateMatchWarning,
  type OfflineExpenseParserContext,
  type OfflinePaymentMethodType,
} from './offline-expense-parser';

export interface OcrBoundingBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface OcrLine {
  text: string;
  boundingBox?: OcrBoundingBox;
}

export interface OcrTextBlock {
  text: string;
  boundingBox?: OcrBoundingBox;
  lines?: OcrLine[];
}

export interface OcrRecognitionResult {
  fullText: string;
  blocks?: OcrTextBlock[];
  lines?: OcrLine[];
  fileName?: string;
  sourceImageIndex?: number;
}

export interface OcrParsedReceiptDraft {
  id: string;
  title: string;
  merchantName: string;
  amount: number;
  type: 'expense' | 'income' | 'investment';
  date: string;
  categoryId: string;
  categorySlug: string;
  accountId: string;
  paymentMethodType: OfflinePaymentMethodType;
  referenceId?: string;
  notes?: string;
  confidence: number;
  fileName?: string;
  sourceImageIndex?: number;
  extractionSource: 'offline_ocr';
  isMultiTransactionImage: boolean;
  duplicateWarning?: DuplicateMatchWarning;
}

const MAX_OCR_ITEMS = 30;

const FAILURE_OR_PENDING_REGEX =
  /\b(failed|cancelled|canceled|declined|unsuccessful|rejected|reversed|pending|processing|expired|payment\s+failed)\b/i;

const STANDALONE_FAILURE_STATUS_REGEX =
  /^(?:payment\s+|transaction\s+|txn\s+)?(?:failed|cancelled|canceled|declined|unsuccessful|rejected|reversed|pending|processing|expired)[!.]*$/i;

const BALANCE_LINE_REGEX =
  /^(?:avl\.?\s*bal(?:ance)?|available\s*bal(?:ance)?|closing\s*bal(?:ance)?|opening\s*bal(?:ance)?|total\s*bal(?:ance)?|bal(?:ance)?|credit\s*limit)\b/i;

const CHROME_HEADER_REGEX =
  /^(?:transaction\s*history|all\s*transactions|recent\s*transactions|payment\s*history|passbook|statements?|filters?|search(?:\s+transactions)?|see\s*all|view\s*all|total\s*(?:spent|received)|money\s*sent|money\s*received|month|summary)$/i;

const PAPER_RECEIPT_BREAKDOWN_REGEX =
  /\b(grand\s*total|total\s*payable|net\s*payable|net\s*amount|amount\s*paid|total\s*paid|bill\s*total|invoice\s*total|amount\s*payable|subtotal|sub\s*total|cgst|sgst|igst|gst\s*@)\b/i;

const SINGLE_CONFIRMATION_REGEX =
  /\b(payment\s+successful|paid\s+successfully|transaction\s+successful|money\s+sent\s+successfully|transfer\s+successful|google\s+transaction\s+id|phonepe\s+transaction\s+id|paytm\s+order\s+id)\b/i;

const CREDIT_ROW_MARKER_REGEX =
  /(?:\+\s*(?:\u20B9|rs\.?|inr)\s*\d|\b(?:credited|received\s+from|refund|cashback|salary|dividend|reimbursement)\b)/i;

const DEBIT_ROW_MARKER_REGEX =
  /(?:-\s*(?:\u20B9|rs\.?|inr)\s*\d|\b(?:paid\s+to|debited|sent\s+to|withdrawn)\b)/i;

function collectOcrLines(ocrResult: OcrRecognitionResult): OcrLine[] {
  if (Array.isArray(ocrResult.lines) && ocrResult.lines.length > 0) {
    return ocrResult.lines.filter((l) => l.text && l.text.trim().length > 0);
  }
  if (Array.isArray(ocrResult.blocks) && ocrResult.blocks.length > 0) {
    const fromBlocks: OcrLine[] = [];
    for (const block of ocrResult.blocks) {
      if (Array.isArray(block.lines) && block.lines.length > 0) {
        for (const l of block.lines) {
          if (l.text && l.text.trim().length > 0) fromBlocks.push(l);
        }
      } else if (block.text && block.text.trim().length > 0) {
        for (const sub of block.text.split('\n')) {
          if (sub.trim()) {
            fromBlocks.push({ text: sub.trim(), boundingBox: block.boundingBox });
          }
        }
      }
    }
    if (fromBlocks.length > 0) return fromBlocks;
  }
  return (ocrResult.fullText || '')
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text) => ({ text }));
}

function reconstructVisualRows(ocrResult: OcrRecognitionResult): string[] {
  const lines = collectOcrLines(ocrResult);
  if (lines.length === 0) return [];

  const withBox = lines.filter(
    (l): l is OcrLine & { boundingBox: OcrBoundingBox } =>
      Boolean(l.boundingBox && Number.isFinite(l.boundingBox.top) && Number.isFinite(l.boundingBox.height))
  );
  const withoutBox = lines.filter((l) => !l.boundingBox);

  if (withBox.length === 0) {
    return lines.map((l) => l.text.replace(/\s+/g, ' ').trim()).filter(Boolean);
  }

  const heights = withBox
    .map((l) => Math.max(8, l.boundingBox.height))
    .sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] ?? 20;
  const yTol = Math.max(12, medianHeight * 0.75);

  const sortedByY = [...withBox].sort((a, b) => {
    const aCenter = a.boundingBox.top + a.boundingBox.height / 2;
    const bCenter = b.boundingBox.top + b.boundingBox.height / 2;
    return aCenter - bCenter;
  });

  const clusters: Array<{ anchorY: number; items: Array<OcrLine & { boundingBox: OcrBoundingBox }> }> = [];
  for (const line of sortedByY) {
    const centerY = line.boundingBox.top + line.boundingBox.height / 2;
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(centerY - last.anchorY) <= yTol) {
      last.items.push(line);
      last.anchorY =
        last.items.reduce((s, item) => s + item.boundingBox.top + item.boundingBox.height / 2, 0) /
        last.items.length;
    } else {
      clusters.push({ anchorY: centerY, items: [line] });
    }
  }

  const rows = clusters.map((cluster) =>
    cluster.items
      .sort((a, b) => a.boundingBox.left - b.boundingBox.left)
      .map((item) => item.text.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  );

  for (const extra of withoutBox) {
    const trimmed = extra.text.replace(/\s+/g, ' ').trim();
    if (trimmed) rows.push(trimmed);
  }

  return rows.filter(Boolean);
}

function isStandaloneDateHeader(row: string, todayIso: string): string | null {
  const trimmed = row.trim();
  if (trimmed.length > 35) return null;
  if (extractOfflineAmount(trimmed) > 0 && !/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(trimmed)) {
    return null;
  }

  if (/^(?:today|aaj)(?:,\s*.*)?$/i.test(trimmed)) return todayIso;
  if (/^(?:yesterday|kal)(?:,\s*.*)?$/i.test(trimmed)) {
    return extractOfflineDate('yesterday', todayIso);
  }

  const hasDateShape =
    /\b20\d{2}-\d{2}-\d{2}\b/.test(trimmed) ||
    /\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/.test(trimmed) ||
    /\b\d{1,2}(?:st|nd|rd|th)?[\s-]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?:(?:[\s,-]+(?:19|20)\d{2})|(?:[,-]\s*\d{2}))?\b/i.test(
      trimmed
    ) ||
    /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?(?:(?:[\s,-]+(?:19|20)\d{2})|(?:[,-]\s*\d{2}))?\b/i.test(
      trimmed
    );
  if (!hasDateShape) return null;

  return extractOfflineDate(trimmed, todayIso);
}

function stripTrailingBalance(text: string): string {
  return text
    .replace(
      /(?:avl\.?\s*bal(?:ance)?|available\s*bal(?:ance)?|closing\s*bal(?:ance)?|total\s*bal(?:ance)?|bal(?:ance)?\s*(?:is|:)?)\s*(?:rs\.?|inr|\u20B9)?\s*[\d,]+(?:\.\d{1,2})?/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function isNoiseOrChromeLine(row: string): boolean {
  const trimmed = row.trim();
  if (!trimmed) return true;
  if (BALANCE_LINE_REGEX.test(trimmed)) return true;
  if (CHROME_HEADER_REGEX.test(trimmed)) return true;
  if (/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+20\d{2}$/i.test(trimmed)) {
    return true;
  }
  if (/^\d{1,2}:\d{2}\s*(?:am|pm)?$/i.test(trimmed)) return true;
  return false;
}

function extractSingleReceiptTotal(rows: string[], fullText: string): number {
  const totalLabelPatterns = [
    /\b(?:grand\s*total|total\s*payable|net\s*payable|net\s*amount|amount\s*payable|amount\s*paid|total\s*paid|bill\s*total|invoice\s*total)\b/i,
    /\btotal\s*amount\b/i,
    /\btotal\b(?!.*\b(?:sub\s*total|subtotal|savings|items?|qty)\b)/i,
  ];

  for (const pattern of totalLabelPatterns) {
    for (let i = rows.length - 1; i >= 0; i--) {
      const cleaned = stripTrailingBalance(rows[i]);
      if (pattern.test(cleaned)) {
        const amt = extractOfflineAmount(cleaned);
        if (amt > 0) return amt;
        let checkedNonEmpty = 0;
        for (let j = i + 1; j < rows.length && checkedNonEmpty < 2; j++) {
          const nextLine = stripTrailingBalance(rows[j]);
          if (!nextLine) continue;
          checkedNonEmpty++;
          if (/\b(?:sub\s*total|subtotal|cgst|sgst|igst|gst|discount)\b/i.test(nextLine)) {
            break;
          }
          const nextAmt = extractOfflineAmount(nextLine);
          if (nextAmt > 0) return nextAmt;
        }
      }
    }
  }

  // Fallback for UPI confirmation screens where currency amount stands alone on a prominent line
  for (const row of rows) {
    const cleaned = stripTrailingBalance(row);
    if (/(?:\u20B9|rs\.?|inr)\s*\d/i.test(cleaned)) {
      const amt = extractOfflineAmount(cleaned);
      if (amt > 0) return amt;
    }
  }

  return extractOfflineAmount(fullText);
}

function extractSingleReceiptMerchant(rows: string[], fullText: string): string {
  const paidToMatch = fullText.match(
    /(?:paid\s+to|transferred\s+to|sent\s+to|received\s+from|merchant\s*[:/-])\s*\n?\s*([a-z0-9 &._'-]{2,50}?)(?=\s*(?:\n|on|via|upi|ref|utr|id|\u20B9|rs\.?|inr|$))/i
  );
  if (paidToMatch?.[1]) {
    const candidate = paidToMatch[1].replace(/\s+/g, ' ').trim();
    if (candidate.length >= 2 && !FAILURE_OR_PENDING_REGEX.test(candidate)) {
      return candidate.slice(0, 60);
    }
  }

  for (const row of rows.slice(0, 5)) {
    const cleaned = row.trim();
    if (
      isNoiseOrChromeLine(cleaned) ||
      SINGLE_CONFIRMATION_REGEX.test(cleaned) ||
      PAPER_RECEIPT_BREAKDOWN_REGEX.test(cleaned) ||
      /^(?:paid\s+to|to|from|receipt|tax\s*invoice|invoice|bill)$/i.test(cleaned)
    ) {
      continue;
    }
    const strippedAmt = cleaned.replace(/(?:\u20B9|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?/gi, '').trim();
    if (strippedAmt.length >= 3 && !/^\d+$/.test(strippedAmt) && !isStandaloneDateHeader(strippedAmt, '2026-01-01')) {
      return strippedAmt.slice(0, 60);
    }
  }

  return '';
}

function buildDraftFromParsed(params: {
  parsedTitle: string;
  merchantName: string;
  amount: number;
  type: 'expense' | 'income' | 'investment';
  date: string;
  categoryId: string;
  categorySlug: string;
  accountId: string;
  paymentMethodType: OfflinePaymentMethodType;
  referenceId?: string;
  confidence0to100: number;
  duplicateWarning?: DuplicateMatchWarning;
  fileName?: string;
  sourceImageIndex?: number;
  isMultiTransactionImage: boolean;
  notes?: string;
}): OcrParsedReceiptDraft {
  const normalizedConf = Math.min(1, Math.max(0.1, Math.round(params.confidence0to100) / 100));
  return {
    id: generateUuid(),
    title: params.parsedTitle,
    merchantName: params.merchantName,
    amount: Math.round(params.amount * 100) / 100,
    type: params.type,
    date: params.date,
    categoryId: params.categoryId,
    categorySlug: params.categorySlug,
    accountId: params.accountId,
    paymentMethodType: params.paymentMethodType,
    referenceId: params.referenceId,
    notes: params.notes,
    confidence: normalizedConf,
    fileName: params.fileName,
    sourceImageIndex: params.sourceImageIndex,
    extractionSource: 'offline_ocr',
    isMultiTransactionImage: params.isMultiTransactionImage,
    duplicateWarning: params.duplicateWarning,
  };
}

function parseAsSingleReceipt(params: {
  rows: string[];
  fullText: string;
  ocrResult: OcrRecognitionResult;
  ctx: OfflineExpenseParserContext;
  todayIso: string;
}): OcrParsedReceiptDraft[] {
  const { rows, fullText, ocrResult, ctx, todayIso } = params;
  if (FAILURE_OR_PENDING_REGEX.test(fullText)) {
    return [];
  }

  const amount = extractSingleReceiptTotal(rows, fullText);
  if (amount <= 0) return [];

  const merchant = extractSingleReceiptMerchant(rows, fullText);
  const date = extractOfflineDate(fullText, todayIso);
  const referenceId = extractOfflineReferenceId(fullText);

  const typeHint =
    CREDIT_ROW_MARKER_REGEX.test(fullText) && !DEBIT_ROW_MARKER_REGEX.test(fullText)
      ? 'received'
      : '';
  const paymentHints: string[] = [];
  if (/\bcredit\s*card\b|\bslice\b|\bamex\b/i.test(fullText)) paymentHints.push('credit card');
  else if (/\bupi\b|\bgpay\b|\bphonepe\b|\bpaytm\b|\bbhim\b/i.test(fullText)) paymentHints.push('upi');
  else if (/\bcash\b/i.test(fullText)) paymentHints.push('cash');

  const syntheticInput = [
    merchant || 'Scanned Receipt',
    typeHint,
    `₹${amount}`,
    date,
    ...paymentHints,
    referenceId ? `UTR ${referenceId}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const parsed = parseOfflineExpenseText(syntheticInput, {
    ...ctx,
    todayIso,
  });
  if (!parsed) return [];

  return [
    buildDraftFromParsed({
      parsedTitle: parsed.title,
      merchantName: merchant || parsed.merchantName,
      amount,
      type: parsed.type,
      date,
      categoryId: parsed.categoryId,
      categorySlug: parsed.categorySlug,
      accountId: parsed.accountId,
      paymentMethodType: parsed.paymentMethodType,
      referenceId: referenceId ?? parsed.referenceId,
      confidence0to100: parsed.confidence,
      duplicateWarning:
        parsed.duplicateWarning ??
        findDuplicateTransactionWarning({
          existingTransactions: ctx.existingTransactions ?? [],
          amount,
          date,
          title: parsed.title,
          referenceId: referenceId ?? parsed.referenceId,
        }),
      fileName: ocrResult.fileName,
      sourceImageIndex: ocrResult.sourceImageIndex,
      isMultiTransactionImage: false,
    }),
  ];
}

function stripAmountAndMetaForMerchantCheck(row: string): string {
  return stripTrailingBalance(row)
    .replace(/[+-]?\s*(?:\u20B9|rs\.?|inr)\s*\d+(?:[.,]\d+)?/gi, ' ')
    .replace(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/gi, ' ')
    .replace(/\b(?:debited|credited|paid|received|sent)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMultiTransactionRows(params: {
  rows: string[];
  ocrResult: OcrRecognitionResult;
  ctx: OfflineExpenseParserContext;
  todayIso: string;
}): OcrParsedReceiptDraft[] {
  const { rows, ocrResult, ctx, todayIso } = params;
  let stickyDate = todayIso;
  const drafts: OcrParsedReceiptDraft[] = [];

  for (let i = 0; i < rows.length; i++) {
    if (drafts.length >= MAX_OCR_ITEMS) break;

    const rawRow = rows[i];
    const row = stripTrailingBalance(rawRow);
    if (!row || isNoiseOrChromeLine(row)) continue;

    const headerDate = isStandaloneDateHeader(row, todayIso);
    if (headerDate) {
      stickyDate = headerDate;
      continue;
    }

    if (STANDALONE_FAILURE_STATUS_REGEX.test(row)) continue;

    const amount = extractOfflineAmount(row, { allowDebitMinusPrefix: true });
    if (amount <= 0) continue;

    // Look ahead across up to 3 non-amount metadata/time lines for failed/cancelled/pending status
    let hasTrailingFailure = false;
    for (let ahead = 1; ahead <= 3 && i + ahead < rows.length; ahead++) {
      const look = stripTrailingBalance(rows[i + ahead]);
      if (!look) continue;
      if (isStandaloneDateHeader(look, todayIso)) break;
      if (FAILURE_OR_PENDING_REGEX.test(look)) {
        hasTrailingFailure = true;
        break;
      }
      if (isNoiseOrChromeLine(look)) continue;
      if (extractOfflineAmount(look, { allowDebitMinusPrefix: true }) > 0) break;
    }
    if (FAILURE_OR_PENDING_REGEX.test(row) || hasTrailingFailure) {
      continue;
    }

    // Determine merchant text from current row, or fallback to preceding non-amount line in stacked layouts
    let merchantCandidate = stripAmountAndMetaForMerchantCheck(row);
    if (merchantCandidate.length < 2 && i > 0) {
      for (let back = 1; back <= 2 && i - back >= 0; back++) {
        const prev = rows[i - back].trim();
        if (
          !prev ||
          isNoiseOrChromeLine(prev) ||
          isStandaloneDateHeader(prev, todayIso) ||
          STANDALONE_FAILURE_STATUS_REGEX.test(prev) ||
          extractOfflineAmount(prev, { allowDebitMinusPrefix: true }) > 0
        ) {
          continue;
        }
        merchantCandidate = prev.replace(/\s+/g, ' ').trim();
        break;
      }
    }

    const rowDateMatch = isStandaloneDateHeader(row, todayIso);
    const hasExplicitRowDate =
      Boolean(rowDateMatch) ||
      /\b20\d{2}-\d{2}-\d{2}\b/.test(row) ||
      /\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/.test(row) ||
      /\b\d{1,2}(?:st|nd|rd|th)?[\s-]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\b/i.test(row) ||
      /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}\b/i.test(row) ||
      /\b(?:today|yesterday|aaj|kal|parso)\b/i.test(row);

    const effectiveDate = hasExplicitRowDate ? extractOfflineDate(row, stickyDate) : stickyDate;
    const isCreditRow = CREDIT_ROW_MARKER_REGEX.test(row) && !DEBIT_ROW_MARKER_REGEX.test(row);
    const referenceId = extractOfflineReferenceId(row);

    const syntheticText = [
      merchantCandidate || (isCreditRow ? 'Credit' : 'UPI Expense'),
      isCreditRow ? 'received' : '',
      `₹${amount}`,
      effectiveDate,
      referenceId ? `UTR ${referenceId}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const parsed = parseOfflineExpenseText(syntheticText, {
      ...ctx,
      todayIso: effectiveDate,
    });
    if (!parsed) continue;

    // Intra-batch deduplication
    const normTitle = parsed.title.toLowerCase().trim();
    const isIntraDuplicate = drafts.some((existing) => {
      if (referenceId && existing.referenceId && existing.referenceId === referenceId) {
        return true;
      }
      const sameDate = existing.date === effectiveDate;
      const amtDiff = Math.abs(existing.amount - amount);
      const closeAmt = amtDiff <= Math.max(0.5, amount * 0.01);
      return sameDate && closeAmt && existing.title.toLowerCase().trim() === normTitle;
    });
    if (isIntraDuplicate) continue;

    const duplicateWarning =
      parsed.duplicateWarning ??
      findDuplicateTransactionWarning({
        existingTransactions: ctx.existingTransactions ?? [],
        amount,
        date: effectiveDate,
        title: parsed.title,
        referenceId,
      });

    drafts.push(
      buildDraftFromParsed({
        parsedTitle: parsed.title,
        merchantName: merchantCandidate || parsed.merchantName,
        amount,
        type: isCreditRow ? 'income' : parsed.type,
        date: effectiveDate,
        categoryId: parsed.categoryId,
        categorySlug: parsed.categorySlug,
        accountId: parsed.accountId,
        paymentMethodType: parsed.paymentMethodType,
        referenceId: referenceId ?? parsed.referenceId,
        confidence0to100: parsed.confidence,
        duplicateWarning,
        fileName: ocrResult.fileName,
        sourceImageIndex: ocrResult.sourceImageIndex,
        isMultiTransactionImage: false,
      })
    );
  }

  const isMulti = drafts.length > 1;
  return drafts.map((d) => ({ ...d, isMultiTransactionImage: isMulti }));
}

export function parseOcrTextToTransactions(
  ocrResult: OcrRecognitionResult,
  ctx: OfflineExpenseParserContext
): OcrParsedReceiptDraft[] {
  const fullText = (ocrResult.fullText || '').trim();
  const rows = reconstructVisualRows(ocrResult);
  const combinedText = fullText || rows.join('\n');
  if (!combinedText.trim()) return [];

  const todayIso = normalizeIsoDate(ctx.todayIso || getIstIsoDate()) || getIstIsoDate();

  const amountRowsCount = rows.filter((r) => {
    const cleaned = stripTrailingBalance(r);
    return !isNoiseOrChromeLine(cleaned) && extractOfflineAmount(cleaned, { allowDebitMinusPrefix: true }) > 0;
  }).length;

  const hasPaperBreakdown = PAPER_RECEIPT_BREAKDOWN_REGEX.test(combinedText);
  const hasSingleConfirmation = SINGLE_CONFIRMATION_REGEX.test(combinedText);
  const looksLikeSingleReceipt =
    hasPaperBreakdown || (hasSingleConfirmation && amountRowsCount <= 2) || amountRowsCount <= 1;

  if (looksLikeSingleReceipt) {
    return parseAsSingleReceipt({
      rows,
      fullText: combinedText,
      ocrResult,
      ctx,
      todayIso,
    });
  }

  const multiDrafts = parseMultiTransactionRows({
    rows,
    ocrResult,
    ctx,
    todayIso,
  });

  if (multiDrafts.length > 0) {
    return multiDrafts;
  }

  return parseAsSingleReceipt({
    rows,
    fullText: combinedText,
    ocrResult,
    ctx,
    todayIso,
  });
}
