import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { predictionService } from "@/services/prediction/service";

const computeSchema = z
  .object({
    windowDays: z.number().int().min(7).max(365).optional(),
    badDaysThreshold: z.number().int().min(1).max(10).optional(),
    persist: z.boolean().optional(),
  })
  .optional();

export const computePredictions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof computeSchema>) => computeSchema.parse(d) ?? {})
  .handler(async ({ context, data }) => {
    const opts = { windowDays: data?.windowDays, badDaysThreshold: data?.badDaysThreshold };
    return data?.persist
      ? predictionService.computeAndPersist(context.supabase, context.userId, opts)
      : predictionService.compute(context.supabase, context.userId, opts);
  });

export const listPredictionSnapshots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limit?: number } | undefined) =>
    z
      .object({ limit: z.number().int().min(1).max(200).optional() })
      .partial()
      .parse(d ?? {}),
  )
  .handler(async ({ context, data }) =>
    predictionService.recentSnapshots(context.supabase, context.userId, data.limit ?? 50),
  );

export const deletePredictionSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) =>
    predictionService.removeSnapshot(context.supabase, context.userId, data.id),
  );
