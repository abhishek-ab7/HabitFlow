import React from 'react';
import type {
  DebtRecord,
  EmiTracker,
  FinanceRecurringBill,
  FinanceSipPlan,
  MonthlyCommitment,
} from '@habitflow/core';
import { BillFormSheet } from './BillFormSheet';
import { EmiFormSheet } from './EmiFormSheet';
import { SipFormSheet } from './SipFormSheet';
import { CommitmentFormSheet, DebtRecordFormSheet } from './CommitmentAndDebtSheets';

export interface TrackerModalTarget {
  kind: 'bill' | 'emi' | 'sip' | 'commitment' | 'debt';
  bill?: FinanceRecurringBill | null;
  emi?: EmiTracker | null;
  sip?: FinanceSipPlan | null;
  commitment?: MonthlyCommitment | null;
  debt?: DebtRecord | null;
}

export function TrackerSheetsHost({
  target,
  onClose,
}: {
  target: TrackerModalTarget | null;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <>
      <BillFormSheet
        visible={target?.kind === 'bill'}
        editingBill={target?.bill ?? null}
        onClose={onClose}
      />
      <EmiFormSheet
        visible={target?.kind === 'emi'}
        editingEmi={target?.emi ?? null}
        onClose={onClose}
      />
      <SipFormSheet
        visible={target?.kind === 'sip'}
        editingSip={target?.sip ?? null}
        onClose={onClose}
      />
      <CommitmentFormSheet
        visible={target?.kind === 'commitment'}
        editingCommitment={target?.commitment ?? null}
        onClose={onClose}
      />
      <DebtRecordFormSheet
        visible={target?.kind === 'debt'}
        editingDebt={target?.debt ?? null}
        onClose={onClose}
      />
    </>
  );
}
