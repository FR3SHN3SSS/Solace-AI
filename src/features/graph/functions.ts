import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { graphRepository } from "@/services/graph/repository";
import { graphService } from "@/services/graph/service";
import type { EgEdgeRelation, EgNodeType } from "@/services/graph/types";

const NODE_TYPES = [
  "mood",
  "trigger",
  "distortion",
  "behavior",
  "intervention",
  "outcome",
] as const;
const RELATIONS = [
  "triggered",
  "led_to",
  "addressed_by",
  "resulted_in",
  "followed_by",
  "co_occurred",
  "used_for",
] as const;

export const listGraphNodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { type?: EgNodeType; sinceDays?: number; limit?: number }) =>
    z
      .object({
        type: z.enum(NODE_TYPES).optional(),
        sinceDays: z.number().int().min(1).max(365).optional(),
        limit: z.number().int().min(1).max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const since = data.sinceDays
      ? new Date(Date.now() - data.sinceDays * 86400_000).toISOString()
      : undefined;
    return graphRepository.listNodes(context.supabase, context.userId, {
      type: data.type,
      since,
      limit: data.limit,
    });
  });

export const listGraphEdges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { relation?: EgEdgeRelation; sinceDays?: number; limit?: number }) =>
    z
      .object({
        relation: z.enum(RELATIONS).optional(),
        sinceDays: z.number().int().min(1).max(365).optional(),
        limit: z.number().int().min(1).max(1000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const since = data.sinceDays
      ? new Date(Date.now() - data.sinceDays * 86400_000).toISOString()
      : undefined;
    return graphRepository.listEdges(context.supabase, context.userId, {
      relation: data.relation,
      since,
      limit: data.limit,
    });
  });

export const getGraphAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { sinceDays?: number }) =>
    z.object({ sinceDays: z.number().int().min(1).max(365).optional() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    return graphService.analytics(context.supabase, context.userId, data.sinceDays ?? 90);
  });
