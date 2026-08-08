export interface TraitScore {
  label: string;
  score?: number; // 0-1 confidence/strength
  note?: string;
}

export interface ProfileDimensions {
  personality: TraitScore[];
  communication_style: TraitScore[];
  resilience: TraitScore[];
  stress_patterns: TraitScore[];
  emotional_tendencies: TraitScore[];
  values: TraitScore[];
  recurring_problems: TraitScore[];
}

export const PROFILE_DIMENSIONS = [
  "personality",
  "communication_style",
  "resilience",
  "stress_patterns",
  "emotional_tendencies",
  "values",
  "recurring_problems",
] as const;

export type ProfileDimension = (typeof PROFILE_DIMENSIONS)[number];

export interface UserProfileRecord extends ProfileDimensions {
  user_id: string;
  summary: string | null;
  version: number;
  update_count: number;
  last_updated_at: string;
}

export interface ProfileDelta {
  add?: Partial<Record<ProfileDimension, TraitScore[]>>;
  remove?: Partial<Record<ProfileDimension, string[]>>; // labels to remove
  summary?: string;
}
