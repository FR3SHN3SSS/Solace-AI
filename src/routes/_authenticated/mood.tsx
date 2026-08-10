import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { format, subDays } from "date-fns";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
} from "recharts";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/mood")({ component: MoodPage });

const EMOTIONS = [
  "Happy",
  "Sad",
  "Angry",
  "Anxious",
  "Overwhelmed",
  "Lonely",
  "Hopeful",
  "Calm",
  "Confused",
  "Excited",
];

function MoodPage() {
  const qc = useQueryClient();
  const [mood, setMood] = useState(7);
  const [energy, setEnergy] = useState(5);
  const [sleep, setSleep] = useState(7);
  const [stress, setStress] = useState(4);
  const [emotions, setEmotions] = useState<string[]>([]);
  const [notes, setNotes] = useState("");

  const { data: entries } = useQuery({
    queryKey: ["mood-list"],
    queryFn: async () => {
      const since = subDays(new Date(), 29).toISOString();
      const { data } = await supabase
        .from("mood_entries")
        .select("*")
        .gte("created_at", since)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      const { error } = await supabase.from("mood_entries").insert({
        user_id: user.user.id,
        mood,
        energy,
        sleep,
        stress,
        emotions,
        notes: notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Logged");
      setNotes("");
      setEmotions([]);
      qc.invalidateQueries({ queryKey: ["mood-list"] });
      qc.invalidateQueries({ queryKey: ["mood-trend"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const trendData = (() => {
    const byDay = new Map<string, { m: number[]; s: number[]; e: number[] }>();
    (entries ?? []).forEach((r) => {
      const k = format(new Date(r.created_at), "MMM d");
      const b = byDay.get(k) ?? { m: [], s: [], e: [] };
      b.m.push(r.mood);
      if (r.stress != null) b.s.push(r.stress);
      if (r.energy != null) b.e.push(r.energy);
      byDay.set(k, b);
    });
    const arr: {
      day: string;
      mood: number | null;
      stress: number | null;
      energy: number | null;
    }[] = [];
    for (let i = 13; i >= 0; i--) {
      const k = format(subDays(new Date(), i), "MMM d");
      const b = byDay.get(k);
      const avg = (a: number[]) =>
        a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null;
      arr.push({
        day: k,
        mood: b ? avg(b.m) : null,
        stress: b ? avg(b.s) : null,
        energy: b ? avg(b.e) : null,
      });
    }
    return arr;
  })();

  const emotionCounts = (() => {
    const counts = new Map<string, number>();
    (entries ?? []).forEach((r) =>
      (r.emotions ?? []).forEach((e: string) => counts.set(e, (counts.get(e) ?? 0) + 1)),
    );
    return [...counts.entries()]
      .map(([name, n]) => ({ name, n }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 8);
  })();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-4xl">Mood tracker</h1>
        <p className="text-muted-foreground">Small check-ins add up.</p>
      </header>

      <div className="glass rounded-3xl p-6">
        <p className="font-display text-xl">How are you today?</p>
        <div className="mt-6 space-y-5">
          <Slider label="Mood" value={mood} onChange={setMood} tint="lavender" />
          <Slider label="Energy" value={energy} onChange={setEnergy} tint="sunrise" />
          <Slider label="Sleep quality" value={sleep} onChange={setSleep} tint="sky" />
          <Slider label="Stress" value={stress} onChange={setStress} tint="sage" />
        </div>
        <div className="mt-6">
          <p className="mb-2 text-sm text-muted-foreground">What emotions are present?</p>
          <div className="flex flex-wrap gap-2">
            {EMOTIONS.map((e) => (
              <button
                key={e}
                onClick={() =>
                  setEmotions((prev) =>
                    prev.includes(e) ? prev.filter((x) => x !== e) : [...prev, e],
                  )
                }
                className={`rounded-full border px-3 py-1.5 text-sm transition ${emotions.includes(e) ? "border-primary bg-primary/10 text-primary" : "bg-card hover:bg-muted"}`}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Anything else you'd like to note?"
          className="mt-6 min-h-24 w-full rounded-2xl border bg-background p-3 text-sm"
        />
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="mt-4 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Log entry
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass rounded-3xl p-6">
          <p className="font-display text-lg">Trends — last 14 days</p>
          <div className="mt-4 h-56">
            <ResponsiveContainer>
              <LineChart data={trendData}>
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
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="stress"
                  stroke="var(--chart-4)"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="energy"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--chart-1)" }} />{" "}
              Mood
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--chart-4)" }} />{" "}
              Stress
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--chart-2)" }} />{" "}
              Energy
            </span>
          </div>
        </div>

        <div className="glass rounded-3xl p-6">
          <p className="font-display text-lg">Emotions you've felt</p>
          <div className="mt-4 h-56">
            <ResponsiveContainer>
              <BarChart data={emotionCounts}>
                <XAxis dataKey="name" stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
                <YAxis
                  allowDecimals={false}
                  stroke="var(--muted-foreground)"
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "var(--card)",
                  }}
                />
                <Bar dataKey="n" fill="var(--chart-3)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="glass rounded-3xl p-6">
        <p className="font-display text-lg">Recent entries</p>
        {(entries ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No entries yet — log one above to begin.
          </p>
        ) : (
          <ul className="mt-4 divide-y">
            {(entries ?? []).slice(0, 10).map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">
                    Mood {e.mood}/10 · Stress {e.stress ?? "—"}/10
                  </p>
                  <p className="text-xs text-muted-foreground">{(e.emotions ?? []).join(", ")}</p>
                  {e.notes && <p className="mt-1 text-sm">{e.notes}</p>}
                </div>
                <span className="text-xs text-muted-foreground">
                  {format(new Date(e.created_at), "MMM d, h:mm a")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  onChange,
  tint,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  tint: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label className="text-sm font-medium">{label}</label>
        <span className="text-sm text-muted-foreground">{value}/10</span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full accent-primary"
        style={{
          background: `linear-gradient(to right, var(--${tint}) 0%, var(--${tint}) ${(value - 1) * 11.1}%, var(--muted) ${(value - 1) * 11.1}%, var(--muted) 100%)`,
        }}
      />
    </div>
  );
}
