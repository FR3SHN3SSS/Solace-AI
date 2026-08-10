import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chatText } from "@/ai/gateway";

type InsightPayload = {
  hasEnoughData: boolean;
  stats: {
    moodCount: number;
    avgMood: number | null;
    avgStress: number | null;
    journalCount: number;
    thoughtRecordCount: number;
    exerciseCount: number;
    topEmotions: { name: string; n: number }[];
  };
  wins?: string[];
  reflect?: string[];
  focus?: string;
  goal?: string;
  message?: string;
};

export const getWeeklyInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<InsightPayload> => {
    const { supabase, userId } = context;
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [moodRes, journalRes, thoughtsRes, exercisesRes] = await Promise.all([
      supabase
        .from("mood_entries")
        .select("mood, stress, energy, emotions, notes, created_at")
        .eq("user_id", userId)
        .gte("created_at", since),
      supabase
        .from("journal_entries")
        .select("title, content, created_at")
        .eq("user_id", userId)
        .gte("created_at", since),
      supabase
        .from("thought_records")
        .select("situation, automatic_thought, alternative_thought, created_at")
        .eq("user_id", userId)
        .gte("created_at", since),
      supabase
        .from("exercise_progress")
        .select("exercise_slug, completed_at")
        .eq("user_id", userId)
        .gte("completed_at", since),
    ]);

    const moods = moodRes.data ?? [];
    const journals = journalRes.data ?? [];
    const thoughts = thoughtsRes.data ?? [];
    const exercises = exercisesRes.data ?? [];

    const avg = (arr: (number | null | undefined)[]) => {
      const nums = arr.filter((x): x is number => typeof x === "number");
      if (!nums.length) return null;
      return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
    };
    const emotionCounts = new Map<string, number>();
    moods.forEach((m) =>
      (m.emotions ?? []).forEach((e: string) =>
        emotionCounts.set(e, (emotionCounts.get(e) ?? 0) + 1),
      ),
    );
    const topEmotions = [...emotionCounts.entries()]
      .map(([name, n]) => ({ name, n }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);

    const stats = {
      moodCount: moods.length,
      avgMood: avg(moods.map((m) => m.mood)),
      avgStress: avg(moods.map((m) => m.stress)),
      journalCount: journals.length,
      thoughtRecordCount: thoughts.length,
      exerciseCount: exercises.length,
      topEmotions,
    };

    const totalActivity =
      stats.moodCount + stats.journalCount + stats.thoughtRecordCount + stats.exerciseCount;
    if (totalActivity < 3) {
      return {
        hasEnoughData: false,
        stats,
        message: "Continue tracking this week to unlock personalized insights.",
      };
    }

    const summary = {
      period: "last 7 days",
      moodEntries: moods
        .slice(0, 20)
        .map((m) => ({
          mood: m.mood,
          stress: m.stress,
          energy: m.energy,
          emotions: m.emotions,
          notes: m.notes?.slice(0, 200),
        })),
      journalTitles: journals.slice(0, 10).map((j) => j.title),
      recentThoughts: thoughts
        .slice(0, 8)
        .map((t) => ({
          situation: t.situation?.slice(0, 160),
          thought: t.automatic_thought?.slice(0, 160),
          reframe: t.alternative_thought?.slice(0, 160),
        })),
      exercisesCompleted: exercises.length,
      topEmotions,
    };

    const system = `You are a warm, evidence-informed CBT coach generating a WEEKLY SUMMARY.
Return ONLY valid JSON matching:
{"wins": string[3], "reflect": string[2..3], "focus": string, "goal": string}
- wins: concrete positive observations (specific, not generic).
- reflect: gentle areas for reflection (not diagnoses).
- focus: one suggested CBT focus for next week (e.g., "notice catastrophizing").
- goal: one small, values-aligned action goal for next week.
Never diagnose. Never claim to replace therapy. Be concise, kind, non-shaming.`;

    const raw = await chatText(
      [
        { role: "system", content: system },
        {
          role: "user",
          content: `Here is my data:\n${JSON.stringify(summary)}\n\nReturn only the JSON.`,
        },
      ],
      { temperature: 0.6 },
    );
    const cleaned = raw.replace(/```json|```/g, "").trim();
    let parsed: { wins?: string[]; reflect?: string[]; focus?: string; goal?: string } = {};
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = {};
    }

    return {
      hasEnoughData: true,
      stats,
      wins: parsed.wins ?? [],
      reflect: parsed.reflect ?? [],
      focus: parsed.focus ?? "",
      goal: parsed.goal ?? "",
    };
  });
