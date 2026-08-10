import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { EXERCISES } from "@/lib/exercises";
import { useState } from "react";
import { Check, Clock, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { BreathingPlayer } from "@/components/breathing-player";

export const Route = createFileRoute("/_authenticated/exercises")({ component: ExercisesPage });

function ExercisesPage() {
  const qc = useQueryClient();
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const open = EXERCISES.find((e) => e.slug === openSlug) ?? null;

  const { data: progress } = useQuery({
    queryKey: ["exercise-progress"],
    queryFn: async () => {
      const { data } = await supabase
        .from("exercise_progress")
        .select("exercise_slug, completed_at")
        .order("completed_at", { ascending: false });
      return data ?? [];
    },
  });

  const complete = useMutation({
    mutationFn: async (slug: string) => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      const { error } = await supabase
        .from("exercise_progress")
        .insert({ user_id: user.user.id, exercise_slug: slug });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Nicely done 🌱");
      setOpenSlug(null);
      qc.invalidateQueries({ queryKey: ["exercise-progress"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const counts = new Map<string, number>();
  (progress ?? []).forEach((p) =>
    counts.set(p.exercise_slug, (counts.get(p.exercise_slug) ?? 0) + 1),
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 font-display text-4xl">
          <Sparkles className="h-8 w-8 text-primary" /> Exercises
        </h1>
        <p className="text-muted-foreground">A pocket toolkit of evidence-informed practices.</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {EXERCISES.map((e) => {
          const done = counts.get(e.slug) ?? 0;
          const bg =
            e.tint === "lavender"
              ? "bg-lavender/30"
              : e.tint === "sage"
                ? "bg-sage/30"
                : e.tint === "sky"
                  ? "bg-sky/30"
                  : "bg-sunrise/30";
          return (
            <button
              key={e.slug}
              onClick={() => setOpenSlug(e.slug)}
              className={`group rounded-3xl ${bg} p-6 text-left transition hover:-translate-y-0.5`}
            >
              <div className="flex items-center justify-between">
                <p className="font-display text-xl">{e.title}</p>
                {done > 0 && (
                  <span className="rounded-full bg-white/60 px-2 py-0.5 text-xs text-primary">
                    ×{done}
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-foreground/70">{e.description}</p>
              <div className="mt-4 flex gap-3 text-xs text-foreground/60">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {e.time}
                </span>
                <span>· {e.difficulty}</span>
              </div>
            </button>
          );
        })}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpenSlug(null)}
        >
          <div
            className="glass w-full max-w-lg rounded-3xl p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase text-primary">
                  {open.time} · {open.difficulty}
                </p>
                <h2 className="mt-1 font-display text-3xl">{open.title}</h2>
              </div>
              <button onClick={() => setOpenSlug(null)}>
                <X className="h-5 w-5 text-muted-foreground" />
              </button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{open.description}</p>
            {"pattern" in open && open.pattern ? (
              <BreathingPlayer pattern={open.pattern} />
            ) : (
              <ol className="mt-5 space-y-2">
                {open.steps.map((s, i) => (
                  <li key={i} className="flex gap-3 rounded-2xl bg-muted/50 p-3 text-sm">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {i + 1}
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            )}
            <button
              onClick={() => complete.mutate(open.slug)}
              disabled={complete.isPending}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> Mark complete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
