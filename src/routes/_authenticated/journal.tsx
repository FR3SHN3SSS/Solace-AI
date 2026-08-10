import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/journal")({ component: JournalPage });

function JournalPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const { data: entries } = useQuery({
    queryKey: ["journal"],
    queryFn: async () => {
      const { data } = await supabase
        .from("journal_entries")
        .select("*")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not signed in");
      const { error } = await supabase.from("journal_entries").insert({
        user_id: user.user.id,
        title: title || null,
        content,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Saved");
      setTitle("");
      setContent("");
      qc.invalidateQueries({ queryKey: ["journal"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("journal_entries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["journal"] }),
  });

  const prompts = [
    "What am I feeling right now, and where do I feel it?",
    "What went well today, even briefly?",
    "What thought keeps returning today?",
    "If a kind friend were here, what would they say?",
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-4xl">Journal</h1>
        <p className="text-muted-foreground">Free your mind onto the page.</p>
      </header>

      <div className="glass rounded-3xl p-6">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (optional)"
          className="w-full rounded-2xl border-transparent bg-transparent px-1 py-2 font-display text-2xl outline-none"
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="What's on your mind?"
          className="mt-2 min-h-48 w-full rounded-2xl border bg-background p-4 text-base"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {prompts.map((p) => (
            <button
              key={p}
              onClick={() => setContent((c) => (c ? c + "\n\n" + p + "\n" : p + "\n"))}
              className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground hover:bg-muted"
            >
              + {p}
            </button>
          ))}
        </div>
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending || !content.trim()}
          className="mt-4 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Save entry
        </button>
      </div>

      <div className="space-y-3">
        {(entries ?? []).length === 0 ? (
          <div className="glass rounded-3xl p-8 text-center text-sm text-muted-foreground">
            No entries yet. Your first page is the hardest.
          </div>
        ) : (
          (entries ?? []).map((e) => (
            <article key={e.id} className="glass rounded-3xl p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  {e.title && <h2 className="font-display text-xl">{e.title}</h2>}
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(e.created_at), "EEEE, MMMM d · h:mm a")}
                  </p>
                </div>
                <button
                  onClick={() => del.mutate(e.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm">{e.content}</p>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
