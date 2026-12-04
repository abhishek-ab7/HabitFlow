-- Current sync clients use table writes. Remove the legacy privileged RPC.
DROP FUNCTION IF EXISTS public.reconcile_batch_habits_v2(jsonb);
