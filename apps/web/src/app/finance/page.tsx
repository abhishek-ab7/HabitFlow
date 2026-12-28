'use client';

import { FinancePageContent } from '@/components/finance/FinancePageContent';
import { FinanceLockGate } from '@/components/finance/shared/FinanceLockGate';

export default function FinancePage() {
  return (
    <FinanceLockGate>
      <FinancePageContent />
    </FinanceLockGate>
  );
}
