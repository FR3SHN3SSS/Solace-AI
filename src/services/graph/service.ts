import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { extractGraph } from "./extractor";
import { graphRepository } from "./repository";
import type { EgContext } from "./types";

type SB = SupabaseClient<Database>;

export const graphService = {
  /**
   * Extract an emotional-knowledge-graph fragment from a user message and
   * persist its nodes + edges. Best-effort; returns counts.
   */
  async extractAndStore(
    supabase: SB,
    userId: string,
    userText: string,
    priorContext: string[] = [],
    ctx: EgContext = {},
  ) {
    const payload = await extractGraph(userText, priorContext);
    if (payload.nodes.length === 0) return { nodes: 0, edges: 0 };
    const { nodeIds } = await graphRepository.persistExtraction(supabase, userId, payload, ctx);
    return { nodes: nodeIds.length, edges: payload.edges.length };
  },

  /** Aggregated analytics over the graph, scoped to the caller by RLS. */
  async analytics(supabase: SB, userId: string, sinceDays = 90) {
    const [triggers, distortions, moods, interventions, recovery] = await Promise.all([
      graphRepository.topNodes(supabase, userId, "trigger", sinceDays),
      graphRepository.topNodes(supabase, userId, "distortion", sinceDays),
      graphRepository.topNodes(supabase, userId, "mood", sinceDays),
      graphRepository.topNodes(supabase, userId, "intervention", sinceDays),
      graphRepository.avgRecovery(supabase, userId, sinceDays),
    ]);
    return { triggers, distortions, moods, interventions, recovery };
  },
};

export { graphRepository } from "./repository";
export * from "./types";
