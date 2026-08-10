import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { BreathPhase } from "@/lib/exercises";

export function BreathingPlayer({
  pattern,
  totalRounds = 6,
}: {
  pattern: BreathPhase[];
  totalRounds?: number;
}) {
  const [running, setRunning] = useState(true);
  const [round, setRound] = useState(1);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const phase = pattern[phaseIdx];
  const done = round > totalRounds;

  useEffect(() => {
    if (!running || done) return;
    tick.current = setInterval(() => {
      setElapsed((e) => {
        const next = e + 0.1;
        if (next >= phase.seconds) {
          const nextIdx = (phaseIdx + 1) % pattern.length;
          if (nextIdx === 0) setRound((r) => r + 1);
          setPhaseIdx(nextIdx);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => {
      if (tick.current) clearInterval(tick.current);
    };
  }, [running, phaseIdx, phase, pattern.length, done]);

  function restart() {
    setPhaseIdx(0);
    setElapsed(0);
    setRound(1);
    setRunning(true);
  }

  // Scale circle by phase: Inhale 0.6→1, Hold 1, Exhale 1→0.6
  const progress = elapsed / phase.seconds;
  const scale =
    phase.phase === "Inhale"
      ? 0.6 + progress * 0.4
      : phase.phase === "Exhale"
        ? 1 - progress * 0.4
        : 1;
  const remaining = Math.max(0, Math.ceil(phase.seconds - elapsed));

  return (
    <div className="flex flex-col items-center gap-6 py-4">
      <div className="relative flex h-56 w-56 items-center justify-center">
        <div
          className="absolute inset-0 rounded-full bg-gradient-to-br from-sky/60 to-lavender/60 transition-transform ease-linear"
          style={{ transform: `scale(${scale})`, transitionDuration: "100ms" }}
          aria-hidden
        />
        <div className="relative text-center">
          <p className="font-display text-2xl">{done ? "Complete" : phase.phase}</p>
          {!done && <p className="mt-1 text-4xl font-semibold tabular-nums">{remaining}</p>}
          <p className="mt-1 text-xs text-muted-foreground">
            Round {Math.min(round, totalRounds)} of {totalRounds}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={() => setRunning((r) => !r)}
          disabled={done}
          aria-label={running ? "Pause" : "Resume"}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
        >
          {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
        </button>
        <button
          onClick={restart}
          aria-label="Restart"
          className="flex h-11 w-11 items-center justify-center rounded-full border bg-card hover:bg-muted"
        >
          <RotateCcw className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
