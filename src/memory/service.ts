import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { memoryRepository } from "./repository";
import { embedText } from "./embeddings";
import { extractMemoriesFromMessage } from "./extractor";
import type {
  ExtractedMemory,
  MemoryMatch,
  MemoryRecord,
  NewMemoryInput,
  RetrievalOptions,
} from "./types";

type DB = SupabaseClient<Database>;

/**
 * Persistent memory service.
 *
 * Responsibilities:
 * - Retrieve semantically relevant memories for a given query.
 * - Extract new memories from user messages (LLM-assisted).
 * - Deduplicate against existing near-identical memories.
 * - Track usage stats for retrieved memories.
 */
export const memoryService = {
  async remember(
    db: DB,
    userId: string,
    input: NewMemoryInput,
  ): Promise<MemoryRecord | null> {
    const embedding = await embedText(input.content);

    // Dedup: if a near-identical memory already exists, bump its importance
    // rather than insert a duplicate.
    if (embedding) {
      const similar = await memoryRepository.findSimilarByContent(
        db,
        userId,
        embedding,
        0.92,
      );
      const dup = similar[0];
      if (dup) {
        return memoryRepository.update(db, userId, dup.id, {
          importance: Math.max(dup.importance, input.importance ?? 3),
        });
      }
    }

    return memoryRepository.insert(db, userId, input, embedding);
  },

  async rememberBatch(
    db: DB,
    userId: string,
    items: NewMemoryInput[],
  ): Promise<MemoryRecord[]> {
    const results: MemoryRecord[] = [];
    for (const item of items) {
      try {
        const rec = await this.remember(db, userId, item);
        if (rec) results.push(rec);
      } catch {
        // best-effort: never break the calling flow on memory failures.
      }
    }
    return results;
  },

  async retrieve(
    db: DB,
    userId: string,
    query: string,
    opts: RetrievalOptions = {},
  ): Promise<MemoryMatch[]> {
    if (!query.trim()) return [];
    const embedding = await embedText(query);
    if (!embedding) return [];
    const matches = await memoryRepository.match(db, userId, embedding, {
      limit: opts.limit ?? 8,
      minSimilarity: opts.minSimilarity ?? 0.25,
      categories: opts.categories,
    });
    if (matches.length) {
      await memoryRepository.touchUsed(
        db,
        userId,
        matches.map((m) => m.id),
      ).catch(() => undefined);
    }
    return matches;
  },

  async list(db: DB, userId: string, categories?: NewMemoryInput["category"][]) {
    return memoryRepository.list(db, userId, { categories });
  },

  async update(
    db: DB,
    userId: string,
    id: string,
    patch: Partial<NewMemoryInput> & { archived?: boolean },
  ) {
    let embedding: number[] | null | undefined = undefined;
    if (patch.content) embedding = await embedText(patch.content);
    return memoryRepository.update(db, userId, id, patch, embedding);
  },

  async forget(db: DB, userId: string, id: string) {
    return memoryRepository.delete(db, userId, id);
  },

  async extractAndStore(
    db: DB,
    userId: string,
    userMessage: string,
    recentContext: string[] = [],
    sourceRef?: string,
  ): Promise<ExtractedMemory[]> {
    const extracted = await extractMemoriesFromMessage(userMessage, recentContext);
    if (!extracted.length) return [];
    await this.rememberBatch(
      db,
      userId,
      extracted.map((m) => ({
        category: m.category,
        content: m.content,
        importance: m.importance,
        source: "coach",
        source_ref: sourceRef ?? null,
      })),
    );
    return extracted;
  },
};
