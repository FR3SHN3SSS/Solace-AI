import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { ProfileDimension, TraitScore, UserProfileRecord } from "./types";
import { PROFILE_DIMENSIONS } from "./types";

type DB = SupabaseClient<Database>;

function emptyProfile(userId: string): UserProfileRecord {
  return {
    user_id: userId,
    personality: [],
    communication_style: [],
    resilience: [],
    stress_patterns: [],
    emotional_tendencies: [],
    values: [],
    recurring_problems: [],
    summary: null,
    version: 0,
    update_count: 0,
    last_updated_at: new Date().toISOString(),
  };
}

function coerce(row: Record<string, unknown> | null, userId: string): UserProfileRecord {
  if (!row) return emptyProfile(userId);
  const out = emptyProfile(userId);
  for (const dim of PROFILE_DIMENSIONS) {
    const raw = row[dim];
    if (Array.isArray(raw)) {
      out[dim] = raw.filter(
        (t): t is TraitScore => !!t && typeof (t as TraitScore).label === "string",
      );
    } else if (raw && typeof raw === "object") {
      // legacy shape - flatten
      out[dim] = Object.entries(raw as Record<string, unknown>).map(([label, v]) => ({
        label,
        note: typeof v === "string" ? v : undefined,
      }));
    }
  }
  out.summary = (row.summary as string) ?? null;
  out.version = (row.version as number) ?? 0;
  out.update_count = (row.update_count as number) ?? 0;
  out.last_updated_at = (row.last_updated_at as string) ?? out.last_updated_at;
  return out;
}

export const profileRepository = {
  async get(db: DB, userId: string): Promise<UserProfileRecord> {
    const { data } = await (db as unknown as SupabaseClient)
      .from("user_profile_insights")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    return coerce(data as Record<string, unknown> | null, userId);
  },

  async save(
    db: DB,
    userId: string,
    dims: Record<ProfileDimension, TraitScore[]>,
    summary: string | null,
    prevVersion: number,
    prevCount: number,
  ): Promise<UserProfileRecord> {
    const payload = {
      user_id: userId,
      ...dims,
      summary,
      version: prevVersion + 1,
      update_count: prevCount + 1,
      last_updated_at: new Date().toISOString(),
    };
    const { data, error } = await (db as unknown as SupabaseClient)
      .from("user_profile_insights")
      .upsert(payload, { onConflict: "user_id" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return coerce(data as Record<string, unknown>, userId);
  },
};
