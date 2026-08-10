import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({ component: SettingsPage });

const TONES = ["gentle", "encouraging", "direct", "coach"];

function SettingsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [preferredName, setName] = useState("");
  const [tone, setTone] = useState("gentle");
  const [reminder, setReminder] = useState("09:00");
  const [dark, setDark] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").maybeSingle();
      return data;
    },
  });

  useEffect(() => {
    if (profile) {
      setName(profile.preferred_name ?? "");
      setTone(profile.ai_tone ?? "gentle");
      setReminder(profile.reminder_time ?? "09:00");
    }
  }, [profile]);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleDark() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      const { error } = await supabase
        .from("profiles")
        .update({
          preferred_name: preferredName,
          ai_tone: tone,
          reminder_time: reminder,
        })
        .eq("id", user.user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  async function exportData() {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return;
    const [profile, mood, journal, thoughts, exercises, habits, habitLogs, convos, msgs] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.user.id),
        supabase.from("mood_entries").select("*"),
        supabase.from("journal_entries").select("*"),
        supabase.from("thought_records").select("*"),
        supabase.from("exercise_progress").select("*"),
        supabase.from("habits").select("*"),
        supabase.from("habit_logs").select("*"),
        supabase.from("ai_conversations").select("*"),
        supabase.from("ai_messages").select("*"),
      ]);
    const payload = {
      exported_at: new Date().toISOString(),
      profile: profile.data,
      mood_entries: mood.data,
      journal_entries: journal.data,
      thought_records: thoughts.data,
      exercise_progress: exercises.data,
      habits: habits.data,
      habit_logs: habitLogs.data,
      ai_conversations: convos.data,
      ai_messages: msgs.data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solace-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Export downloaded");
  }

  async function deleteAccount() {
    if (!confirm("Permanently delete all your data? This cannot be undone.")) return;
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return;
    // Cascade: deleting profile row triggers no auth deletion; but wipe app data
    await Promise.all([
      supabase.from("mood_entries").delete().eq("user_id", user.user.id),
      supabase.from("journal_entries").delete().eq("user_id", user.user.id),
      supabase.from("thought_records").delete().eq("user_id", user.user.id),
      supabase.from("exercise_progress").delete().eq("user_id", user.user.id),
      supabase.from("habit_logs").delete().eq("user_id", user.user.id),
      supabase.from("habits").delete().eq("user_id", user.user.id),
      supabase.from("ai_conversations").delete().eq("user_id", user.user.id),
    ]);
    await supabase.auth.signOut();
    toast.success("Your data has been deleted");
    navigate({ to: "/" });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-4xl">Settings</h1>
        <p className="text-muted-foreground">Your space, your rules.</p>
      </header>

      <section className="glass rounded-3xl p-6">
        <p className="font-display text-xl">Profile</p>
        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-sm font-medium">Preferred name</label>
            <input
              value={preferredName}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Coach tone</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t[0].toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Daily reminder</label>
            <input
              type="time"
              value={reminder}
              onChange={(e) => setReminder(e.target.value)}
              className="rounded-2xl border bg-background px-4 py-2.5 text-sm"
            />
          </div>
          <button
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            Save changes
          </button>
        </div>
      </section>

      <section className="glass rounded-3xl p-6">
        <p className="font-display text-xl">Appearance</p>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm">Dark mode</span>
          <button
            onClick={toggleDark}
            className={`relative h-6 w-11 rounded-full transition ${dark ? "bg-primary" : "bg-muted"}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${dark ? "left-5" : "left-0.5"}`}
            />
          </button>
        </div>
      </section>

      <section className="glass rounded-3xl p-6">
        <p className="font-display text-xl">Your data</p>
        <p className="mt-1 text-sm text-muted-foreground">
          You own everything. Export anytime, delete anytime.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={exportData}
            className="flex items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm hover:bg-muted"
          >
            <Download className="h-4 w-4" /> Export as JSON
          </button>
          <button
            onClick={deleteAccount}
            className="flex items-center gap-2 rounded-full border border-destructive/40 bg-destructive/5 px-4 py-2 text-sm text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" /> Delete all my data
          </button>
        </div>
      </section>
    </div>
  );
}
