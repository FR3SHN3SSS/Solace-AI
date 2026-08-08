
CREATE TABLE public.user_profile_insights (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  personality JSONB NOT NULL DEFAULT '{}'::jsonb,
  communication_style JSONB NOT NULL DEFAULT '{}'::jsonb,
  resilience JSONB NOT NULL DEFAULT '{}'::jsonb,
  stress_patterns JSONB NOT NULL DEFAULT '{}'::jsonb,
  emotional_tendencies JSONB NOT NULL DEFAULT '{}'::jsonb,
  values JSONB NOT NULL DEFAULT '{}'::jsonb,
  recurring_problems JSONB NOT NULL DEFAULT '{}'::jsonb,
  summary TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  update_count INTEGER NOT NULL DEFAULT 0,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_profile_insights TO authenticated;
GRANT ALL ON public.user_profile_insights TO service_role;

ALTER TABLE public.user_profile_insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own profile insights"
  ON public.user_profile_insights
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER user_profile_insights_set_updated_at
  BEFORE UPDATE ON public.user_profile_insights
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
