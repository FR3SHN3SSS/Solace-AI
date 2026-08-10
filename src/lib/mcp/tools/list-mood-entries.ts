import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dbError, supabaseForUser, unauthorized } from "../supabase-for-user";

export default defineTool({
  name: "list_mood_entries",
  title: "List mood entries",
  description:
    "List the signed-in user's recent mood check-ins (mood, energy, sleep, stress 1-10, emotions, notes), newest first.",
  inputSchema: {
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .optional()
      .describe("Max entries to return (default 20)."),
    since: z
      .string()
      .optional()
      .describe("Optional ISO date/time; only entries created at or after this are returned."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, since }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    let q = supabaseForUser(ctx)
      .from("mood_entries")
      .select("id, mood, energy, sleep, stress, emotions, notes, created_at")
      .order("created_at", { ascending: false })
      .limit(limit ?? 20);
    if (since) q = q.gte("created_at", since);
    const { data, error } = await q;
    if (error) return dbError(error.message);
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { entries: data ?? [] },
    };
  },
});
