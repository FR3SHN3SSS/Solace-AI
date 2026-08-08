
CREATE TYPE public.eg_node_type AS ENUM ('mood','trigger','distortion','behavior','intervention','outcome');
CREATE TYPE public.eg_edge_relation AS ENUM ('triggered','led_to','addressed_by','resulted_in','followed_by','co_occurred','used_for');

CREATE TABLE public.eg_nodes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type public.eg_node_type NOT NULL,
  label TEXT NOT NULL,
  normalized_label TEXT NOT NULL,
  intensity SMALLINT,
  valence SMALLINT,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  conversation_id UUID,
  message_id UUID,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX eg_nodes_user_type_idx ON public.eg_nodes(user_id, type, occurred_at DESC);
CREATE INDEX eg_nodes_user_norm_idx ON public.eg_nodes(user_id, type, normalized_label);
CREATE INDEX eg_nodes_conversation_idx ON public.eg_nodes(conversation_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.eg_nodes TO authenticated;
GRANT ALL ON public.eg_nodes TO service_role;
ALTER TABLE public.eg_nodes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own eg_nodes" ON public.eg_nodes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.eg_edges (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_id UUID NOT NULL REFERENCES public.eg_nodes(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES public.eg_nodes(id) ON DELETE CASCADE,
  relation public.eg_edge_relation NOT NULL,
  weight REAL NOT NULL DEFAULT 1.0,
  recovery_minutes INTEGER,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  conversation_id UUID,
  message_id UUID,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT eg_edges_distinct CHECK (source_id <> target_id)
);

CREATE INDEX eg_edges_user_idx ON public.eg_edges(user_id, occurred_at DESC);
CREATE INDEX eg_edges_source_idx ON public.eg_edges(source_id, relation);
CREATE INDEX eg_edges_target_idx ON public.eg_edges(target_id, relation);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.eg_edges TO authenticated;
GRANT ALL ON public.eg_edges TO service_role;
ALTER TABLE public.eg_edges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own eg_edges" ON public.eg_edges FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER eg_nodes_set_updated_at BEFORE UPDATE ON public.eg_nodes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER eg_edges_set_updated_at BEFORE UPDATE ON public.eg_edges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Analytics helpers (SECURITY INVOKER; RLS scopes to caller)
CREATE OR REPLACE FUNCTION public.eg_top_nodes(
  p_user_id UUID,
  p_type public.eg_node_type,
  p_since TIMESTAMPTZ DEFAULT (now() - interval '90 days'),
  p_limit INT DEFAULT 10
) RETURNS TABLE(normalized_label TEXT, occurrences BIGINT, avg_intensity NUMERIC, last_seen TIMESTAMPTZ)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT normalized_label, count(*)::bigint AS occurrences,
    avg(intensity)::numeric AS avg_intensity, max(occurred_at) AS last_seen
  FROM public.eg_nodes
  WHERE user_id = p_user_id AND type = p_type AND occurred_at >= p_since
  GROUP BY normalized_label
  ORDER BY occurrences DESC, last_seen DESC
  LIMIT p_limit;
$$;

CREATE OR REPLACE FUNCTION public.eg_avg_recovery(
  p_user_id UUID,
  p_since TIMESTAMPTZ DEFAULT (now() - interval '90 days')
) RETURNS TABLE(intervention_label TEXT, sessions BIGINT, avg_recovery_minutes NUMERIC)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT n.normalized_label AS intervention_label,
    count(e.*)::bigint AS sessions,
    avg(e.recovery_minutes)::numeric AS avg_recovery_minutes
  FROM public.eg_edges e
  JOIN public.eg_nodes n ON n.id = e.source_id
  WHERE e.user_id = p_user_id
    AND e.relation = 'resulted_in'
    AND n.type = 'intervention'
    AND e.recovery_minutes IS NOT NULL
    AND e.occurred_at >= p_since
  GROUP BY n.normalized_label
  ORDER BY avg_recovery_minutes ASC NULLS LAST;
$$;
