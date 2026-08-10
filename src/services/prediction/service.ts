import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { predictionRepository } from "./repository";
import type {
  BadDayRow,
  PredictionBundle,
  RecurringStressorRow,
  SeasonalMoodRow,
  SleepCorrelationRow,
  WorkStressRow,
} from "./types";

type SB = SupabaseClient<Database>;

/**
 * Confidence = 1 - e^(-samples/k). k chosen per pattern to reflect the
 * amount of data needed before a signal is considered stable.
 */
function confidenceFromSamples(samples: number, k: number): number {
  if (!samples || samples <= 0) return 0;
  return Number((1 - Math.exp(-samples / k)).toFixed(3));
}

function summarizeBadDays(rows: BadDayRow[]) {
  const totalEntries = rows.reduce((acc, r) => acc + Number(r.entries ?? 0), 0);
  const riskDays = rows.filter((r) => Number(r.entries) >= 3 && (r.bad_day_ratio ?? 0) >= 0.4);
  return {
    rows,
    riskDays,
    confidence: confidenceFromSamples(totalEntries, 30),
  };
}

function summarizeStressors(rows: RecurringStressorRow[]) {
  const total = rows.reduce((acc, r) => acc + Number(r.occurrences ?? 0), 0);
  return {
    rows,
    top: rows.slice(0, 5),
    confidence: confidenceFromSamples(total, 15),
  };
}

function summarizeSeasonal(rows: SeasonalMoodRow[]) {
  const eligible = rows.filter((r) => Number(r.entries) >= 3 && r.avg_mood != null);
  const total = eligible.reduce((acc, r) => acc + Number(r.entries ?? 0), 0);
  const lowestMonth = eligible.reduce<SeasonalMoodRow | null>(
    (best, r) => (best == null || (r.avg_mood ?? 99) < (best.avg_mood ?? 99) ? r : best),
    null,
  );
  const highestMonth = eligible.reduce<SeasonalMoodRow | null>(
    (best, r) => (best == null || (r.avg_mood ?? -1) > (best.avg_mood ?? -1) ? r : best),
    null,
  );
  return {
    rows,
    lowestMonth,
    highestMonth,
    confidence: confidenceFromSamples(total, 60),
  };
}

function summarizeSleep(row: SleepCorrelationRow | null) {
  if (!row) return { row: null, direction: "none" as const, confidence: 0 };
  const corr = row.correlation ?? 0;
  const direction: "positive" | "negative" | "none" =
    Math.abs(corr) < 0.15 ? "none" : corr > 0 ? "positive" : "negative";
  return {
    row,
    direction,
    confidence: confidenceFromSamples(Number(row.paired_days ?? 0), 20),
  };
}

function summarizeWork(rows: WorkStressRow[]) {
  const total = rows.reduce((acc, r) => acc + Number(r.occurrences ?? 0), 0);
  const peakHour = rows.map((r) => r.peak_hour).filter((h): h is number => h != null)[0] ?? null;
  return {
    rows,
    totalOccurrences: total,
    peakHour,
    confidence: confidenceFromSamples(total, 10),
  };
}

export const predictionService = {
  async compute(
    supabase: SB,
    userId: string,
    opts: { windowDays?: number; badDaysThreshold?: number } = {},
  ): Promise<PredictionBundle> {
    const windowDays = opts.windowDays ?? 90;
    const [badDaysRows, stressors, seasonal, sleep, work] = await Promise.all([
      predictionRepository.badDaysByDow(supabase, userId, windowDays, opts.badDaysThreshold ?? 4),
      predictionRepository.recurringStressors(supabase, userId, { windowDays }),
      predictionRepository.seasonalMood(supabase, userId, 365),
      predictionRepository.sleepCorrelation(supabase, userId, Math.max(windowDays, 180)),
      predictionRepository.workStress(supabase, userId, windowDays),
    ]);

    return {
      computedAt: new Date().toISOString(),
      windowDays,
      badDays: summarizeBadDays(badDaysRows),
      recurringStressors: summarizeStressors(stressors),
      seasonalMood: summarizeSeasonal(seasonal),
      sleepCorrelation: summarizeSleep(sleep),
      workStress: summarizeWork(work),
    };
  },

  /** Compute + persist a snapshot per pattern for historical tracking. */
  async computeAndPersist(
    supabase: SB,
    userId: string,
    opts: { windowDays?: number; badDaysThreshold?: number } = {},
  ): Promise<PredictionBundle> {
    const bundle = await this.compute(supabase, userId, opts);
    const windowDays = bundle.windowDays;
    await Promise.all([
      predictionRepository.saveSnapshot(supabase, userId, {
        pattern_type: "recurring_bad_days",
        payload: bundle.badDays,
        confidence: bundle.badDays.confidence,
        sample_size: bundle.badDays.rows.reduce((a, r) => a + Number(r.entries ?? 0), 0),
        window_days: windowDays,
      }),
      predictionRepository.saveSnapshot(supabase, userId, {
        pattern_type: "recurring_stressors",
        payload: bundle.recurringStressors,
        confidence: bundle.recurringStressors.confidence,
        sample_size: bundle.recurringStressors.rows.reduce(
          (a, r) => a + Number(r.occurrences ?? 0),
          0,
        ),
        window_days: windowDays,
      }),
      predictionRepository.saveSnapshot(supabase, userId, {
        pattern_type: "seasonal_mood",
        payload: bundle.seasonalMood,
        confidence: bundle.seasonalMood.confidence,
        sample_size: bundle.seasonalMood.rows.reduce((a, r) => a + Number(r.entries ?? 0), 0),
        window_days: 365,
      }),
      predictionRepository.saveSnapshot(supabase, userId, {
        pattern_type: "sleep_correlation",
        payload: bundle.sleepCorrelation,
        confidence: bundle.sleepCorrelation.confidence,
        sample_size: Number(bundle.sleepCorrelation.row?.paired_days ?? 0),
        window_days: Math.max(windowDays, 180),
      }),
      predictionRepository.saveSnapshot(supabase, userId, {
        pattern_type: "work_stress",
        payload: bundle.workStress,
        confidence: bundle.workStress.confidence,
        sample_size: bundle.workStress.totalOccurrences,
        window_days: windowDays,
      }),
    ]);
    return bundle;
  },

  async recentSnapshots(supabase: SB, userId: string, limit = 50) {
    return predictionRepository.listSnapshots(supabase, userId, limit);
  },

  async removeSnapshot(supabase: SB, userId: string, id: string) {
    return predictionRepository.removeSnapshot(supabase, userId, id);
  },
};

export { predictionRepository } from "./repository";
export * from "./types";
