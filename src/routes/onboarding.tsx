import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { HeartHandshake, ChevronRight, Check } from "lucide-react";

export const Route = createFileRoute("/onboarding")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: Onboarding,
});

const GOALS = [
  "Reduce anxiety",
  "Depression",
  "Manage stress",
  "Panic",
  "Better habits",
  "Better sleep",
  "Emotional regulation",
  "Self-esteem",
  "Relationships",
  "Work stress",
];
const EXPERIENCE = [
  { key: "new", label: "New to CBT", body: "I'm just getting started." },
  { key: "some", label: "Some experience", body: "I've read or tried a few things." },
  { key: "regular", label: "In therapy", body: "I see a professional regularly." },
];
const TONES = [
  { key: "gentle", label: "Gentle", body: "Soft, warm, patient." },
  { key: "encouraging", label: "Encouraging", body: "Cheerleader energy." },
  { key: "direct", label: "Direct", body: "Honest and to the point." },
  { key: "coach", label: "Coach", body: "Structured and goal-focused." },
];

function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [goals, setGoals] = useState<string[]>([]);
  const [experience, setExperience] = useState("new");
  const [tone, setTone] = useState("gentle");
  const [reminder, setReminder] = useState("09:00");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from("profiles")
      .select("preferred_name")
      .maybeSingle()
      .then(({ data }) => {
        if (data?.preferred_name) setName(data.preferred_name);
      });
  }, []);

  function toggleGoal(g: string) {
    setGoals((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  }

  async function finish() {
    setSaving(true);
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return;
    const { error } = await supabase
      .from("profiles")
      .update({
        preferred_name: name || null,
        age: age ? parseInt(age) : null,
        goals,
        experience,
        ai_tone: tone,
        reminder_time: reminder,
        onboarded: true,
      })
      .eq("id", user.user.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Welcome to Solace 🌱");
    navigate({ to: "/dashboard" });
  }

  const steps = [
    {
      title: "What should we call you?",
      body: "Just a name for our conversations.",
      content: (
        <div className="space-y-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Preferred name"
            className="w-full rounded-2xl border bg-background px-4 py-3 text-base"
          />
          <input
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="Age (optional)"
            type="number"
            className="w-full rounded-2xl border bg-background px-4 py-3 text-base"
          />
        </div>
      ),
      valid: name.trim().length > 0,
    },
    {
      title: "What brings you here?",
      body: "Pick as many as feel true today.",
      content: (
        <div className="flex flex-wrap gap-2">
          {GOALS.map((g) => (
            <button
              key={g}
              onClick={() => toggleGoal(g)}
              className={`rounded-full border px-4 py-2 text-sm transition ${goals.includes(g) ? "border-primary bg-primary/10 text-primary" : "bg-card hover:bg-muted"}`}
            >
              {goals.includes(g) && <Check className="mr-1 inline h-3 w-3" />}
              {g}
            </button>
          ))}
        </div>
      ),
      valid: goals.length > 0,
    },
    {
      title: "Any experience with CBT?",
      body: "This helps us pace the guidance.",
      content: (
        <div className="grid gap-2">
          {EXPERIENCE.map((e) => (
            <button
              key={e.key}
              onClick={() => setExperience(e.key)}
              className={`rounded-2xl border p-4 text-left transition ${experience === e.key ? "border-primary bg-primary/5" : "bg-card hover:bg-muted"}`}
            >
              <p className="font-medium">{e.label}</p>
              <p className="text-sm text-muted-foreground">{e.body}</p>
            </button>
          ))}
        </div>
      ),
      valid: true,
    },
    {
      title: "How should your coach speak to you?",
      body: "You can change this anytime in settings.",
      content: (
        <div className="grid gap-2 sm:grid-cols-2">
          {TONES.map((t) => (
            <button
              key={t.key}
              onClick={() => setTone(t.key)}
              className={`rounded-2xl border p-4 text-left transition ${tone === t.key ? "border-primary bg-primary/5" : "bg-card hover:bg-muted"}`}
            >
              <p className="font-medium">{t.label}</p>
              <p className="text-sm text-muted-foreground">{t.body}</p>
            </button>
          ))}
        </div>
      ),
      valid: true,
    },
    {
      title: "When should we gently remind you?",
      body: "A daily nudge for your check-in.",
      content: (
        <input
          type="time"
          value={reminder}
          onChange={(e) => setReminder(e.target.value)}
          className="w-full rounded-2xl border bg-background px-4 py-3 text-base"
        />
      ),
      valid: true,
    },
  ];

  const current = steps[step];
  const isLast = step === steps.length - 1;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex items-center justify-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <span className="font-display text-xl font-semibold">Solace</span>
        </div>
        <div className="mb-6 flex gap-1">
          {steps.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition ${i <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </div>
        <div className="glass rounded-3xl p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <h1 className="font-display text-3xl">{current.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">{current.body}</p>
              <div className="mt-6">{current.content}</div>
            </motion.div>
          </AnimatePresence>
          <div className="mt-8 flex items-center justify-between">
            <button
              onClick={() => setStep(Math.max(0, step - 1))}
              disabled={step === 0}
              className="text-sm text-muted-foreground disabled:opacity-30"
            >
              Back
            </button>
            {isLast ? (
              <button
                onClick={finish}
                disabled={saving || !current.valid}
                className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                Finish setup <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={() => setStep(step + 1)}
                disabled={!current.valid}
                className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                Continue <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
