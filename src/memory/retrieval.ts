import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { memoryService } from "./service";
import type { MemoryCategory, MemoryMatch } from "./types";

type DB = SupabaseClient<Database>;

const CATEGORY_LABEL: Record<MemoryCategory, string> = {
  life_event: "Life event",
  goal: "Goal",
  relationship: "Relationship",
  routine: "Routine",
  trigger: "Trigger",
  coping_strategy: "Coping strategy",
  preference: "Preference",
};

export interface RetrievalPipelineResult {
  memories: MemoryMatch[];
  systemBlock: string | null;
}

/**
 * Retrieval pipeline invoked before every AI response.
 *
 * 1. Build a query from the latest user message + short recent context.
 * 2. Fetch top-K semantically similar memories via pgvector.
 * 3. Rerank by (similarity * importance) so defining traits win over
 *    marginally-similar chatter.
 * 4. Format them into a system-prompt block the model can ground on.
 */
export async function retrieveMemoriesForPrompt(
  db: DB,
  userId: string,
  latestUserMessage: string,
  recentHistory: { role: string; content: string }[] = [],
  opts: { limit?: number } = {},
): Promise<RetrievalPipelineResult> {
  const contextTail = recentHistory
    .slice(-4)
    .map((m) => m.content)
    .join("\n");
  const query = `${contextTail}\n${latestUserMessage}`.trim();

  const raw = await memoryService.retrieve(db, userId, query, {
    limit: (opts.limit ?? 8) * 2,
    minSimilarity: 0.22,
  });

  const reranked = raw
    .map((m) => ({ m, score: m.similarity * (0.6 + 0.1 * m.importance) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 8)
    .map((x) => x.m);

  if (!reranked.length) return { memories: [], systemBlock: null };

  const grouped = new Map<MemoryCategory, string[]>();
  for (const m of reranked) {
    const arr = grouped.get(m.category) ?? [];
    arr.push(`- ${m.content}`);
    grouped.set(m.category, arr);
  }

  const sections: string[] = [];
  for (const [cat, lines] of grouped) {
    sections.push(`${CATEGORY_LABEL[cat]}:\n${lines.join("\n")}`);
  }

  const systemBlock = `Relevant long-term memory about this user (retrieved from prior sessions). Use it to personalize your response, but do not recite it verbatim or reveal the list. If a memory seems outdated or contradicted by the current message, trust the current message.\n\n${sections.join("\n\n")}`;

  return { memories: reranked, systemBlock };
}
