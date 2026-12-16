-- Snapshot only the friends involved in a split. Returning a JSON array also
-- avoids PostgREST's row limit for users with a large ledger.
create function public.friend_split_debts(p_user uuid, p_names text[])
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(d) order by d.id), '[]'::jsonb)
  from public.debt_records d
  where d.user_id = p_user and d.deleted_at is null and d.status = 'active'
    and lower(trim(d.person_name)) in (select lower(trim(n)) from unnest(p_names) n);
$$;

-- The MCP client converts an existing swipe; its total and account balance
-- have already been recorded. Reuse that row's id for the first leg.
create function public.commit_friend_split(
  p_user uuid, p_original_id uuid, p_generation bigint, p_names text[], p_expected_debts jsonb,
  p_transactions jsonb, p_debts jsonb, p_installments jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  original public.finance_transactions;
  leg public.finance_transactions;
  debt public.debt_records;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  select * into strict original from public.finance_transactions
    where id = p_original_id and user_id = p_user and deleted_at is null for update;
  if original.generation_counter <> p_generation or original.split_group_id is not null then
    raise exception 'Transaction changed. Reload it before splitting.' using errcode = '40001';
  end if;
  perform 1 from public.debt_records d
    where d.user_id = p_user and d.id in (select (v->>'id')::uuid from jsonb_array_elements(p_expected_debts) v)
    order by d.id for update;
  if public.friend_split_debts(p_user, p_names) is distinct from p_expected_debts then
    raise exception 'Friend balances changed. Retry the split.' using errcode = '40001';
  end if;
  if original.type <> 'expense' or jsonb_array_length(p_transactions) < 1
    or (p_transactions->0->>'id')::uuid is distinct from p_original_id
    or exists (select 1 from jsonb_array_elements(p_transactions || p_debts || p_installments) v
               where (v->>'user_id')::uuid is distinct from p_user)
    or (select sum((v->>'amount')::numeric) from jsonb_array_elements(p_transactions) v) is distinct from original.amount then
    raise exception 'Invalid split plan.';
  end if;

  for debt in select * from jsonb_populate_recordset(null::public.debt_records, p_debts) loop
    if exists (select 1 from jsonb_array_elements(p_expected_debts) v where v->>'id' = debt.id::text) then
      update public.debt_records set principal_amount = debt.principal_amount,
        total_repaid_amount = debt.total_repaid_amount, remaining_amount = debt.remaining_amount,
        status = debt.status, paid_installments = debt.paid_installments, notes = debt.notes,
        updated_at = debt.updated_at, generation_counter = debt.generation_counter
        where id = debt.id and user_id = p_user;
    else
      insert into public.debt_records select debt.*;
    end if;
  end loop;

  insert into public.debt_installments
    select * from jsonb_populate_recordset(null::public.debt_installments, p_installments);
  for leg in select * from jsonb_populate_recordset(null::public.finance_transactions, p_transactions) loop
    if leg.id = original.id then
      update public.finance_transactions set title = leg.title, amount = leg.amount,
        category_id = leg.category_id, subcategory = leg.subcategory, tags = leg.tags,
        notes = leg.notes, split_group_id = leg.split_group_id, linked_debt_id = leg.linked_debt_id,
        linked_debt_installment_id = leg.linked_debt_installment_id,
        updated_at = leg.updated_at, generation_counter = leg.generation_counter
        where id = original.id and user_id = p_user;
    else
      insert into public.finance_transactions select leg.*;
    end if;
  end loop;
end;
$$;

revoke all on function public.friend_split_debts(uuid, text[]) from public, anon, authenticated;
revoke all on function public.commit_friend_split(uuid, uuid, bigint, text[], jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.friend_split_debts(uuid, text[]) to service_role;
grant execute on function public.commit_friend_split(uuid, uuid, bigint, text[], jsonb, jsonb, jsonb, jsonb)
  to service_role;
