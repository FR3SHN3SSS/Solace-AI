import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { memoryService } from "@/memory/service";
import { MEMORY_CATEGORIES } from "@/memory/types";

const categoryEnum = z.enum(MEMORY_CATEGORIES);

export const listMemories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { categories?: string[] }) =>
    z.object({ categories: z.array(categoryEnum).optional() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    return memoryService.list(context.supabase, context.userId, data.categories);
  });

export const createMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { category: string; content: string; importance?: number }) =>
    z
      .object({
        category: categoryEnum,
        content: z.string().min(2).max(1000),
        importance: z.number().int().min(1).max(5).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) =>
    memoryService.remember(context.supabase, context.userId, {
      category: data.category,
      content: data.content,
      importance: data.importance,
      source: "manual",
    }),
  );

export const updateMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      id: string;
      content?: string;
      category?: string;
      importance?: number;
      archived?: boolean;
    }) =>
      z
        .object({
          id: z.string().uuid(),
          content: z.string().min(2).max(1000).optional(),
          category: categoryEnum.optional(),
          importance: z.number().int().min(1).max(5).optional(),
          archived: z.boolean().optional(),
        })
        .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { id, ...patch } = data;
    return memoryService.update(context.supabase, context.userId, id, patch);
  });

export const deleteMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await memoryService.forget(context.supabase, context.userId, data.id);
    return { ok: true };
  });
