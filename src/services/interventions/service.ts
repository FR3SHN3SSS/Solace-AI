import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { interventionRepository } from "./repository";
import type { InterventionLogInput } from "./types";

type SB = SupabaseClient<Database>;

function computeEffectiveness(input: Partial<InterventionLogInput>): number | null {
  if (input.effectiveness_score != null) return input.effectiveness_score;
  const moodDelta =
    input.mood_after != null && input.mood_before != null
      ? input.mood_after - input.mood_before
      : 0;
  const stressDelta =
    input.stress_after != null && input.stress_before != null
      ? input.stress_after - input.stress_before
      : 0;
  const energyDelta =
    input.energy_after != null && input.energy_before != null
      ? input.energy_after - input.energy_before
      : 0;
  if (moodDelta === 0 && stressDelta === 0 && energyDelta === 0) return null;
  // Map deltas (roughly -9..+9 each) into a 0..10 score centered at 5.
  const raw = 5 + moodDelta * 0.6 - stressDelta * 0.6 + energyDelta * 0.3;
  return Math.max(0, Math.min(10, Math.round(raw)));
}

export const interventionService = {
  async log(supabase: SB, userId: string, input: InterventionLogInput) {
    return interventionRepository.create(supabase, userId, {
      ...input,
      effectiveness_score: computeEffectiveness(input),
      completed_at:
        input.completed_at ??
        (input.mood_after != null || input.stress_after != null || input.energy_after != null
          ? new Date().toISOString()
          : null),
    });
  },

  async update(supabase: SB, userId: string, id: string, patch: Partial<InterventionLogInput>) {
    const merged = { ...patch };
    if (
      patch.effectiveness_score == null &&
      (patch.mood_after != null ||
        patch.stress_after != null ||
        patch.energy_after != null ||
        patch.mood_before != null)
    ) {
      merged.effectiveness_score = computeEffectiveness(patch);
    }
    return interventionRepository.update(supabase, userId, id, merged);
  },

  async remove(supabase: SB, userId: string, id: string) {
    return interventionRepository.remove(supabase, userId, id);
  },

  async recent(supabase: SB, userId: string, limit = 50) {
    return interventionRepository.list(supabase, userId, limit);
  },

  async analytics(supabase: SB, userId: string, sinceDays = 90) {
    const [ranking, byTrigger] = await Promise.all([
      interventionRepository.ranking(supabase, userId, { sinceDays, minSessions: 1, limit: 25 }),
      interventionRepository.rankingByTrigger(supabase, userId, { sinceDays, minSessions: 1 }),
    ]);
    const topRecommendations = ranking.slice(0, 5).map((r) => ({
      label: r.intervention_label,
      normalized: r.normalized_label,
      sessions: r.sessions,
      avgEffectiveness: r.avg_effectiveness,
      avgRecoveryMinutes: r.avg_recovery_minutes,
    }));
    return { ranking, byTrigger, topRecommendations };
  },
};

export { interventionRepository } from "./repository";
export * from "./types";
