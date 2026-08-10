import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { format, subDays } from "date-fns";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/habits")({ component: HabitsPage });

const SUGGESTED = [
  "Sleep 7+ hours",
  "Exercise",
  "Meditate",
  "Drink water",
  "Read",
  "Walk outside",
  "Journal",
];

function HabitsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data: habits } = useQuery({
    queryKey: ["habits"],
    queryFn: async () => {
      const { data } = await supabase
        .from("habits")
        .select("*")
        .eq("archived", false)
        .order("created_at");
      return data ?? [];
    },
  });

  const { data: logs } = useQuery({
    queryKey: ["habit-logs"],
    queryFn: async () => {
      const since = format(subDays(new Date(), 6), "yyyy-MM-dd");
      const { data } = await supabase
        .from("habit_logs")
        .select("habit_id, logged_on")
        .gte("logged_on", since);
      return data ?? [];
    },
  });

  const createHabit = useMutation({
    mutationFn: async (n: string) => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      const { error } = await supabase.from("habits").insert({ user_id: user.user.id, name: n });
      if (error) throw error;
    },
    onSuccess: () => {
      setName("");
      qc.invalidateQueries({ queryKey: ["habits"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const toggleLog = useMutation({
    mutationFn: async ({ habitId, on }: { habitId: string; on: string }) => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      const already = (logs ?? []).find((l) => l.habit_id === habitId && l.logged_on === on);
      if (already) {
        await supabase.from("habit_logs").delete().eq("habit_id", habitId).eq("logged_on", on);
      } else {
        await supabase
          .from("habit_logs")
          .insert({ user_id: user.user.id, habit_id: habitId, logged_on: on });
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habit-logs"] }),
  });

  const archive = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("habits").update({ archived: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habits"] }),
  });

  const days = Array.from({ length: 7 }, (_, i) =>
    format(subDays(new Date(), 6 - i), "yyyy-MM-dd"),
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-4xl">Habits</h1>
        <p className="text-muted-foreground">Small, consistent, kind.</p>
      </header>

      <div className="glass rounded-3xl p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) createHabit.mutate(name.trim());
          }}
          className="flex gap-2"
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Add a habit…"
            className="flex-1 rounded-2xl border bg-background px-4 py-2.5 text-sm"
          />
          <button className="flex items-center gap-1 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTED.map((s) => (
            <button
              key={s}
              onClick={() => createHabit.mutate(s)}
              className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground hover:bg-muted"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="glass rounded-3xl p-6">
        <div className="mb-4 grid grid-cols-[1fr_repeat(7,minmax(0,2rem))_1.5rem] gap-2 text-xs text-muted-foreground">
          <span></span>
          {days.map((d) => (
            <span key={d} className="text-center">
              {format(new Date(d + "T00:00:00"), "EEE")[0]}
            </span>
          ))}
          <span></span>
        </div>
        {(habits ?? []).length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">No habits yet.</p>
        ) : (
          (habits ?? []).map((h) => (
            <div
              key={h.id}
              className="grid grid-cols-[1fr_repeat(7,minmax(0,2rem))_1.5rem] items-center gap-2 border-t py-2"
            >
              <span className="text-sm font-medium">{h.name}</span>
              {days.map((d) => {
                const done = !!(logs ?? []).find((l) => l.habit_id === h.id && l.logged_on === d);
                return (
                  <button
                    key={d}
                    onClick={() => toggleLog.mutate({ habitId: h.id, on: d })}
                    className={`h-8 w-8 rounded-lg transition ${done ? "bg-primary" : "bg-muted hover:bg-muted-foreground/20"}`}
                  />
                );
              })}
              <button
                onClick={() => archive.mutate(h.id)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
