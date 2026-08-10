import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  type EgContext,
  type EgEdgeInput,
  type EgEdgeRelation,
  type EgExtractionPayload,
  type EgNodeInput,
  type EgNodeType,
  normalizeLabel,
} from "./types";

type SB = SupabaseClient<Database>;

export const graphRepository = {
  async insertNode(supabase: SB, userId: string, node: EgNodeInput, ctx: EgContext) {
    const row = {
      user_id: userId,
      type: node.type,
      label: node.label,
      normalized_label: normalizeLabel(node.label),
      intensity: node.intensity ?? null,
      valence: node.valence ?? null,
      properties: node.properties ?? {},
      conversation_id: ctx.conversationId ?? null,
      message_id: ctx.messageId ?? null,
      occurred_at: node.occurred_at ?? ctx.occurredAt ?? new Date().toISOString(),
    };
    const { data, error } = await (
      supabase.from("eg_nodes" as never) as unknown as {
        insert: (r: unknown) => {
          select: (s: string) => {
            single: () => Promise<{
              data: { id: string } | null;
              error: { message: string } | null;
            }>;
          };
        };
      }
    )
      .insert(row)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return (data as { id: string }).id;
  },

  async insertEdge(
    supabase: SB,
    userId: string,
    edge: Omit<EgEdgeInput, "sourceRef" | "targetRef"> & { source_id: string; target_id: string },
    ctx: EgContext,
  ) {
    const row = {
      user_id: userId,
      source_id: edge.source_id,
      target_id: edge.target_id,
      relation: edge.relation,
      weight: edge.weight ?? 1.0,
      recovery_minutes: edge.recovery_minutes ?? null,
      properties: edge.properties ?? {},
      conversation_id: ctx.conversationId ?? null,
      message_id: ctx.messageId ?? null,
      occurred_at: ctx.occurredAt ?? new Date().toISOString(),
    };
    const { error } = await (
      supabase.from("eg_edges" as never) as unknown as {
        insert: (r: unknown) => Promise<{ error: { message: string } | null }>;
      }
    ).insert(row);
    if (error) throw new Error(error.message);
  },

  async persistExtraction(
    supabase: SB,
    userId: string,
    payload: EgExtractionPayload,
    ctx: EgContext,
  ) {
    const refToId = new Map<string, string>();
    for (const n of payload.nodes) {
      const id = await this.insertNode(supabase, userId, n, ctx);
      refToId.set(n.ref, id);
    }
    for (const e of payload.edges) {
      const source_id = refToId.get(e.sourceRef);
      const target_id = refToId.get(e.targetRef);
      if (!source_id || !target_id || source_id === target_id) continue;
      await this.insertEdge(
        supabase,
        userId,
        {
          source_id,
          target_id,
          relation: e.relation,
          weight: e.weight,
          recovery_minutes: e.recovery_minutes,
          properties: e.properties,
        },
        ctx,
      );
    }
    return { nodeIds: [...refToId.values()] };
  },

  async listNodes(
    supabase: SB,
    userId: string,
    opts: { type?: EgNodeType; since?: string; limit?: number } = {},
  ) {
    let q = supabase
      .from("eg_nodes" as never)
      .select(
        "id, type, label, normalized_label, intensity, valence, properties, occurred_at, conversation_id",
      )
      .eq("user_id", userId)
      .order("occurred_at", { ascending: false })
      .limit(opts.limit ?? 100);
    if (opts.type) q = q.eq("type", opts.type);
    if (opts.since) q = q.gte("occurred_at", opts.since);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data ?? [];
  },

  async listEdges(
    supabase: SB,
    userId: string,
    opts: { relation?: EgEdgeRelation; since?: string; limit?: number } = {},
  ) {
    let q = supabase
      .from("eg_edges" as never)
      .select(
        "id, source_id, target_id, relation, weight, recovery_minutes, properties, occurred_at",
      )
      .eq("user_id", userId)
      .order("occurred_at", { ascending: false })
      .limit(opts.limit ?? 200);
    if (opts.relation) q = q.eq("relation", opts.relation);
    if (opts.since) q = q.gte("occurred_at", opts.since);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data ?? [];
  },

  async topNodes(supabase: SB, userId: string, type: EgNodeType, sinceDays = 90, limit = 10) {
    const since = new Date(Date.now() - sinceDays * 86400_000).toISOString();
    const { data, error } = await supabase.rpc(
      "eg_top_nodes" as never,
      {
        p_user_id: userId,
        p_type: type,
        p_since: since,
        p_limit: limit,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (
      (data as unknown as Array<{
        normalized_label: string;
        occurrences: number;
        avg_intensity: number | null;
        last_seen: string;
      }>) ?? []
    );
  },

  async avgRecovery(supabase: SB, userId: string, sinceDays = 90) {
    const since = new Date(Date.now() - sinceDays * 86400_000).toISOString();
    const { data, error } = await supabase.rpc(
      "eg_avg_recovery" as never,
      {
        p_user_id: userId,
        p_since: since,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (
      (data as unknown as Array<{
        intervention_label: string;
        sessions: number;
        avg_recovery_minutes: number | null;
      }>) ?? []
    );
  },
};
