
CREATE TABLE public.intervention_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  intervention_label TEXT NOT NULL,
  normalized_label TEXT NOT NULL,
  category TEXT,
  context TEXT,
  trigger_label TEXT,
  mood_before SMALLINT CHECK (mood_before BETWEEN 1 AND 10),
  stress_before SMALLINT CHECK (stress_before BETWEEN 1 AND 10),
  energy_before SMALLINT CHECK (energy_before BETWEEN 1 AND 10),
  emotions_before TEXT[] DEFAULT '{}'::text[],
  mood_after SMALLINT CHECK (mood_after BETWEEN 1 AND 10),
  stress_after SMALLINT CHECK (stress_after BETWEEN 1 AND 10),
  energy_after SMALLINT CHECK (energy_after BETWEEN 1 AND 10),
  emotions_after TEXT[] DEFAULT '{}'::text[],
  recovery_minutes INTEGER CHECK (recovery_minutes >= 0),
  effectiveness_score SMALLINT CHECK (effectiveness_score BETWEEN 0 AND 10),
  notes TEXT,
  conversation_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX intervention_logs_user_time_idx ON public.intervention_logs (user_id, started_at DESC);
CREATE INDEX intervention_logs_user_label_idx ON public.intervention_logs (user_id, normalized_label);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.intervention_logs TO authenticated;
GRANT ALL ON public.intervention_logs TO service_role;

ALTER TABLE public.intervention_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own intervention logs"
  ON public.intervention_logs FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER intervention_logs_set_updated_at
  BEFORE UPDATE ON public.intervention_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Ranked effectiveness analytics per user
CREATE OR REPLACE FUNCTION public.intervention_effectiveness(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - INTERVAL '90 days'),
  p_min_sessions INTEGER DEFAULT 1,
  p_limit INTEGER DEFAULT 25
)
RETURNS TABLE (
  normalized_label TEXT,
  intervention_label TEXT,
  category TEXT,
  sessions BIGINT,
  avg_effectiveness NUMERIC,
  avg_mood_delta NUMERIC,
  avg_stress_delta NUMERIC,
  avg_energy_delta NUMERIC,
  avg_recovery_minutes NUMERIC,
  last_used TIMESTAMPTZ,
  rank_score NUMERIC
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    l.normalized_label,
    (array_agg(l.intervention_label ORDER BY l.started_at DESC))[1] AS intervention_label,
    (array_agg(l.category ORDER BY l.started_at DESC))[1] AS category,
    count(*)::bigint AS sessions,
    avg(l.effectiveness_score)::numeric AS avg_effectiveness,
    avg(l.mood_after - l.mood_before)::numeric AS avg_mood_delta,
    avg(l.stress_after - l.stress_before)::numeric AS avg_stress_delta,
    avg(l.energy_after - l.energy_before)::numeric AS avg_energy_delta,
    avg(l.recovery_minutes)::numeric AS avg_recovery_minutes,
    max(l.started_at) AS last_used,
    (
      COALESCE(avg(l.effectiveness_score), 0)
      + COALESCE(avg(l.mood_after - l.mood_before), 0)
      - COALESCE(avg(l.stress_after - l.stress_before), 0)
      - COALESCE(avg(l.recovery_minutes), 0) / 60.0
    )::numeric AS rank_score
  FROM public.intervention_logs l
  WHERE l.user_id = p_user_id
    AND l.started_at >= p_since
  GROUP BY l.normalized_label
  HAVING count(*) >= p_min_sessions
  ORDER BY rank_score DESC NULLS LAST, sessions DESC
  LIMIT p_limit;
$$;

-- Context-conditional effectiveness (e.g. which intervention works best for which trigger)
CREATE OR REPLACE FUNCTION public.intervention_effectiveness_by_trigger(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - INTERVAL '90 days'),
  p_min_sessions INTEGER DEFAULT 1
)
RETURNS TABLE (
  trigger_label TEXT,
  normalized_label TEXT,
  sessions BIGINT,
  avg_effectiveness NUMERIC,
  avg_mood_delta NUMERIC,
  avg_recovery_minutes NUMERIC
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    l.trigger_label,
    l.normalized_label,
    count(*)::bigint AS sessions,
    avg(l.effectiveness_score)::numeric,
    avg(l.mood_after - l.mood_before)::numeric,
    avg(l.recovery_minutes)::numeric
  FROM public.intervention_logs l
  WHERE l.user_id = p_user_id
    AND l.started_at >= p_since
    AND l.trigger_label IS NOT NULL
  GROUP BY l.trigger_label, l.normalized_label
  HAVING count(*) >= p_min_sessions
  ORDER BY l.trigger_label ASC, avg(l.effectiveness_score) DESC NULLS LAST;
$$;
