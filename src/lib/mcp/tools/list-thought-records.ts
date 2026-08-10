import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dbError, supabaseForUser, unauthorized } from "../supabase-for-user";

export default defineTool({
  name: "list_thought_records",
  title: "List CBT thought records",
  description:
    "List the signed-in user's CBT thought records (situation, automatic thought, evidence, reframe), newest first.",
  inputSchema: {
    limit: z.number().int().min(1).max(100).optional(),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const { data, error } = await supabaseForUser(ctx)
      .from("thought_records")
      .select(
        "id, situation, automatic_thought, emotion, emotion_intensity, evidence_for, evidence_against, alternative_thought, new_emotion, new_intensity, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(limit ?? 20);
    if (error) return dbError(error.message);
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { records: data ?? [] },
    };
  },
});
