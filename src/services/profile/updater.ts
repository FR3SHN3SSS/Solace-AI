import type { ProfileDelta, ProfileDimension, TraitScore, UserProfileRecord } from "./types";
import { PROFILE_DIMENSIONS } from "./types";

const URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

const SYSTEM = `You continuously evolve a psychological profile of a user based on their messages to a CBT companion.
You will receive the CURRENT profile (JSON) and the LATEST user message plus recent context.
Return ONLY JSON of shape:
{
  "add": {
    "personality": [{"label":"...", "score":0-1, "note":"..."}],
    "communication_style": [...],
    "resilience": [...],
    "stress_patterns": [...],
    "emotional_tendencies": [...],
    "values": [...],
    "recurring_problems": [...]
  },
  "remove": { "<dimension>": ["label to remove", ...] },
  "summary": "1-3 sentence evolving portrait of the user."
}

Rules:
- Only add/remove when the latest message provides real evidence. Empty {} is valid.
- Traits must be short (2-5 words), third-person descriptors. Examples:
  personality: "introverted", "self-critical", "highly analytical"
  communication_style: "prefers direct feedback", "processes by writing"
  resilience: "recovers quickly from setbacks", "struggles with rumination"
  stress_patterns: "work-triggered anxiety", "sunday-night dread"
  emotional_tendencies: "suppresses anger", "highly empathetic"
  values: "family", "autonomy", "creative growth"
  recurring_problems: "avoids difficult conversations", "sleep disruption during stress"
- score is your confidence/strength (0.1 weak → 1.0 strong).
- Only remove a trait if the message clearly contradicts or supersedes it.
- Summary should evolve; keep it under 400 chars.
- Never invent facts. Prefer no update over speculation.`;

interface RawTrait {
  label?: string;
  score?: number;
  note?: string;
}

function coerceTraits(arr: unknown): TraitScore[] {
  if (!Array.isArray(arr)) return [];
  const out: TraitScore[] = [];
  for (const r of arr as RawTrait[]) {
    const label = (r?.label ?? "").toString().trim();
    if (!label || label.length > 80) continue;
    const trait: TraitScore = { label };
    if (typeof r.score === "number") trait.score = Math.max(0, Math.min(1, r.score));
    if (typeof r.note === "string" && r.note.trim()) trait.note = r.note.trim().slice(0, 240);
    out.push(trait);
  }
  return out.slice(0, 6);
}

function coerceDelta(raw: unknown): ProfileDelta {
  const r = (raw ?? {}) as Record<string, unknown>;
  const add: ProfileDelta["add"] = {};
  const remove: ProfileDelta["remove"] = {};
  const rawAdd = (r.add ?? {}) as Record<string, unknown>;
  const rawRemove = (r.remove ?? {}) as Record<string, unknown>;
  for (const dim of PROFILE_DIMENSIONS) {
    const a = coerceTraits(rawAdd[dim]);
    if (a.length) add[dim] = a;
    const rem = rawRemove[dim];
    if (Array.isArray(rem)) {
      const labels = rem.filter((x): x is string => typeof x === "string").slice(0, 6);
      if (labels.length) remove[dim] = labels;
    }
  }
  const summary = typeof r.summary === "string" ? r.summary.trim().slice(0, 500) : undefined;
  return { add, remove, summary };
}

export async function computeProfileDelta(
  profile: UserProfileRecord,
  userMessage: string,
  recentContext: string[] = [],
): Promise<ProfileDelta> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) return {};
  const trimmed = userMessage.trim();
  if (trimmed.length < 12) return {};

  const currentJson = JSON.stringify(
    Object.fromEntries(PROFILE_DIMENSIONS.map((d) => [d, profile[d]])),
  );

  const ctx = recentContext.length
    ? `Recent context:\n${recentContext.slice(-6).join("\n")}\n\n`
    : "";

  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `CURRENT profile:\n${currentJson}\n\nCurrent summary: ${profile.summary ?? "(none)"}\n\n${ctx}LATEST user message:\n${trimmed}`,
        },
      ],
    }),
  });
  if (!res.ok) return {};

  try {
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) return {};
    return coerceDelta(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** Merge a delta into current dims. Dedup by lowercased label, keep max score. */
export function applyDelta(
  profile: UserProfileRecord,
  delta: ProfileDelta,
): { dims: Record<ProfileDimension, TraitScore[]>; changed: boolean } {
  const dims = {} as Record<ProfileDimension, TraitScore[]>;
  let changed = false;
  const MAX_PER_DIM = 15;

  for (const dim of PROFILE_DIMENSIONS) {
    const current = [...profile[dim]];
    const map = new Map<string, TraitScore>();
    for (const t of current) map.set(t.label.toLowerCase(), t);

    const toRemove = new Set((delta.remove?.[dim] ?? []).map((l) => l.toLowerCase()));
    for (const key of toRemove) {
      if (map.delete(key)) changed = true;
    }

    for (const t of delta.add?.[dim] ?? []) {
      const key = t.label.toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, t);
        changed = true;
      } else {
        const merged: TraitScore = {
          label: existing.label,
          score: Math.max(existing.score ?? 0.5, t.score ?? 0.5),
          note: t.note ?? existing.note,
        };
        if (JSON.stringify(merged) !== JSON.stringify(existing)) changed = true;
        map.set(key, merged);
      }
    }

    // Keep highest-score traits if over cap
    const arr = Array.from(map.values()).sort(
      (a, b) => (b.score ?? 0.5) - (a.score ?? 0.5),
    );
    dims[dim] = arr.slice(0, MAX_PER_DIM);
  }

  if (delta.summary && delta.summary !== profile.summary) changed = true;

  return { dims, changed };
}
