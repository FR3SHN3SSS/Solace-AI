const CRISIS_KEYWORDS = [
  "suicide",
  "kill myself",
  "end my life",
  "want to die",
  "hurt myself",
  "self harm",
  "self-harm",
];

export function detectCrisis(text: string): boolean {
  const lower = text.toLowerCase();
  return CRISIS_KEYWORDS.some((k) => lower.includes(k));
}

export const CRISIS_SYSTEM_NOTE =
  "The user's message contains potential crisis language. Respond with warmth, prioritize safety, share crisis resources (988 in US, Samaritans 116 123 in UK/EU, or local emergency services), and encourage contacting a trusted person or professional. Do not proceed with normal CBT exercises.";
