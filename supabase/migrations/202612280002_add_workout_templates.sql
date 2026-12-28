-- =============================================================================
-- HabitFlow Rank 3: Workout Templates (Synced Custom Routines)
-- Additive migration. Safe to run multiple times (idempotent guards).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.workout_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  workout_type TEXT NOT NULL DEFAULT 'strength',
  notes TEXT,
  exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
  deleted_at TIMESTAMPTZ,
  generation_counter BIGINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_workout_templates_user
  ON public.workout_templates(user_id);

CREATE INDEX IF NOT EXISTS idx_workout_templates_user_updated
  ON public.workout_templates(user_id, updated_at DESC);

-- Row Level Security (Owner-Only Reads & Writes)
ALTER TABLE public.workout_templates ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'workout_templates'
      AND policyname = 'Users manage own workout_templates'
  ) THEN
    CREATE POLICY "Users manage own workout_templates"
      ON public.workout_templates
      FOR ALL
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- Full Replica Identity & Guarded Realtime Publication
ALTER TABLE public.workout_templates REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND tablename = 'workout_templates'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.workout_templates;
    END IF;
  END IF;
END $$;

-- Generation Clock Barrier Trigger
CREATE OR REPLACE FUNCTION public.increment_generation_clock_vector()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'UPDATE') THEN
    IF NEW.generation_counter <= OLD.generation_counter THEN
      RETURN OLD;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_workout_templates_generation_vector_barrier ON public.workout_templates;
CREATE TRIGGER tr_workout_templates_generation_vector_barrier
  BEFORE UPDATE ON public.workout_templates
  FOR EACH ROW EXECUTE FUNCTION public.increment_generation_clock_vector();
