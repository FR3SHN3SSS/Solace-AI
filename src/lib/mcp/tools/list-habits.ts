import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { dbError, supabaseForUser, unauthorized } from "../supabase-for-user";

export default defineTool({
  name: "list_habits",
  title: "List habits",
  description: "List the signed-in user's habits with optional weekly log counts.",
  inputSchema: {
    include_archived: z.boolean().optional(),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ include_archived }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    let q = supabaseForUser(ctx)
      .from("habits")
      .select("id, name, icon, target_per_week, archived, created_at")
      .order("created_at", { ascending: true });
    if (!include_archived) q = q.eq("archived", false);
    const { data, error } = await q;
    if (error) return dbError(error.message);
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { habits: data ?? [] },
    };
  },
});
