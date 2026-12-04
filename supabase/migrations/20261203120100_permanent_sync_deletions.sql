BEGIN;

CREATE SEQUENCE public.habitflow_sync_revision AS bigint;

ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS parent_task_id uuid
  REFERENCES public.tasks(id) ON DELETE CASCADE;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS goal_id uuid
  REFERENCES public.goals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_parent_task_id ON public.tasks (parent_task_id);

CREATE TABLE public.sync_deletions (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_table text NOT NULL CHECK (entity_table IN ('habits', 'tasks', 'goals')),
  entity_id uuid NOT NULL,
  sync_revision bigint NOT NULL,
  PRIMARY KEY (user_id, entity_table, entity_id)
);
CREATE INDEX sync_deletions_pull_idx ON public.sync_deletions (user_id, sync_revision);
ALTER TABLE public.sync_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sync_deletions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.sync_deletions TO authenticated;
CREATE POLICY "Users can read their sync deletions"
  ON public.sync_deletions FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Serialize revision assignment per account until commit. Client checkpoints
-- can then advance without skipping an earlier revision that is still uncommitted.
CREATE FUNCTION public.habitflow_lock_sync_account(account_id uuid) RETURNS void
LANGUAGE sql SET search_path = ''
AS $$
  SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 558402));
$$;

CREATE FUNCTION public.habitflow_guard_sync_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.habitflow_lock_sync_account(NEW.user_id);

  IF TG_TABLE_NAME IN ('habits', 'tasks', 'goals') AND EXISTS (
    SELECT 1 FROM public.sync_deletions
    WHERE user_id = NEW.user_id AND entity_table = TG_TABLE_NAME AND entity_id = NEW.id
  ) THEN
    RETURN NULL;
  END IF;

  -- Older clients can still send descendants of a parent deleted elsewhere.
  IF TG_TABLE_NAME = 'completions' THEN
    IF EXISTS (
      SELECT 1 FROM public.sync_deletions
      WHERE user_id = NEW.user_id AND entity_table = 'habits' AND entity_id = NEW.habit_id
    ) THEN RETURN NULL; END IF;
  ELSIF TG_TABLE_NAME = 'milestones' THEN
    IF EXISTS (
      SELECT 1 FROM public.sync_deletions
      WHERE user_id = NEW.user_id AND entity_table = 'goals' AND entity_id = NEW.goal_id
    ) THEN RETURN NULL; END IF;
  ELSIF TG_TABLE_NAME = 'tasks' THEN
    IF EXISTS (
      SELECT 1 FROM public.sync_deletions
      WHERE user_id = NEW.user_id AND entity_table = 'tasks' AND entity_id = NEW.parent_task_id
    ) THEN RETURN NULL; END IF;
    IF EXISTS (
      SELECT 1 FROM public.sync_deletions
      WHERE user_id = NEW.user_id AND entity_table = 'goals' AND entity_id = NEW.goal_id
    ) THEN NEW.goal_id := NULL; END IF;

    -- The FK clears goal_id on goal deletion. Let this database change through
    -- the existing generation barrier even though the FK has no client revision.
    IF TG_OP = 'UPDATE' AND pg_catalog.pg_trigger_depth() > 1
      AND NEW.goal_id IS NULL AND OLD.goal_id IS NOT NULL THEN
      NEW.generation_counter := GREATEST(NEW.generation_counter, OLD.generation_counter + 1);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.habitflow_assign_sync_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  NEW.sync_revision := pg_catalog.nextval('public.habitflow_sync_revision'::regclass);
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.habitflow_record_sync_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.habitflow_lock_sync_account(OLD.user_id);
  -- The auth user may already have been removed during an account cascade.
  INSERT INTO public.sync_deletions (user_id, entity_table, entity_id, sync_revision)
  SELECT OLD.user_id, TG_TABLE_NAME, OLD.id, pg_catalog.nextval('public.habitflow_sync_revision'::regclass)
  WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = OLD.user_id)
  ON CONFLICT DO NOTHING;
  RETURN OLD;
END;
$$;

CREATE FUNCTION public.delete_sync_record(record_table text, record_id uuid, account_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF account_id IS NULL OR account_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'The current account cannot sync this deletion' USING ERRCODE = '42501';
  END IF;
  IF record_table IS NULL OR record_table NOT IN ('habits', 'tasks', 'goals') OR record_id IS NULL THEN
    RAISE EXCEPTION 'Invalid sync deletion' USING ERRCODE = '22023';
  END IF;

  PERFORM public.habitflow_lock_sync_account(account_id);
  -- Retain intent even when the record was created and deleted offline.
  INSERT INTO public.sync_deletions (user_id, entity_table, entity_id, sync_revision)
  VALUES (account_id, record_table, record_id, pg_catalog.nextval('public.habitflow_sync_revision'::regclass))
  ON CONFLICT DO NOTHING;
  EXECUTE pg_catalog.format('DELETE FROM public.%I WHERE id = $1 AND user_id = $2', record_table)
    USING record_id, account_id;
END;
$$;

REVOKE ALL ON FUNCTION public.habitflow_lock_sync_account(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.habitflow_guard_sync_write() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.habitflow_assign_sync_revision() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.habitflow_record_sync_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_sync_record(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_sync_record(text, uuid, uuid) TO authenticated;

DO $$
DECLARE entity_table text;
BEGIN
  FOREACH entity_table IN ARRAY ARRAY['habits', 'completions', 'tasks', 'goals', 'milestones', 'mood_logs', 'user_settings']
  LOOP
    EXECUTE pg_catalog.format(
      'ALTER TABLE public.%I ADD COLUMN sync_revision bigint NOT NULL DEFAULT nextval(''public.habitflow_sync_revision''::regclass)',
      entity_table
    );
    EXECUTE pg_catalog.format(
      'ALTER TABLE public.%I ALTER COLUMN sync_revision DROP DEFAULT', entity_table
    );
    EXECUTE pg_catalog.format(
      'CREATE INDEX %I ON public.%I (user_id, sync_revision)', entity_table || '_sync_revision_idx', entity_table
    );
    EXECUTE pg_catalog.format(
      'CREATE TRIGGER a_guard_sync_write BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.habitflow_guard_sync_write()',
      entity_table
    );
    EXECUTE pg_catalog.format(
      'CREATE TRIGGER zz_assign_sync_revision BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.habitflow_assign_sync_revision()',
      entity_table
    );
    IF entity_table IN ('habits', 'tasks', 'goals') THEN
      EXECUTE pg_catalog.format(
        'CREATE TRIGGER record_sync_delete AFTER DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.habitflow_record_sync_delete()',
        entity_table
      );
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sync_deletions;
  END IF;
END;
$$;

COMMIT;
