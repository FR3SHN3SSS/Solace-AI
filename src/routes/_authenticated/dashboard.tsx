import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, subDays } from "date-fns";
import {
  LineChart as LineChartIcon,
  MessageCircleHeart,
  Sparkles,
  Wind,
  BookOpen,
  Flame,
} from "lucide-react";
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: Dashboard });

const AFFIRMATIONS = [
  "You've already done the hard part by showing up.",
  "Small steps, taken often, become a path.",
  "Your feelings are information, not instructions.",
  "You are allowed to soften.",
  "Progress is not linear. Neither are you.",
];

function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return null;
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.user.id)
        .maybeSingle();
      return data;
    },
  });
}

function useMoodTrend() {
  return useQuery({
    queryKey: ["mood-trend"],
    queryFn: async () => {
      const since = subDays(new Date(), 13).toISOString();
      const { data } = await supabase
        .from("mood_entries")
        .select("mood, created_at")
        .gte("created_at", since)
        .order("created_at");
      const byDay = new Map<string, number[]>();
      (data ?? []).forEach((r) => {
        const key = format(new Date(r.created_at), "MMM d");
        byDay.set(key, [...(byDay.get(key) ?? []), r.mood]);
      });
      const days: { day: string; mood: number | null }[] = [];
      for (let i = 13; i >= 0; i--) {
        const key = format(subDays(new Date(), i), "MMM d");
        const arr = byDay.get(key);
        days.push({
          day: key,
          mood: arr ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null,
        });
      }
      return days;
    },
  });
}

function Dashboard() {
  const { data: profile } = useProfile();
  const { data: trend } = useMoodTrend();
  const qc = useQueryClient();
  const affirmation = AFFIRMATIONS[new Date().getDate() % AFFIRMATIONS.length];

  const quickMood = useMutation({
    mutationFn: async (mood: number) => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      const { error } = await supabase.from("mood_entries").insert({ user_id: user.user.id, mood });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Mood logged 🌱");
      qc.invalidateQueries({ queryKey: ["mood-trend"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const name = profile?.preferred_name ?? "friend";
  const hour = new Date().getHours();
  const greeting =
    hour < 5
      ? "Still up"
      : hour < 12
        ? "Good morning"
        : hour < 18
          ? "Good afternoon"
          : "Good evening";

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{format(new Date(), "EEEE, MMMM d")}</p>
          <h1 className="mt-1 font-display text-4xl">
            {greeting}, {name}.
          </h1>
        </div>
        <div className="hidden items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm text-primary md:flex">
          <Flame className="h-4 w-4" /> {profile?.streak ?? 0} day streak
        </div>
      </header>

      <div className="glass rounded-3xl p-6">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Today's affirmation</p>
        <p className="mt-2 font-display text-2xl leading-snug">"{affirmation}"</p>
      </div>

      <div className="glass rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Quick check-in</p>
            <p className="mt-1 font-display text-2xl">How are you, right now?</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-10 gap-1.5">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              onClick={() => quickMood.mutate(n)}
              disabled={quickMood.isPending}
              className="group rounded-2xl border bg-card py-3 text-sm font-medium hover:border-primary hover:bg-primary/5"
            >
              <span className="block text-lg">
                {n <= 3 ? "😞" : n <= 5 ? "😐" : n <= 7 ? "🙂" : n <= 9 ? "😊" : "🌟"}
              </span>
              <span className="text-xs text-muted-foreground group-hover:text-primary">{n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="glass rounded-3xl p-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Mood — last 14 days
              </p>
              <p className="font-display text-xl">Your trend</p>
            </div>
            <LineChartIcon className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="mt-4 h-48">
            <ResponsiveContainer>
              <LineChart data={trend ?? []}>
                <XAxis dataKey="day" stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 10]} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "var(--card)",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="mood"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="grid gap-4">
          <QuickAction
            to="/coach"
            icon={MessageCircleHeart}
            title="Talk to your coach"
            body="A gentle CBT chat."
            tint="lavender"
          />
          <QuickAction
            to="/exercises"
            icon={Sparkles}
            title="Today's exercise"
            body="Cognitive restructuring · 10 min"
            tint="sage"
          />
          <QuickAction
            to="/journal"
            icon={BookOpen}
            title="Journal"
            body="What's on your mind?"
            tint="sky"
          />
        </div>
      </div>

      <div className="glass rounded-3xl p-6">
        <div className="mb-3 flex items-center gap-2">
          <Wind className="h-5 w-5 text-primary" />
          <p className="font-display text-xl">Breathe for a minute</p>
        </div>
        <p className="text-sm text-muted-foreground">
          Try box breathing: in for 4, hold 4, out 4, hold 4. Repeat until your shoulders soften.
        </p>
      </div>
    </div>
  );
}

function QuickAction({
  to,
  icon: Icon,
  title,
  body,
  tint,
}: {
  to: string;
  icon: React.ElementType;
  title: string;
  body: string;
  tint: "lavender" | "sage" | "sky";
}) {
  const bg = tint === "lavender" ? "bg-lavender/40" : tint === "sage" ? "bg-sage/40" : "bg-sky/40";
  return (
    <Link
      to={to}
      className={`group flex items-center gap-3 rounded-3xl ${bg} p-4 transition hover:-translate-y-0.5`}
    >
      <div className="grid h-10 w-10 place-items-center rounded-2xl bg-white/60">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="truncate text-xs text-foreground/70">{body}</p>
      </div>
    </Link>
  );
}
