import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dbError, supabaseForUser, unauthorized } from "../supabase-for-user";

export default defineTool({
  name: "log_mood_entry",
  title: "Log a mood check-in",
  description: "Record a new mood check-in for the signed-in user. Values 1-10.",
  inputSchema: {
    mood: z.number().int().min(1).max(10).describe("Overall mood 1-10."),
    energy: z.number().int().min(1).max(10).optional(),
    sleep: z.number().int().min(1).max(10).optional().describe("Sleep quality 1-10."),
    stress: z.number().int().min(1).max(10).optional(),
    emotions: z.array(z.string()).optional().describe("Emotion tags, e.g. ['anxious','hopeful']."),
    notes: z.string().max(2000).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const { data, error } = await supabaseForUser(ctx)
      .from("mood_entries")
      .insert({ user_id: ctx.getUserId()!, ...input })
      .select("id, mood, energy, sleep, stress, emotions, notes, created_at")
      .single();
    if (error) return dbError(error.message);
    return {
      content: [{ type: "text", text: `Logged mood entry ${data.id}` }],
      structuredContent: { entry: data },
    };
  },
});
