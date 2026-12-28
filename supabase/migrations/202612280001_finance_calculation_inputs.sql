ALTER TABLE public.finance_accounts
  ADD COLUMN IF NOT EXISTS spendable_balance_confirmed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS linked_bank_account_id uuid;
ALTER TABLE public.finance_budgets
  ADD COLUMN IF NOT EXISTS payday_confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE public.finance_sip_plans
  ADD COLUMN IF NOT EXISTS valuation_date date,
  ADD COLUMN IF NOT EXISTS holding_account_id uuid;
ALTER TABLE public.finance_recurring_bills
  ADD COLUMN IF NOT EXISTS next_due_date date,
  ADD COLUMN IF NOT EXISTS interval_months integer;
ALTER TABLE public.finance_categorization_rules
  ADD COLUMN IF NOT EXISTS account_id uuid,
  ADD COLUMN IF NOT EXISTS auto_approve boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS max_auto_amount numeric(14,2),
  ADD COLUMN IF NOT EXISTS trusted_merchant boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE public.finance_transactions
  ADD COLUMN IF NOT EXISTS dedup_key text;
CREATE INDEX IF NOT EXISTS idx_finance_transactions_user_dedup_key
  ON public.finance_transactions (user_id, dedup_key)
  WHERE dedup_key IS NOT NULL AND deleted_at IS NULL;
