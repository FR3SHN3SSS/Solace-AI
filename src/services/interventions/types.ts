export interface InterventionLogInput {
  intervention_label: string;
  category?: string | null;
  context?: string | null;
  trigger_label?: string | null;
  mood_before?: number | null;
  stress_before?: number | null;
  energy_before?: number | null;
  emotions_before?: string[];
  mood_after?: number | null;
  stress_after?: number | null;
  energy_after?: number | null;
  emotions_after?: string[];
  recovery_minutes?: number | null;
  effectiveness_score?: number | null;
  notes?: string | null;
  conversation_id?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
  started_at?: string;
  completed_at?: string | null;
}

export interface InterventionLogRow extends InterventionLogInput {
  id: string;
  user_id: string;
  normalized_label: string;
  created_at: string;
  updated_at: string;
}

export interface InterventionRanking {
  normalized_label: string;
  intervention_label: string;
  category: string | null;
  sessions: number;
  avg_effectiveness: number | null;
  avg_mood_delta: number | null;
  avg_stress_delta: number | null;
  avg_energy_delta: number | null;
  avg_recovery_minutes: number | null;
  last_used: string | null;
  rank_score: number | null;
}

export interface InterventionByTrigger {
  trigger_label: string;
  normalized_label: string;
  sessions: number;
  avg_effectiveness: number | null;
  avg_mood_delta: number | null;
  avg_recovery_minutes: number | null;
}

export function normalizeInterventionLabel(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, " ")
    .slice(0, 120);
}
