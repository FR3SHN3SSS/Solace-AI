import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  type InterventionByTrigger,
  type InterventionLogInput,
  type InterventionLogRow,
  type InterventionRanking,
  normalizeInterventionLabel,
} from "./types";

type SB = SupabaseClient<Database>;

// The intervention_logs table is not yet in generated types; use loose casts.
type LooseTable = {
  insert: (r: unknown) => {
    select: (s: string) => {
      single: () => Promise<{ data: unknown; error: { message: string } | null }>;
    };
  };
  update: (r: unknown) => {
    eq: (
      c: string,
      v: unknown,
    ) => {
      eq: (
        c: string,
        v: unknown,
      ) => {
        select: (s: string) => {
          single: () => Promise<{ data: unknown; error: { message: string } | null }>;
        };
      };
    };
  };
  delete: () => {
    eq: (
      c: string,
      v: unknown,
    ) => { eq: (c: string, v: unknown) => Promise<{ error: { message: string } | null }> };
  };
  select: (s: string) => {
    eq: (
      c: string,
      v: unknown,
    ) => {
      order: (
        col: string,
        o: { ascending: boolean },
      ) => {
        limit: (n: number) => Promise<{ data: unknown; error: { message: string } | null }>;
      };
    };
  };
};

export const interventionRepository = {
  async create(
    supabase: SB,
    userId: string,
    input: InterventionLogInput,
  ): Promise<InterventionLogRow> {
    const row = {
      user_id: userId,
      intervention_label: input.intervention_label,
      normalized_label: normalizeInterventionLabel(input.intervention_label),
      category: input.category ?? null,
      context: input.context ?? null,
      trigger_label: input.trigger_label ?? null,
      mood_before: input.mood_before ?? null,
      stress_before: input.stress_before ?? null,
      energy_before: input.energy_before ?? null,
      emotions_before: input.emotions_before ?? [],
      mood_after: input.mood_after ?? null,
      stress_after: input.stress_after ?? null,
      energy_after: input.energy_after ?? null,
      emotions_after: input.emotions_after ?? [],
      recovery_minutes: input.recovery_minutes ?? null,
      effectiveness_score: input.effectiveness_score ?? null,
      notes: input.notes ?? null,
      conversation_id: input.conversation_id ?? null,
      metadata: input.metadata ?? {},
      started_at: input.started_at ?? new Date().toISOString(),
      completed_at: input.completed_at ?? null,
    };
    const table = supabase.from("intervention_logs" as never) as unknown as LooseTable;
    const { data, error } = await table.insert(row).select("*").single();
    if (error) throw new Error(error.message);
    return data as InterventionLogRow;
  },

  async update(
    supabase: SB,
    userId: string,
    id: string,
    patch: Partial<InterventionLogInput>,
  ): Promise<InterventionLogRow> {
    const row: Record<string, unknown> = { ...patch };
    if (patch.intervention_label)
      row.normalized_label = normalizeInterventionLabel(patch.intervention_label);
    const table = supabase.from("intervention_logs" as never) as unknown as LooseTable;
    const { data, error } = await table
      .update(row)
      .eq("id", id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as InterventionLogRow;
  },

  async remove(supabase: SB, userId: string, id: string) {
    const table = supabase.from("intervention_logs" as never) as unknown as LooseTable;
    const { error } = await table.delete().eq("id", id).eq("user_id", userId);
    if (error) throw new Error(error.message);
  },

  async list(supabase: SB, userId: string, limit = 100): Promise<InterventionLogRow[]> {
    const table = supabase.from("intervention_logs" as never) as unknown as LooseTable;
    const { data, error } = await table
      .select("*")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data as InterventionLogRow[]) ?? [];
  },

  async ranking(
    supabase: SB,
    userId: string,
    opts: { sinceDays?: number; minSessions?: number; limit?: number } = {},
  ): Promise<InterventionRanking[]> {
    const since = new Date(Date.now() - (opts.sinceDays ?? 90) * 86400_000).toISOString();
    const { data, error } = await supabase.rpc(
      "intervention_effectiveness" as never,
      {
        p_user_id: userId,
        p_since: since,
        p_min_sessions: opts.minSessions ?? 1,
        p_limit: opts.limit ?? 25,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (data as unknown as InterventionRanking[]) ?? [];
  },

  async rankingByTrigger(
    supabase: SB,
    userId: string,
    opts: { sinceDays?: number; minSessions?: number } = {},
  ): Promise<InterventionByTrigger[]> {
    const since = new Date(Date.now() - (opts.sinceDays ?? 90) * 86400_000).toISOString();
    const { data, error } = await supabase.rpc(
      "intervention_effectiveness_by_trigger" as never,
      {
        p_user_id: userId,
        p_since: since,
        p_min_sessions: opts.minSessions ?? 1,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (data as unknown as InterventionByTrigger[]) ?? [];
  },
};
