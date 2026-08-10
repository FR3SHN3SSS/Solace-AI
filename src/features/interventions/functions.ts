import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { interventionService } from "@/services/interventions/service";

const scale = z.number().int().min(1).max(10).nullable().optional();

const logSchema = z.object({
  intervention_label: z.string().min(1).max(120),
  category: z.string().max(60).nullable().optional(),
  context: z.string().max(2000).nullable().optional(),
  trigger_label: z.string().max(120).nullable().optional(),
  mood_before: scale,
  stress_before: scale,
  energy_before: scale,
  emotions_before: z.array(z.string()).optional(),
  mood_after: scale,
  stress_after: scale,
  energy_after: scale,
  emotions_after: z.array(z.string()).optional(),
  recovery_minutes: z.number().int().min(0).max(10_000).nullable().optional(),
  effectiveness_score: z.number().int().min(0).max(10).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  conversation_id: z.string().uuid().nullable().optional(),
  metadata: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  started_at: z.string().datetime().optional(),
  completed_at: z.string().datetime().nullable().optional(),
});

export const logIntervention = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof logSchema>) => logSchema.parse(d))
  .handler(async ({ context, data }) =>
    interventionService.log(context.supabase, context.userId, data),
  );

export const updateIntervention = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; patch: Partial<z.infer<typeof logSchema>> }) =>
    z.object({ id: z.string().uuid(), patch: logSchema.partial() }).parse(d),
  )
  .handler(async ({ context, data }) =>
    interventionService.update(context.supabase, context.userId, data.id, data.patch),
  );

export const deleteIntervention = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await interventionService.remove(context.supabase, context.userId, data.id);
    return { ok: true };
  });

export const listInterventions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limit?: number }) =>
    z.object({ limit: z.number().int().min(1).max(500).optional() }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) =>
    interventionService.recent(context.supabase, context.userId, data.limit ?? 50),
  );

export const getInterventionAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { sinceDays?: number }) =>
    z.object({ sinceDays: z.number().int().min(1).max(365).optional() }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) =>
    interventionService.analytics(context.supabase, context.userId, data.sinceDays ?? 90),
  );
