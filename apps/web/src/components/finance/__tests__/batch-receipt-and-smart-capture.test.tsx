import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { consumeWebShareInbox, SHARE_INBOX_CACHE_NAME } from '@/lib/finance/share-inbox';
import { FinancePrivacyProvider } from '../shared/FinancePrivacyContext';
import { BatchReceiptReviewModal } from '../BatchReceiptReviewModal';
import { SmsInputControls } from '../sms-import/SmsPasteStep';
import { SmartCaptureBar } from '../transaction-modal/SmartCaptureBar';
import { requestNlpExpenseParse } from '../transaction-modal/tx-capture-service';

const MOCK_CATEGORIES = [
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Food & Dining',
    slug: 'food-dining',
    type: 'expense' as const,
    icon: 'Utensils',
    color: '#f97316',
    monthlyBudgetLimit: 0,
    subcategories: [],
    order: 0,
    isSystem: true,
    archived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

const MOCK_ACCOUNTS = [
  {
    id: 'acc-upi',
    userId: 'u1',
    name: 'HDFC UPI',
    type: 'upi' as const,
    balance: 10000,
    currency: 'INR',
    color: '#10b981',
    icon: 'Smartphone',
    isDefault: true,
    archived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

describe('BatchReceiptReviewModal, SmartCaptureBar, SmsPasteStep & share-inbox', () => {
  const mockAddTransaction = vi.fn().mockResolvedValue({ id: 'tx-saved', type: 'expense', amount: 340, date: '2026-12-20', title: 'Zomato' });

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    useFinanceStore.setState({
      categories: MOCK_CATEGORIES,
      accounts: MOCK_ACCOUNTS,
      transactions: [],
      categorizationRules: [],
      commitments: [],
      addTransaction: mockAddTransaction,
      applyCategorizationRules: () => ({}),
      loadFinanceData: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('auto-unchecks duplicates, formats confidence safely, and saves selected batch rows', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          {
            id: 'item-1',
            title: 'Zomato',
            merchantName: 'Zomato',
            amount: 340,
            type: 'expense',
            date: '2026-12-20',
            categorySlug: 'food-dining',
            paymentMethodType: 'upi',
            confidence: 0.91,
            sourceImageIndex: 0,
            isMultiTransactionImage: true,
          },
          {
            id: 'item-2',
            title: 'Swiggy',
            merchantName: 'Swiggy',
            amount: 450,
            type: 'expense',
            date: '2026-12-20',
            categorySlug: 'food-dining',
            paymentMethodType: 'upi',
            confidence: 95,
            sourceImageIndex: 0,
            isMultiTransactionImage: true,
            duplicateWarning: {
              existingTxId: 'tx-dup',
              existingTitle: 'Swiggy',
              amount: 450,
              date: '2026-12-20',
              reason: 'Similar ₹450 transaction already logged.',
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const file = new File(['fake-image-bytes'], 'gpay-list.png', { type: 'image/png' });
    const onSaved = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <FinancePrivacyProvider>
        <BatchReceiptReviewModal
          open
          onOpenChange={onOpenChange}
          initialFiles={[file]}
          onSaved={onSaved}
        />
      </FinancePrivacyProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Detected (2)')).toBeInTheDocument();
    });

    expect(screen.getByText('91% conf')).toBeInTheDocument();
    expect(screen.getByText('95% conf')).toBeInTheDocument();
    expect(screen.getByText(/auto-unchecked/i)).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Save 1 Transaction/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockAddTransaction).toHaveBeenCalledTimes(1);
    });
    expect(mockAddTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Zomato', amount: 340, type: 'expense' })
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('triggers auto-parse-on-paste in SmsInputControls', () => {
    const setRawText = vi.fn();
    const runParse = vi.fn();
    const ref = { current: null };

    render(
      <SmsInputControls
        fileInputRef={ref}
        rawText=""
        setRawText={setRawText}
        isParsing={false}
        handleReadClipboard={vi.fn()}
        handleFileUpload={vi.fn()}
        runParse={runParse}
      />
    );

    const textarea = screen.getByLabelText(/Paste one or multiple SMS/i);
    fireEvent.paste(textarea, {
      clipboardData: {
        getData: () => 'Rs 250 debited at Zepto',
      },
    });

    expect(setRawText).toHaveBeenCalledWith('Rs 250 debited at Zepto');
    expect(runParse).toHaveBeenCalledWith('Rs 250 debited at Zepto');
  });

  it('falls back to parseOfflineExpenseText when offline and displays Parsed Offline badge in SmartCaptureBar', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });

    const res = await requestNlpExpenseParse({
      rawText: 'swiggy 380 lunch upi',
      categories: MOCK_CATEGORIES,
      accounts: MOCK_ACCOUNTS,
    });

    expect(res.source).toBe('offline_on_device');
    expect(res.parsed?.amount).toBe(380);
    expect(res.parsed?.categorySlug).toBe('food-dining');

    render(
      <SmartCaptureBar
        nlpInput="swiggy 380 lunch upi"
        setNlpInput={vi.fn()}
        nlpParseSource={res.source}
        isNlpParsing={false}
        onRunNlpParse={vi.fn()}
        isListeningVoice={false}
        onToggleVoice={vi.fn()}
        isScanningReceipts={false}
        receiptInputRef={{ current: null }}
        onReceiptFilesSelected={vi.fn()}
        scannedBatch={[]}
        setScannedBatch={vi.fn()}
        activeCategories={MOCK_CATEGORIES}
        isSavingBatch={false}
        onSaveScannedBatch={vi.fn()}
      />
    );

    expect(screen.getByText('Parsed Offline (On-Device)')).toBeInTheDocument();
  });

  it('consumes and clears PWA share-inbox cache entries via consumeWebShareInbox()', async () => {
    const store = new Map<string, { body: Uint8Array | string; type: string }>();
    const metaPayload = JSON.stringify({
      title: 'Shared UPI',
      text: 'Paid ₹500',
      files: [{ key: '/__share-inbox/image-0', name: 'upi.png', type: 'image/png', size: 4 }],
    });
    store.set('/__share-inbox/meta.json', { body: metaPayload, type: 'application/json' });
    store.set('/__share-inbox/image-0', { body: new Uint8Array([97, 98, 99, 100]), type: 'image/png' });

    const mockCache = {
      match: vi.fn(async (key: string) => {
        const entry = store.get(key);
        if (!entry) return undefined;
        return {
          ok: true,
          headers: new Headers({ 'Content-Type': entry.type }),
          json: async () =>
            JSON.parse(typeof entry.body === 'string' ? entry.body : new TextDecoder().decode(entry.body)),
          blob: async () => new Blob([entry.body as BlobPart], { type: entry.type }),
        };
      }),
      keys: vi.fn(async () => Array.from(store.keys()).map((k) => ({ url: `http://localhost${k}` }))),
      delete: vi.fn(async (req: { url: string } | string) => {
        const url = typeof req === 'string' ? req : new URL(req.url).pathname;
        return store.delete(url);
      }),
    };

    const originalCaches = Object.getOwnPropertyDescriptor(window, 'caches');
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: {
        open: vi.fn(async (name: string) => {
          expect(name).toBe(SHARE_INBOX_CACHE_NAME);
          return mockCache;
        }),
      },
    });

    try {
      const consumed = await consumeWebShareInbox();
      expect(consumed).not.toBeNull();
      expect(consumed?.text).toBe('Paid ₹500');
      expect(consumed?.files).toHaveLength(1);
      expect(consumed?.files[0].name).toBe('upi.png');
      expect(consumed?.files[0].size).toBe(4);
      expect(store.size).toBe(0);
    } finally {
      if (originalCaches) {
        Object.defineProperty(window, 'caches', originalCaches);
      } else {
        delete (window as unknown as { caches?: unknown }).caches;
      }
    }
  });
});
