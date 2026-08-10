import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWeeklyInsights } from "@/features/insights/functions";
import { Sparkles, TrendingUp, Loader2, Heart, Target, Compass } from "lucide-react";

export const Route = createFileRoute("/_authenticated/insights")({ component: InsightsPage });

function InsightsPage() {
  const fn = useServerFn(getWeeklyInsights);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["weekly-insights"],
    queryFn: () => fn(),
    staleTime: 1000 * 60 * 30,
  });

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="flex items-center gap-2 font-display text-4xl">
            <Sparkles className="h-8 w-8 text-primary" /> Weekly insights
          </h1>
          <p className="text-muted-foreground">A gentle summary of your last 7 days.</p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="rounded-full border bg-card px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          {isFetching ? "Refreshing…" : "Regenerate"}
        </button>
      </header>

      {isLoading && (
        <div className="glass flex items-center justify-center gap-2 rounded-3xl p-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Reviewing your week…
        </div>
      )}

      {isError && (
        <div className="glass rounded-3xl p-6 text-sm text-destructive">
          {error instanceof Error ? error.message : "Couldn't load insights."}
        </div>
      )}

      {data && !data.hasEnoughData && (
        <div className="glass rounded-3xl p-8 text-center">
          <p className="font-display text-2xl">Not quite enough yet.</p>
          <p className="mt-2 text-sm text-muted-foreground">{data.message}</p>
        </div>
      )}

      {data && data.hasEnoughData && (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <Stat label="Mood check-ins" value={data.stats.moodCount} />
            <Stat
              label="Avg mood"
              value={data.stats.avgMood ?? "—"}
              suffix={data.stats.avgMood != null ? "/10" : ""}
            />
            <Stat label="Journal entries" value={data.stats.journalCount} />
            <Stat label="Exercises done" value={data.stats.exerciseCount} />
          </div>

          {data.stats.topEmotions.length > 0 && (
            <div className="glass rounded-3xl p-6">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Most common emotions
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.stats.topEmotions.map((e) => (
                  <span
                    key={e.name}
                    className="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary"
                  >
                    {e.name} · {e.n}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(data.wins?.length ?? 0) > 0 && (
            <Section icon={Heart} title="Wins" tint="sage" items={data.wins!} />
          )}
          {(data.reflect?.length ?? 0) > 0 && (
            <Section
              icon={Compass}
              title="Areas for reflection"
              tint="lavender"
              items={data.reflect!}
            />
          )}
          {data.focus && (
            <div className="glass rounded-3xl p-6">
              <div className="flex items-center gap-2 text-primary">
                <TrendingUp className="h-5 w-5" />
                <p className="text-xs uppercase tracking-wide">Suggested CBT focus</p>
              </div>
              <p className="mt-2 font-display text-xl">{data.focus}</p>
            </div>
          )}
          {data.goal && (
            <div className="glass rounded-3xl p-6">
              <div className="flex items-center gap-2 text-primary">
                <Target className="h-5 w-5" />
                <p className="text-xs uppercase tracking-wide">Next week's goal</p>
              </div>
              <p className="mt-2 font-display text-xl">{data.goal}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  suffix,
}: {
  label: string;
  value: number | string;
  suffix?: string;
}) {
  return (
    <div className="glass rounded-3xl p-5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl">
        {value}
        {suffix ?? ""}
      </p>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  tint,
  items,
}: {
  icon: React.ElementType;
  title: string;
  tint: "sage" | "lavender";
  items: string[];
}) {
  const bg = tint === "sage" ? "bg-sage/20" : "bg-lavender/20";
  return (
    <div className={`glass rounded-3xl p-6`}>
      <div className="flex items-center gap-2 text-primary">
        <Icon className="h-5 w-5" />
        <p className="text-xs uppercase tracking-wide">{title}</p>
      </div>
      <ul className="mt-3 space-y-2">
        {items.map((s, i) => (
          <li key={i} className={`rounded-2xl ${bg} p-3 text-sm`}>
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}
