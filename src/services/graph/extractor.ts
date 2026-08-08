import type { EgExtractionPayload, EgNodeType, EgEdgeRelation } from "./types";

const NODE_TYPES: EgNodeType[] = ["mood", "trigger", "distortion", "behavior", "intervention", "outcome"];
const EDGE_RELATIONS: EgEdgeRelation[] = ["triggered", "led_to", "addressed_by", "resulted_in", "followed_by", "co_occurred", "used_for"];

const SYSTEM = `You extract an emotional knowledge graph from a user's CBT session message.

Return STRICT JSON only, matching:
{
  "nodes": [{"ref": "n1", "type": "mood|trigger|distortion|behavior|intervention|outcome", "label": "short phrase", "intensity": 1-10 or null, "valence": -5 to 5 or null, "properties": {}}],
  "edges": [{"sourceRef": "n1", "targetRef": "n2", "relation": "triggered|led_to|addressed_by|resulted_in|followed_by|co_occurred|used_for", "weight": 0-1, "recovery_minutes": integer or null, "properties": {}}]
}

Guidelines:
- Only extract what is clearly present. Return empty arrays if nothing meaningful.
- Node types:
  * mood: emotional state ("anxious", "sad", "calm")
  * trigger: external/internal event ("work deadline", "argument with partner")
  * distortion: CBT cognitive distortion ("catastrophizing", "all-or-nothing")
  * behavior: what the user did ("avoided call", "went for a walk")
  * intervention: coping/technique ("box breathing", "thought reframing")
  * outcome: result state ("felt relieved", "slept well")
- Edge relations follow: trigger --triggered--> mood, mood --led_to--> behavior, distortion --addressed_by--> intervention, intervention --resulted_in--> outcome (include recovery_minutes when the user states or implies a duration).
- Labels: 1-5 words, lowercase, no punctuation.
- Refs are local ids (n1, n2, ...) only used inside this payload.`;

function coerce(payload: unknown): EgExtractionPayload {
  const empty: EgExtractionPayload = { nodes: [], edges: [] };
  if (!payload || typeof payload !== "object") return empty;
  const p = payload as Record<string, unknown>;
  const nodesRaw = Array.isArray(p.nodes) ? p.nodes : [];
  const edgesRaw = Array.isArray(p.edges) ? p.edges : [];
  const nodes = nodesRaw
    .map((n) => {
      const o = (n ?? {}) as Record<string, unknown>;
      const type = String(o.type ?? "") as EgNodeType;
      const label = String(o.label ?? "").trim();
      const ref = String(o.ref ?? "").trim();
      if (!ref || !label || !NODE_TYPES.includes(type)) return null;
      const intensity = typeof o.intensity === "number" ? Math.max(1, Math.min(10, Math.round(o.intensity))) : null;
      const valence = typeof o.valence === "number" ? Math.max(-5, Math.min(5, Math.round(o.valence))) : null;
      return {
        ref,
        type,
        label,
        intensity,
        valence,
        properties: (o.properties as Record<string, unknown>) ?? {},
      };
    })
    .filter(Boolean) as EgExtractionPayload["nodes"];
  const validRefs = new Set(nodes.map((n) => n.ref));
  const edges = edgesRaw
    .map((e) => {
      const o = (e ?? {}) as Record<string, unknown>;
      const relation = String(o.relation ?? "") as EgEdgeRelation;
      const sourceRef = String(o.sourceRef ?? "").trim();
      const targetRef = String(o.targetRef ?? "").trim();
      if (!EDGE_RELATIONS.includes(relation) || !validRefs.has(sourceRef) || !validRefs.has(targetRef) || sourceRef === targetRef) return null;
      const weight = typeof o.weight === "number" ? Math.max(0, Math.min(1, o.weight)) : 1;
      const recovery_minutes = typeof o.recovery_minutes === "number" && Number.isFinite(o.recovery_minutes) ? Math.max(0, Math.round(o.recovery_minutes)) : null;
      return {
        sourceRef,
        targetRef,
        relation,
        weight,
        recovery_minutes,
        properties: (o.properties as Record<string, unknown>) ?? {},
      };
    })
    .filter(Boolean) as EgExtractionPayload["edges"];
  return { nodes, edges };
}

export async function extractGraph(
  userText: string,
  priorContext: string[] = [],
): Promise<EgExtractionPayload> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { nodes: [], edges: [] };

  const contextBlock = priorContext.length
    ? `Recent conversation (for context only):\n${priorContext.slice(-6).join("\n")}`
    : "";

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      response_format: { type: "json_object" },
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM },
        ...(contextBlock ? [{ role: "system", content: contextBlock }] : []),
        { role: "user", content: userText },
      ],
    }),
  });

  if (!res.ok) return { nodes: [], edges: [] };
  const json = await res.json();
  const content = json.choices?.[0]?.message?.content;
  if (!content) return { nodes: [], edges: [] };
  try {
    return coerce(JSON.parse(content));
  } catch {
    return { nodes: [], edges: [] };
  }
}
