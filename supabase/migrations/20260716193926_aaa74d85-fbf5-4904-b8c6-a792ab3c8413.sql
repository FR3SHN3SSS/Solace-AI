
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE public.memory_category AS ENUM (
  'life_event','goal','relationship','routine','trigger','coping_strategy','preference'
);

CREATE TABLE public.memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category public.memory_category NOT NULL,
  content TEXT NOT NULL,
  summary TEXT,
  importance SMALLINT NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
  source TEXT NOT NULL DEFAULT 'coach',
  source_ref UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(3072),
  last_used_at TIMESTAMPTZ,
  use_count INTEGER NOT NULL DEFAULT 0,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.memories TO authenticated;
GRANT ALL ON public.memories TO service_role;

ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own memories" ON public.memories
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX memories_user_category_idx ON public.memories (user_id, category) WHERE archived = false;
CREATE INDEX memories_user_updated_idx ON public.memories (user_id, updated_at DESC);
CREATE INDEX memories_embedding_idx ON public.memories
  USING hnsw ((embedding::halfvec(3072)) halfvec_cosine_ops);

CREATE TRIGGER memories_set_updated_at
  BEFORE UPDATE ON public.memories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.match_memories(
  p_user_id UUID,
  query_embedding vector(3072),
  match_count INT DEFAULT 8,
  min_similarity FLOAT DEFAULT 0.2,
  filter_categories public.memory_category[] DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  category public.memory_category,
  content TEXT,
  summary TEXT,
  importance SMALLINT,
  metadata JSONB,
  similarity FLOAT
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT m.id, m.category, m.content, m.summary, m.importance, m.metadata,
    1 - (m.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)) AS similarity
  FROM public.memories m
  WHERE m.user_id = p_user_id
    AND m.archived = false
    AND m.embedding IS NOT NULL
    AND (filter_categories IS NULL OR m.category = ANY(filter_categories))
    AND 1 - (m.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)) >= min_similarity
  ORDER BY m.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)
  LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION public.touch_memories_used(p_user_id UUID, p_ids UUID[])
RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = public
AS $$
  UPDATE public.memories
  SET last_used_at = now(), use_count = use_count + 1
  WHERE user_id = p_user_id AND id = ANY(p_ids);
$$;
