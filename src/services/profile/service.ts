import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { profileRepository } from "./repository";
import { applyDelta, computeProfileDelta } from "./updater";
import { PROFILE_DIMENSIONS, type UserProfileRecord } from "./types";

type DB = SupabaseClient<Database>;

function formatDim(
  label: string,
  traits: UserProfileRecord[keyof UserProfileRecord],
): string | null {
  if (!Array.isArray(traits) || traits.length === 0) return null;
  const items = traits
    .slice(0, 6)
    .map((t) => (t.note ? `${t.label} (${t.note})` : t.label))
    .join("; ");
  return `- ${label}: ${items}`;
}

export const profileService = {
  async get(db: DB, userId: string) {
    return profileRepository.get(db, userId);
  },

  /** Format a compact system-message block for injection into every AI request. */
  async buildSystemBlock(db: DB, userId: string): Promise<string | null> {
    const p = await profileRepository.get(db, userId).catch(() => null);
    if (!p) return null;
    const lines: string[] = [];
    if (p.summary) lines.push(`Portrait: ${p.summary}`);
    const dimLabels: Record<string, string> = {
      personality: "Personality",
      communication_style: "Communication style",
      resilience: "Resilience",
      stress_patterns: "Stress patterns",
      emotional_tendencies: "Emotional tendencies",
      values: "Values",
      recurring_problems: "Recurring problems",
    };
    for (const dim of PROFILE_DIMENSIONS) {
      const line = formatDim(dimLabels[dim], p[dim]);
      if (line) lines.push(line);
    }
    if (lines.length === 0) return null;
    return `Evolving user profile (use to personalize tone, examples, and pacing; never quote verbatim):\n${lines.join("\n")}`;
  },

  /** Evolve the profile from the latest user message. Best-effort, never throws. */
  async evolve(
    db: DB,
    userId: string,
    userMessage: string,
    recentContext: string[] = [],
  ): Promise<void> {
    try {
      const current = await profileRepository.get(db, userId);
      const delta = await computeProfileDelta(current, userMessage, recentContext);
      const { dims, changed } = applyDelta(current, delta);
      if (!changed && !delta.summary) return;
      await profileRepository.save(
        db,
        userId,
        dims,
        delta.summary ?? current.summary,
        current.version,
        current.update_count,
      );
    } catch {
      // best-effort
    }
  },
};
