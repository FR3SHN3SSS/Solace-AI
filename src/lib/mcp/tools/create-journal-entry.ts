import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dbError, supabaseForUser, unauthorized } from "../supabase-for-user";

export default defineTool({
  name: "create_journal_entry",
  title: "Create a journal entry",
  description: "Create a new journal entry for the signed-in user.",
  inputSchema: {
    title: z.string().min(1).max(200).optional(),
    content: z.string().min(1).max(20000),
    themes: z.array(z.string()).optional(),
    detected_mood: z.string().optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const { data, error } = await supabaseForUser(ctx)
      .from("journal_entries")
      .insert({ user_id: ctx.getUserId()!, ...input })
      .select("id, title, content, themes, detected_mood, created_at")
      .single();
    if (error) return dbError(error.message);
    return {
      content: [{ type: "text", text: `Created journal entry ${data.id}` }],
      structuredContent: { entry: data },
    };
  },
});
