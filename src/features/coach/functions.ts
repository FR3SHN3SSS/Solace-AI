import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { CBT_SYSTEM_PROMPT } from "@/ai/prompts/cbt";
import { chatText } from "@/ai/gateway";
import { retrieveMemoriesForPrompt } from "@/memory/retrieval";
import { memoryService } from "@/memory/service";
import { graphService } from "@/services/graph/service";
import { profileService } from "@/services/profile/service";
import { CRISIS_SYSTEM_NOTE, detectCrisis } from "@/services/coach/crisis";

export const createConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { title?: string }) => d)
  .handler(async ({ context, data }) => {
    const { data: row, error } = await context.supabase
      .from("ai_conversations")
      .insert({ user_id: context.userId, title: data.title ?? "New session" })
      .select("id, title, created_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const listConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("ai_conversations")
      .select("id, title, updated_at, created_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversationId: string }) =>
    z.object({ conversationId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { data: msgs, error } = await context.supabase
      .from("ai_messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", data.conversationId)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return msgs ?? [];
  });

export const deleteConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversationId: string }) =>
    z.object({ conversationId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("ai_conversations")
      .delete()
      .eq("id", data.conversationId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const clearMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversationId: string }) =>
    z.object({ conversationId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("ai_messages")
      .delete()
      .eq("conversation_id", data.conversationId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    await context.supabase
      .from("ai_conversations")
      .update({ title: "New session", updated_at: new Date().toISOString() })
      .eq("id", data.conversationId)
      .eq("user_id", context.userId);
    return { ok: true };
  });

export const sendCoachMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversationId: string; content: string; tone?: string }) =>
    z
      .object({
        conversationId: z.string().uuid(),
        content: z.string().min(1).max(4000),
        tone: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;

    // Load prior messages
    const { data: history } = await supabase
      .from("ai_messages")
      .select("role, content")
      .eq("conversation_id", data.conversationId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(40);

    // Save user message
    await supabase.from("ai_messages").insert({
      conversation_id: data.conversationId,
      user_id: userId,
      role: "user",
      content: data.content,
    });

    // Update thread timestamp + title if new
    if (!history || history.length === 0) {
      const title = data.content.slice(0, 60);
      await supabase
        .from("ai_conversations")
        .update({ title, updated_at: new Date().toISOString() })
        .eq("id", data.conversationId)
        .eq("user_id", userId);
    } else {
      await supabase
        .from("ai_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", data.conversationId)
        .eq("user_id", userId);
    }

    const crisis = detectCrisis(data.content);

    // Retrieve relevant long-term memories BEFORE generating a response.
    const [{ systemBlock: memoryBlock }, profileBlock] = await Promise.all([
      retrieveMemoriesForPrompt(supabase, userId, data.content, history ?? [], { limit: 8 }).catch(
        () => ({ systemBlock: null as string | null }),
      ),
      profileService.buildSystemBlock(supabase, userId).catch(() => null),
    ]);

    const tonePrefix = data.tone ? `\nTone preference: ${data.tone}.` : "";
    const messages: { role: string; content: string }[] = [
      { role: "system", content: CBT_SYSTEM_PROMPT + tonePrefix },
    ];
    if (profileBlock) messages.push({ role: "system", content: profileBlock });
    if (memoryBlock) messages.push({ role: "system", content: memoryBlock });
    messages.push(...(history ?? []).map((m) => ({ role: m.role, content: m.content })), {
      role: "user",
      content: data.content,
    });

    if (crisis) {
      messages.push({ role: "system", content: CRISIS_SYSTEM_NOTE });
    }

    const assistantContent =
      (await chatText(messages, { temperature: 0.7 })) ||
      "I'm here with you. Could you tell me a bit more?";

    const { data: saved, error } = await supabase
      .from("ai_messages")
      .insert({
        conversation_id: data.conversationId,
        user_id: userId,
        role: "assistant",
        content: assistantContent,
      })
      .select("id, role, content, created_at")
      .single();

    if (error) throw new Error(error.message);

    // Extract memories + emotional-graph fragment from the user's message
    // (best-effort, non-blocking of the returned result).
    if (!crisis) {
      const priorContext = (history ?? []).map((m) => `${m.role}: ${m.content}`);
      await Promise.all([
        memoryService
          .extractAndStore(supabase, userId, data.content, priorContext, data.conversationId)
          .catch(() => undefined),
        graphService
          .extractAndStore(supabase, userId, data.content, priorContext, {
            conversationId: data.conversationId,
          })
          .catch(() => undefined),
        profileService.evolve(supabase, userId, data.content, priorContext).catch(() => undefined),
      ]);
    }

    return { message: saved, crisis };
  });
