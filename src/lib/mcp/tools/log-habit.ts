import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dbError, supabaseForUser, unauthorized } from "../supabase-for-user";

export default defineTool({
  name: "log_habit",
  title: "Log a habit completion",
  description:
    "Mark a habit as completed on a given date (defaults to today) for the signed-in user.",
  inputSchema: {
    habit_id: z.string().uuid().describe("Habit ID from list_habits."),
    logged_on: z.string().optional().describe("YYYY-MM-DD; defaults to today."),
  },
  annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ habit_id, logged_on }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const date = logged_on ?? new Date().toISOString().slice(0, 10);
    const { data, error } = await supabaseForUser(ctx)
      .from("habit_logs")
      .insert({ user_id: ctx.getUserId()!, habit_id, logged_on: date })
      .select("id, habit_id, logged_on, created_at")
      .single();
    if (error) return dbError(error.message);
    return {
      content: [{ type: "text", text: `Logged habit ${habit_id} on ${date}` }],
      structuredContent: { log: data },
    };
  },
});
