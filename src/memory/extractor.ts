import { chatJson } from "@/ai/gateway";
import { MEMORY_CATEGORIES, type ExtractedMemory, type MemoryCategory } from "./types";

const SYSTEM = `You extract long-term memories from a user's message to a CBT companion.
Return ONLY JSON of shape: {"memories":[{"category":"...","content":"...","importance":1-5}]}
Rules:
- Only extract durable facts about the user worth remembering across sessions.
- Do NOT extract transient feelings or one-off statements.
- content must be a concise third-person statement (e.g. "User works night shifts as a nurse").
- importance: 1 trivial, 3 useful, 5 highly defining.
- Categories (choose exactly one per memory):
  life_event: significant past/current events (loss, move, illness, milestones).
  goal: things the user wants to achieve or change.
  relationship: people who matter, roles, dynamics.
  routine: recurring behaviors, schedules, work/sleep patterns.
  trigger: situations/stimuli that provoke distress.
  coping_strategy: what has helped or hurt the user in the past.
  preference: how the user likes to be supported, tone, communication style.
- If nothing is worth remembering, return {"memories":[]}.
- Max 5 memories.`;

interface RawExtracted {
  category?: string;
  content?: string;
  importance?: number;
}

function coerce(list: RawExtracted[]): ExtractedMemory[] {
  const out: ExtractedMemory[] = [];
  for (const m of list) {
    const cat = m.category as MemoryCategory | undefined;
    if (!cat || !MEMORY_CATEGORIES.includes(cat)) continue;
    const content = (m.content ?? "").trim();
    if (content.length < 4 || content.length > 400) continue;
    const importance = Math.min(5, Math.max(1, Math.round(Number(m.importance ?? 3))));
    out.push({ category: cat, content, importance });
  }
  return out.slice(0, 5);
}

export async function extractMemoriesFromMessage(
  userMessage: string,
  recentContext: string[] = [],
): Promise<ExtractedMemory[]> {
  const trimmed = userMessage.trim();
  if (trimmed.length < 12) return [];

  const contextBlock = recentContext.length
    ? `Recent conversation (for context, do not extract from):\n${recentContext.slice(-4).join("\n")}\n\n`
    : "";

  const parsed = await chatJson<{ memories?: RawExtracted[] }>(
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: `${contextBlock}Latest user message:\n${trimmed}` },
    ],
    { temperature: 0.1 },
  );
  if (!parsed) return [];

  return coerce(parsed.memories ?? []);
}
