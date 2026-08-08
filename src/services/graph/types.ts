export type EgNodeType =
  | "mood"
  | "trigger"
  | "distortion"
  | "behavior"
  | "intervention"
  | "outcome";

export type EgEdgeRelation =
  | "triggered"
  | "led_to"
  | "addressed_by"
  | "resulted_in"
  | "followed_by"
  | "co_occurred"
  | "used_for";

export interface EgNodeInput {
  type: EgNodeType;
  label: string;
  intensity?: number | null;
  valence?: number | null;
  properties?: Record<string, unknown>;
  occurred_at?: string;
}

export interface EgEdgeInput {
  sourceRef: string; // temporary id used within an extraction payload
  targetRef: string;
  relation: EgEdgeRelation;
  weight?: number;
  recovery_minutes?: number | null;
  properties?: Record<string, unknown>;
}

export interface EgExtractionPayload {
  nodes: (EgNodeInput & { ref: string })[];
  edges: EgEdgeInput[];
}

export interface EgContext {
  conversationId?: string | null;
  messageId?: string | null;
  occurredAt?: string;
}

export function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, " ")
    .slice(0, 120);
}
