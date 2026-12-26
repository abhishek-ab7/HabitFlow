-- Link finance transactions (deposits/withdrawals) to Finance savings goals
ALTER TABLE public.finance_transactions
  ADD COLUMN IF NOT EXISTS linked_goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_finance_transactions_linked_goal_id
  ON public.finance_transactions(user_id, linked_goal_id)
  WHERE linked_goal_id IS NOT NULL;
