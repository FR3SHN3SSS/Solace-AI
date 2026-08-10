import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dbError, supabaseForUser, unauthorized } from "../supabase-for-user";

export default defineTool({
  name: "list_journal_entries",
  title: "List journal entries",
  description:
    "List the signed-in user's journal entries (title, content, themes, detected mood), newest first.",
  inputSchema: {
    limit: z.number().int().min(1).max(100).optional(),
    search: z.string().optional().describe("Optional substring to filter title/content."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, search }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    let q = supabaseForUser(ctx)
      .from("journal_entries")
      .select("id, title, content, themes, detected_mood, created_at, updated_at")
      .order("created_at", { ascending: false })
      .limit(limit ?? 20);
    if (search) q = q.or(`title.ilike.%${search}%,content.ilike.%${search}%`);
    const { data, error } = await q;
    if (error) return dbError(error.message);
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { entries: data ?? [] },
    };
  },
});
