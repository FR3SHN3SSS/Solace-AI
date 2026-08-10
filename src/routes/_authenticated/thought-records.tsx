import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Trash2, Brain, Pencil, X } from "lucide-react";

export const Route = createFileRoute("/_authenticated/thought-records")({
  component: ThoughtsPage,
});

type FieldDef = { key: string; label: string; placeholder: string; type?: "number" };
const FIELDS: FieldDef[] = [
  {
    key: "situation",
    label: "Situation",
    placeholder: "What happened? Where, when, who was there?",
  },
  {
    key: "automatic_thought",
    label: "Automatic thought",
    placeholder: "The thought that popped up in your mind.",
  },
  { key: "emotion", label: "Emotion", placeholder: "Anxious, sad, angry, ashamed…" },
  {
    key: "emotion_intensity",
    label: "Emotion intensity (0–100)",
    type: "number",
    placeholder: "70",
  },
  {
    key: "evidence_for",
    label: "Evidence supporting the thought",
    placeholder: "What facts back it up?",
  },
  {
    key: "evidence_against",
    label: "Evidence against the thought",
    placeholder: "What facts don't fit?",
  },
  {
    key: "alternative_thought",
    label: "Alternative, balanced thought",
    placeholder: "A truer, kinder view.",
  },
  {
    key: "new_emotion",
    label: "New emotion (after reframing)",
    placeholder: "How do you feel now?",
  },
  { key: "new_intensity", label: "New intensity (0–100)", type: "number", placeholder: "40" },
];

type FormState = Record<string, string>;

function ThoughtsPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>({});
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: records } = useQuery({
    queryKey: ["thought-records"],
    queryFn: async () => {
      const { data } = await supabase
        .from("thought_records")
        .select("*")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  function resetForm() {
    setForm({});
    setEditingId(null);
  }

  function loadInto(r: Record<string, unknown>) {
    const next: FormState = {};
    FIELDS.forEach((f) => {
      const v = r[f.key];
      if (v !== null && v !== undefined) next[f.key] = String(v);
    });
    setForm(next);
    setEditingId(r.id as string);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const save = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      if (!form.situation?.trim() || !form.automatic_thought?.trim())
        throw new Error("Situation and thought are required");
      const payload = {
        user_id: user.user.id,
        situation: form.situation,
        automatic_thought: form.automatic_thought,
        emotion: form.emotion || null,
        emotion_intensity: form.emotion_intensity ? parseInt(form.emotion_intensity) : null,
        evidence_for: form.evidence_for || null,
        evidence_against: form.evidence_against || null,
        alternative_thought: form.alternative_thought || null,
        new_emotion: form.new_emotion || null,
        new_intensity: form.new_intensity ? parseInt(form.new_intensity) : null,
      };
      if (editingId) {
        const { error } = await supabase
          .from("thought_records")
          .update(payload)
          .eq("id", editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("thought_records").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editingId ? "Record updated" : "Thought record saved");
      resetForm();
      qc.invalidateQueries({ queryKey: ["thought-records"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("thought_records").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, id) => {
      if (editingId === id) resetForm();
      qc.invalidateQueries({ queryKey: ["thought-records"] });
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 font-display text-4xl">
          <Brain className="h-8 w-8 text-primary" /> Thought record
        </h1>
        <p className="text-muted-foreground">
          Turn a spiral into perspective. Answer as much as you can.
        </p>
      </header>

      <div className="glass space-y-4 rounded-3xl p-6">
        {editingId && (
          <div className="flex items-center justify-between rounded-2xl bg-primary/10 px-3 py-2 text-xs text-primary">
            <span>Editing an existing record</span>
            <button onClick={resetForm} className="flex items-center gap-1 hover:opacity-80">
              <X className="h-3 w-3" /> Cancel
            </button>
          </div>
        )}
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label className="mb-1 block text-sm font-medium">{f.label}</label>
            {f.type === "number" ? (
              <input
                type="number"
                min={0}
                max={100}
                value={form[f.key] ?? ""}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                className="w-full rounded-2xl border bg-background px-3 py-2 text-sm"
              />
            ) : (
              <textarea
                value={form[f.key] ?? ""}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                className="min-h-16 w-full rounded-2xl border bg-background px-3 py-2 text-sm"
              />
            )}
          </div>
        ))}
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {editingId ? "Update record" : "Save record"}
        </button>
      </div>

      <div className="space-y-3">
        {(records ?? []).map((r) => (
          <article key={r.id} className="glass rounded-3xl p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground">
                  {format(new Date(r.created_at), "MMM d, yyyy · h:mm a")}
                </p>
                <p className="mt-1 font-display text-lg">{r.situation}</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => loadInto(r)}
                  aria-label="Edit"
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => del.mutate(r.id)}
                  aria-label="Delete"
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
              <Field label="Automatic thought" value={r.automatic_thought} />
              <Field
                label={`Emotion${r.emotion_intensity ? ` (${r.emotion_intensity}%)` : ""}`}
                value={r.emotion}
              />
              <Field label="Evidence for" value={r.evidence_for} />
              <Field label="Evidence against" value={r.evidence_against} />
              <Field label="Alternative thought" value={r.alternative_thought} highlight />
              <Field
                label={`New emotion${r.new_intensity ? ` (${r.new_intensity}%)` : ""}`}
                value={r.new_emotion}
              />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  highlight,
}: {
  label: string;
  value?: string | null;
  highlight?: boolean;
}) {
  if (!value) return null;
  return (
    <div
      className={`rounded-2xl p-3 ${highlight ? "bg-primary/5 ring-1 ring-primary/20" : "bg-muted/50"}`}
    >
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1">{value}</p>
    </div>
  );
}
