// Direct Google Gemini client. Server-side only.
// Reads process.env.GEMINI_API_KEY inside each call.

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export const DEFAULT_CHAT_MODEL = "google/gemini-2.5-flash";
export const DEFAULT_EMBED_MODEL = "google/gemini-embedding-2";

export interface ChatMessage {
  role: string;
  content: string;
}

export interface ChatOptions {
  model?: string;
  temperature?: number;
  responseFormat?: "json_object";
}

export class AiGatewayError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function friendlyError(status: number, text: string): Error {
  if (status === 429)
    return new AiGatewayError("Rate limit reached. Please try again in a moment.", status);
  if (status === 403)
    return new AiGatewayError(
      "AI request was rejected. Check your Gemini API key and quota.",
      status,
    );
  return new AiGatewayError(`AI request failed: ${text.slice(0, 200)}`, status);
}

// DEFAULT_CHAT_MODEL/DEFAULT_EMBED_MODEL use a "google/" provider prefix for
// readability; Gemini's REST path wants the bare model id.
function modelPath(model: string): string {
  return model.includes("/") ? model.slice(model.indexOf("/") + 1) : model;
}

interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

// Gemini has no "system" role: system messages are pulled into a top-level
// systemInstruction, everything else maps user->user, assistant->model.
function toGeminiRequest(messages: ChatMessage[]): {
  contents: GeminiContent[];
  systemInstruction?: { parts: { text: string }[] };
} {
  const systemLines: string[] = [];
  const contents: GeminiContent[] = [];
  for (const m of messages) {
    if (m.role === "system") {
      systemLines.push(m.content);
      continue;
    }
    contents.push({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    });
  }
  return {
    contents,
    ...(systemLines.length
      ? { systemInstruction: { parts: [{ text: systemLines.join("\n\n") }] } }
      : {}),
  };
}

async function callGemini(messages: ChatMessage[], opts: ChatOptions = {}): Promise<Response> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Missing GEMINI_API_KEY");

  const { contents, systemInstruction } = toGeminiRequest(messages);
  const generationConfig: Record<string, unknown> = {};
  if (opts.temperature !== undefined) generationConfig.temperature = opts.temperature;
  if (opts.responseFormat === "json_object") generationConfig.responseMimeType = "application/json";

  const body: Record<string, unknown> = { contents };
  if (systemInstruction) body.systemInstruction = systemInstruction;
  if (Object.keys(generationConfig).length) body.generationConfig = generationConfig;

  const model = modelPath(opts.model ?? DEFAULT_CHAT_MODEL);
  return fetch(`${GEMINI_BASE_URL}/models/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify(body),
  });
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

function extractText(json: GeminiGenerateContentResponse): string {
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p) => p.text ?? "").join("");
}

/** Chat completion returning the assistant text content, with friendly errors. */
export async function chatText(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const res = await callGemini(messages, opts);
  if (!res.ok) throw friendlyError(res.status, await res.text());
  const json = (await res.json()) as GeminiGenerateContentResponse;
  return extractText(json);
}

/**
 * Chat completion returning parsed JSON. Non-fatal: returns null when the
 * gateway is unavailable or the response can't be parsed.
 */
export async function chatJson<T>(
  messages: ChatMessage[],
  opts: ChatOptions = {},
): Promise<T | null> {
  try {
    const res = await callGemini(messages, { ...opts, responseFormat: "json_object" });
    if (!res.ok) return null;
    const json = (await res.json()) as GeminiGenerateContentResponse;
    const raw = extractText(json);
    if (!raw) return null;
    const cleaned = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/** Embed a single string. Returns null on missing key / request failure. */
export async function embed(input: string, model = DEFAULT_EMBED_MODEL): Promise<number[] | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const text = input.trim().slice(0, 6000);
  if (!text) return null;
  const res = await fetch(`${GEMINI_BASE_URL}/models/${modelPath(model)}:embedContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify({ content: { parts: [{ text }] } }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { embedding?: { values?: number[] } };
  return json.embedding?.values ?? null;
}
