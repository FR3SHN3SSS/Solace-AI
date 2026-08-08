export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [k: string]: JsonValue };

export type PredictionPatternType =
  | "recurring_bad_days"
  | "recurring_stressors"
  | "seasonal_mood"
  | "sleep_correlation"
  | "work_stress";

export interface BadDayRow {
  dow: number; // 0=Sun..6=Sat
  entries: number;
  avg_mood: number | null;
  avg_stress: number | null;
  bad_day_count: number;
  bad_day_ratio: number | null;
}

export interface RecurringStressorRow {
  normalized_label: string;
  source: string;
  occurrences: number;
  avg_intensity: number | null;
  last_seen: string | null;
}

export interface SeasonalMoodRow {
  month: number; // 1..12
  entries: number;
  avg_mood: number | null;
  avg_energy: number | null;
  avg_stress: number | null;
  avg_sleep: number | null;
}

export interface SleepCorrelationRow {
  paired_days: number;
  correlation: number | null;
  avg_mood_low_sleep: number | null;
  avg_mood_high_sleep: number | null;
}

export interface WorkStressRow {
  source: string;
  occurrences: number;
  avg_stress: number | null;
  peak_hour: number | null;
  last_seen: string | null;
}

export interface PredictionSnapshotRow {
  id: string;
  user_id: string;
  pattern_type: PredictionPatternType;
  payload: JsonValue;
  confidence: number | null;
  sample_size: number | null;
  window_days: number | null;
  computed_at: string;
  created_at: string;
  updated_at: string;
}

export interface PredictionBundle {
  computedAt: string;
  windowDays: number;
  badDays: {
    rows: BadDayRow[];
    riskDays: BadDayRow[]; // dow with bad_day_ratio >= 0.4 & entries >= 3
    confidence: number;
  };
  recurringStressors: {
    rows: RecurringStressorRow[];
    top: RecurringStressorRow[];
    confidence: number;
  };
  seasonalMood: {
    rows: SeasonalMoodRow[];
    lowestMonth: SeasonalMoodRow | null;
    highestMonth: SeasonalMoodRow | null;
    confidence: number;
  };
  sleepCorrelation: {
    row: SleepCorrelationRow | null;
    direction: "positive" | "negative" | "none";
    confidence: number;
  };
  workStress: {
    rows: WorkStressRow[];
    totalOccurrences: number;
    peakHour: number | null;
    confidence: number;
  };
}
