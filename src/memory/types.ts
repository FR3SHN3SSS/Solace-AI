import type { Json } from "@/integrations/supabase/types";

export const MEMORY_CATEGORIES = [
  "life_event",
  "goal",
  "relationship",
  "routine",
  "trigger",
  "coping_strategy",
  "preference",
] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export interface MemoryRecord {
  id: string;
  user_id: string;
  category: MemoryCategory;
  content: string;
  summary: string | null;
  importance: number;
  source: string;
  source_ref: string | null;
  metadata: Json;
  last_used_at: string | null;
  use_count: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface MemoryMatch {
  id: string;
  category: MemoryCategory;
  content: string;
  summary: string | null;
  importance: number;
  metadata: Json;
  similarity: number;
}

export interface NewMemoryInput {
  category: MemoryCategory;
  content: string;
  summary?: string | null;
  importance?: number;
  source?: string;
  source_ref?: string | null;
  metadata?: Json;
}

export interface ExtractedMemory {
  category: MemoryCategory;
  content: string;
  importance: number;
}

export interface RetrievalOptions {
  limit?: number;
  minSimilarity?: number;
  categories?: MemoryCategory[];
}
