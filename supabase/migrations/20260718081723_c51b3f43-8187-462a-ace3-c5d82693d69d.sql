
-- Prediction snapshots cache
CREATE TABLE public.prediction_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pattern_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence NUMERIC,
  sample_size INT,
  window_days INT,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.prediction_snapshots TO authenticated;
GRANT ALL ON public.prediction_snapshots TO service_role;

ALTER TABLE public.prediction_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "prediction_snapshots_own" ON public.prediction_snapshots
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_prediction_snapshots_user ON public.prediction_snapshots(user_id, pattern_type, computed_at DESC);

CREATE TRIGGER prediction_snapshots_updated
  BEFORE UPDATE ON public.prediction_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Recurring bad days: day-of-week mood aggregates
CREATE OR REPLACE FUNCTION public.predict_bad_days_by_dow(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - interval '90 days'),
  p_bad_threshold INT DEFAULT 4
) RETURNS TABLE(
  dow INT,
  entries BIGINT,
  avg_mood NUMERIC,
  avg_stress NUMERIC,
  bad_day_count BIGINT,
  bad_day_ratio NUMERIC
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT
    EXTRACT(DOW FROM created_at)::int AS dow,
    count(*)::bigint AS entries,
    avg(mood)::numeric AS avg_mood,
    avg(stress)::numeric AS avg_stress,
    count(*) FILTER (WHERE mood <= p_bad_threshold)::bigint AS bad_day_count,
    (count(*) FILTER (WHERE mood <= p_bad_threshold)::numeric
      / NULLIF(count(*), 0)::numeric) AS bad_day_ratio
  FROM public.mood_entries
  WHERE user_id = p_user_id AND created_at >= p_since
  GROUP BY 1
  ORDER BY bad_day_ratio DESC NULLS LAST, avg_mood ASC;
$$;

-- Recurring stressors: combine intervention trigger labels + graph trigger nodes
CREATE OR REPLACE FUNCTION public.predict_recurring_stressors(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - interval '90 days'),
  p_min_occurrences INT DEFAULT 2,
  p_limit INT DEFAULT 15
) RETURNS TABLE(
  normalized_label TEXT,
  source TEXT,
  occurrences BIGINT,
  avg_intensity NUMERIC,
  last_seen TIMESTAMPTZ
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH combined AS (
    SELECT
      lower(coalesce(l.normalized_label, l.trigger_label)) AS normalized_label,
      'intervention'::text AS source,
      l.stress_before::numeric AS intensity,
      l.started_at AS occurred_at
    FROM public.intervention_logs l
    WHERE l.user_id = p_user_id
      AND l.started_at >= p_since
      AND l.trigger_label IS NOT NULL
    UNION ALL
    SELECT
      n.normalized_label,
      'graph'::text AS source,
      n.intensity::numeric AS intensity,
      n.occurred_at
    FROM public.eg_nodes n
    WHERE n.user_id = p_user_id
      AND n.type = 'trigger'
      AND n.occurred_at >= p_since
  )
  SELECT
    normalized_label,
    (array_agg(source ORDER BY occurred_at DESC))[1] AS source,
    count(*)::bigint AS occurrences,
    avg(intensity)::numeric AS avg_intensity,
    max(occurred_at) AS last_seen
  FROM combined
  WHERE normalized_label IS NOT NULL AND normalized_label <> ''
  GROUP BY normalized_label
  HAVING count(*) >= p_min_occurrences
  ORDER BY occurrences DESC, last_seen DESC
  LIMIT p_limit;
$$;

-- Seasonal (monthly) mood trends
CREATE OR REPLACE FUNCTION public.predict_seasonal_mood(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - interval '365 days')
) RETURNS TABLE(
  month INT,
  entries BIGINT,
  avg_mood NUMERIC,
  avg_energy NUMERIC,
  avg_stress NUMERIC,
  avg_sleep NUMERIC
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT
    EXTRACT(MONTH FROM created_at)::int AS month,
    count(*)::bigint AS entries,
    avg(mood)::numeric AS avg_mood,
    avg(energy)::numeric AS avg_energy,
    avg(stress)::numeric AS avg_stress,
    avg(sleep)::numeric AS avg_sleep
  FROM public.mood_entries
  WHERE user_id = p_user_id AND created_at >= p_since
  GROUP BY 1
  ORDER BY 1;
$$;

-- Sleep → next-day mood correlation
CREATE OR REPLACE FUNCTION public.predict_sleep_mood_correlation(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - interval '180 days')
) RETURNS TABLE(
  paired_days BIGINT,
  correlation NUMERIC,
  avg_mood_low_sleep NUMERIC,
  avg_mood_high_sleep NUMERIC
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH daily AS (
    SELECT
      date_trunc('day', created_at)::date AS day,
      avg(mood)::numeric AS mood,
      avg(sleep)::numeric AS sleep
    FROM public.mood_entries
    WHERE user_id = p_user_id AND created_at >= p_since
    GROUP BY 1
  ),
  paired AS (
    SELECT d.sleep AS prev_sleep, n.mood AS next_mood
    FROM daily d
    JOIN daily n ON n.day = d.day + 1
    WHERE d.sleep IS NOT NULL AND n.mood IS NOT NULL
  )
  SELECT
    count(*)::bigint AS paired_days,
    corr(prev_sleep, next_mood)::numeric AS correlation,
    avg(next_mood) FILTER (WHERE prev_sleep <= 5)::numeric AS avg_mood_low_sleep,
    avg(next_mood) FILTER (WHERE prev_sleep >= 7)::numeric AS avg_mood_high_sleep
  FROM paired;
$$;

-- Work-related stress: keyword match against triggers, contexts, journal themes
CREATE OR REPLACE FUNCTION public.predict_work_stress(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - interval '90 days')
) RETURNS TABLE(
  source TEXT,
  occurrences BIGINT,
  avg_stress NUMERIC,
  peak_hour INT,
  last_seen TIMESTAMPTZ
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH work_events AS (
    SELECT
      'intervention'::text AS source,
      l.stress_before::numeric AS stress,
      EXTRACT(HOUR FROM l.started_at)::int AS hour,
      l.started_at AS occurred_at
    FROM public.intervention_logs l
    WHERE l.user_id = p_user_id
      AND l.started_at >= p_since
      AND (
        coalesce(l.trigger_label, '') ~* '\y(work|job|boss|manager|meeting|deadline|coworker|colleague|office|project|client|email|zoom)\y'
        OR coalesce(l.context, '') ~* '\y(work|job|boss|manager|meeting|deadline|coworker|colleague|office|project|client)\y'
      )
    UNION ALL
    SELECT
      'graph'::text AS source,
      n.intensity::numeric AS stress,
      EXTRACT(HOUR FROM n.occurred_at)::int AS hour,
      n.occurred_at
    FROM public.eg_nodes n
    WHERE n.user_id = p_user_id
      AND n.occurred_at >= p_since
      AND n.type IN ('trigger', 'behavior')
      AND coalesce(n.normalized_label, '') ~* '\y(work|job|boss|manager|meeting|deadline|coworker|colleague|office|project|client|email)\y'
    UNION ALL
    SELECT
      'journal'::text AS source,
      NULL::numeric AS stress,
      EXTRACT(HOUR FROM j.created_at)::int AS hour,
      j.created_at
    FROM public.journal_entries j
    WHERE j.user_id = p_user_id
      AND j.created_at >= p_since
      AND (
        coalesce(j.content, '') ~* '\y(work|job|boss|manager|meeting|deadline|coworker|colleague|office|project|client)\y'
        OR EXISTS (
          SELECT 1 FROM unnest(coalesce(j.themes, ARRAY[]::text[])) t
          WHERE t ~* '\y(work|job|career|office)\y'
        )
      )
  ),
  hour_mode AS (
    SELECT source, hour, count(*) AS c,
      row_number() OVER (PARTITION BY source ORDER BY count(*) DESC) AS rn
    FROM work_events
    GROUP BY source, hour
  )
  SELECT
    w.source,
    count(*)::bigint AS occurrences,
    avg(w.stress)::numeric AS avg_stress,
    (SELECT hm.hour FROM hour_mode hm WHERE hm.source = w.source AND hm.rn = 1) AS peak_hour,
    max(w.occurred_at) AS last_seen
  FROM work_events w
  GROUP BY w.source
  ORDER BY occurrences DESC;
$$;
