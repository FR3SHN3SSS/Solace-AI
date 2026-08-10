import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type {
  BadDayRow,
  PredictionPatternType,
  PredictionSnapshotRow,
  RecurringStressorRow,
  SeasonalMoodRow,
  SleepCorrelationRow,
  WorkStressRow,
} from "./types";

type SB = SupabaseClient<Database>;

function sinceIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

type LooseSnapshotTable = {
  insert: (r: unknown) => {
    select: (s: string) => {
      single: () => Promise<{ data: unknown; error: { message: string } | null }>;
    };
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
  delete: () => {
    eq: (
      c: string,
      v: unknown,
    ) => { eq: (c: string, v: unknown) => Promise<{ error: { message: string } | null }> };
  };
};

export const predictionRepository = {
  async badDaysByDow(
    supabase: SB,
    userId: string,
    windowDays = 90,
    badThreshold = 4,
  ): Promise<BadDayRow[]> {
    const { data, error } = await supabase.rpc(
      "predict_bad_days_by_dow" as never,
      {
        p_user_id: userId,
        p_since: sinceIso(windowDays),
        p_bad_threshold: badThreshold,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (data as unknown as BadDayRow[]) ?? [];
  },

  async recurringStressors(
    supabase: SB,
    userId: string,
    opts: { windowDays?: number; minOccurrences?: number; limit?: number } = {},
  ): Promise<RecurringStressorRow[]> {
    const { data, error } = await supabase.rpc(
      "predict_recurring_stressors" as never,
      {
        p_user_id: userId,
        p_since: sinceIso(opts.windowDays ?? 90),
        p_min_occurrences: opts.minOccurrences ?? 2,
        p_limit: opts.limit ?? 15,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (data as unknown as RecurringStressorRow[]) ?? [];
  },

  async seasonalMood(supabase: SB, userId: string, windowDays = 365): Promise<SeasonalMoodRow[]> {
    const { data, error } = await supabase.rpc(
      "predict_seasonal_mood" as never,
      {
        p_user_id: userId,
        p_since: sinceIso(windowDays),
      } as never,
    );
    if (error) throw new Error(error.message);
    return (data as unknown as SeasonalMoodRow[]) ?? [];
  },

  async sleepCorrelation(
    supabase: SB,
    userId: string,
    windowDays = 180,
  ): Promise<SleepCorrelationRow | null> {
    const { data, error } = await supabase.rpc(
      "predict_sleep_mood_correlation" as never,
      {
        p_user_id: userId,
        p_since: sinceIso(windowDays),
      } as never,
    );
    if (error) throw new Error(error.message);
    const rows = (data as unknown as SleepCorrelationRow[]) ?? [];
    return rows[0] ?? null;
  },

  async workStress(supabase: SB, userId: string, windowDays = 90): Promise<WorkStressRow[]> {
    const { data, error } = await supabase.rpc(
      "predict_work_stress" as never,
      {
        p_user_id: userId,
        p_since: sinceIso(windowDays),
      } as never,
    );
    if (error) throw new Error(error.message);
    return (data as unknown as WorkStressRow[]) ?? [];
  },

  async saveSnapshot(
    supabase: SB,
    userId: string,
    input: {
      pattern_type: PredictionPatternType;
      payload: unknown;
      confidence?: number | null;
      sample_size?: number | null;
      window_days?: number | null;
    },
  ): Promise<PredictionSnapshotRow> {
    const table = supabase.from("prediction_snapshots" as never) as unknown as LooseSnapshotTable;
    const { data, error } = await table
      .insert({
        user_id: userId,
        pattern_type: input.pattern_type,
        payload: input.payload ?? {},
        confidence: input.confidence ?? null,
        sample_size: input.sample_size ?? null,
        window_days: input.window_days ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as PredictionSnapshotRow;
  },

  async listSnapshots(supabase: SB, userId: string, limit = 50): Promise<PredictionSnapshotRow[]> {
    const table = supabase.from("prediction_snapshots" as never) as unknown as LooseSnapshotTable;
    const { data, error } = await table
      .select("*")
      .eq("user_id", userId)
      .order("computed_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data as PredictionSnapshotRow[]) ?? [];
  },

  async removeSnapshot(supabase: SB, userId: string, id: string): Promise<void> {
    const table = supabase.from("prediction_snapshots" as never) as unknown as LooseSnapshotTable;
    const { error } = await table.delete().eq("id", id).eq("user_id", userId);
    if (error) throw new Error(error.message);
  },
};
