import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { MemoryCategory, MemoryMatch, MemoryRecord, NewMemoryInput } from "./types";

type DB = SupabaseClient<Database>;

// Embeddings are 3072-dim float arrays serialized as pgvector text literal.
function toVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}

export const memoryRepository = {
  async insert(
    db: DB,
    userId: string,
    input: NewMemoryInput,
    embedding: number[] | null,
  ): Promise<MemoryRecord> {
    const { data, error } = await db
      .from("memories" as never)
      .insert({
        user_id: userId,
        category: input.category,
        content: input.content,
        summary: input.summary ?? null,
        importance: input.importance ?? 3,
        source: input.source ?? "coach",
        source_ref: input.source_ref ?? null,
        metadata: input.metadata ?? {},
        embedding: embedding ? toVectorLiteral(embedding) : null,
      } as never)
      .select("*")
      .single();
    if (error) throw new Error(`memory insert failed: ${error.message}`);
    return data as unknown as MemoryRecord;
  },

  async update(
    db: DB,
    userId: string,
    id: string,
    patch: Partial<NewMemoryInput> & { archived?: boolean },
    embedding?: number[] | null,
  ): Promise<MemoryRecord> {
    const payload: Record<string, unknown> = { ...patch };
    if (embedding !== undefined) {
      payload.embedding = embedding ? toVectorLiteral(embedding) : null;
    }
    const { data, error } = await db
      .from("memories" as never)
      .update(payload as never)
      .eq("id", id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw new Error(`memory update failed: ${error.message}`);
    return data as unknown as MemoryRecord;
  },

  async delete(db: DB, userId: string, id: string): Promise<void> {
    const { error } = await db
      .from("memories" as never)
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    if (error) throw new Error(`memory delete failed: ${error.message}`);
  },

  async list(
    db: DB,
    userId: string,
    opts: { categories?: MemoryCategory[]; limit?: number } = {},
  ): Promise<MemoryRecord[]> {
    let q = db
      .from("memories" as never)
      .select("*")
      .eq("user_id", userId)
      .eq("archived", false)
      .order("updated_at", { ascending: false });
    if (opts.categories?.length) q = q.in("category", opts.categories);
    if (opts.limit) q = q.limit(opts.limit);
    const { data, error } = await q;
    if (error) throw new Error(`memory list failed: ${error.message}`);
    return (data ?? []) as unknown as MemoryRecord[];
  },

  async findSimilarByContent(
    db: DB,
    userId: string,
    embedding: number[],
    threshold = 0.92,
  ): Promise<MemoryMatch[]> {
    const { data, error } = await db.rpc(
      "match_memories" as never,
      {
        p_user_id: userId,
        query_embedding: toVectorLiteral(embedding) as unknown as string,
        match_count: 3,
        min_similarity: threshold,
        filter_categories: null,
      } as never,
    );
    if (error) return [];
    return (data ?? []) as unknown as MemoryMatch[];
  },

  async match(
    db: DB,
    userId: string,
    embedding: number[],
    opts: { limit?: number; minSimilarity?: number; categories?: MemoryCategory[] } = {},
  ): Promise<MemoryMatch[]> {
    const { data, error } = await db.rpc(
      "match_memories" as never,
      {
        p_user_id: userId,
        query_embedding: toVectorLiteral(embedding) as unknown as string,
        match_count: opts.limit ?? 8,
        min_similarity: opts.minSimilarity ?? 0.25,
        filter_categories: opts.categories ?? null,
      } as never,
    );
    if (error) throw new Error(`memory match failed: ${error.message}`);
    return (data ?? []) as unknown as MemoryMatch[];
  },

  async touchUsed(db: DB, userId: string, ids: string[]): Promise<void> {
    if (!ids.length) return;
    await db.rpc(
      "touch_memories_used" as never,
      {
        p_user_id: userId,
        p_ids: ids,
      } as never,
    );
  },
};
