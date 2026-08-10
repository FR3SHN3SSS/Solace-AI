import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { clearMessages, listMessages, sendCoachMessage } from "@/features/coach/functions";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Eraser, Loader2, Send, ShieldAlert } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/coach/$id")({ component: CoachThread });

const SUGGESTED_PROMPTS = [
  "I've been feeling anxious about work.",
  "Help me reframe a negative thought.",
  "I'm having trouble sleeping — what can I try?",
  "I feel stuck and unmotivated today.",
];

function CoachThread() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [crisisShown, setCrisisShown] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listFn = useServerFn(listMessages);
  const sendFn = useServerFn(sendCoachMessage);
  const clearFn = useServerFn(clearMessages);

  const { data: messages } = useQuery({
    queryKey: ["messages", id],
    queryFn: () => listFn({ data: { conversationId: id } }),
  });

  useEffect(() => {
    inputRef.current?.focus();
  }, [id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = useMutation({
    mutationFn: async (content: string) => {
      const { data: profile } = await supabase.from("profiles").select("ai_tone").maybeSingle();
      return sendFn({ data: { conversationId: id, content, tone: profile?.ai_tone ?? "gentle" } });
    },
    onSuccess: (res) => {
      if (res.crisis) setCrisisShown(true);
      qc.invalidateQueries({ queryKey: ["messages", id] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      setTimeout(() => inputRef.current?.focus(), 100);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  function submit() {
    const text = input.trim();
    if (!text) return;
    // optimistic: clear input immediately
    setInput("");
    // add optimistic user message
    qc.setQueryData<Array<{ id: string; role: string; content: string; created_at: string }>>(
      ["messages", id],
      (prev) => [
        ...(prev ?? []),
        {
          id: "temp-" + Date.now(),
          role: "user",
          content: text,
          created_at: new Date().toISOString(),
        },
      ],
    );
    send.mutate(text);
  }

  function sendPrompt(text: string) {
    if (!text.trim()) return;
    qc.setQueryData<Array<{ id: string; role: string; content: string; created_at: string }>>(
      ["messages", id],
      (prev) => [
        ...(prev ?? []),
        {
          id: "temp-" + Date.now(),
          role: "user",
          content: text,
          created_at: new Date().toISOString(),
        },
      ],
    );
    send.mutate(text);
  }

  const clear = useMutation({
    mutationFn: () => clearFn({ data: { conversationId: id } }),
    onSuccess: () => {
      setCrisisShown(false);
      qc.setQueryData(["messages", id], []);
      qc.invalidateQueries({ queryKey: ["messages", id] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      toast.success("Conversation cleared");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const isEmpty = (messages ?? []).length === 0;

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link to="/coach" className="rounded-full p-2 hover:bg-muted">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="font-display text-xl">Session with Solace</h1>
        </div>
        {!isEmpty && (
          <button
            onClick={() => {
              if (confirm("Clear all messages in this conversation?")) clear.mutate();
            }}
            disabled={clear.isPending}
            className="flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted"
          >
            <Eraser className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </header>

      {crisisShown && (
        <div className="mb-3 flex gap-3 rounded-3xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <ShieldAlert className="h-5 w-5 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold">You matter, and support is available.</p>
            <p className="mt-1 text-muted-foreground">
              If you're in crisis, please reach out: 988 (US), Samaritans 116 123 (UK/EU), or your
              local emergency services. Consider contacting a trusted person or professional right
              now.
            </p>
          </div>
        </div>
      )}

      <div className="glass flex-1 overflow-y-auto rounded-3xl p-6">
        {isEmpty && !send.isPending && (
          <div className="flex h-full items-center justify-center">
            <div className="w-full max-w-md text-center">
              <p className="font-display text-2xl">I'm here with you.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Share what's on your mind, or try one of these:
              </p>
              <div className="mt-4 flex flex-col gap-2">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendPrompt(p)}
                    className="rounded-2xl border bg-card px-4 py-2.5 text-left text-sm hover:border-primary hover:bg-primary/5"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="space-y-4">
          {(messages ?? []).map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {m.role === "user" ? (
                <div className="max-w-[80%] rounded-3xl rounded-br-md bg-primary px-4 py-3 text-primary-foreground">
                  <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                </div>
              ) : (
                <div className="prose prose-sm max-w-[85%] text-foreground">
                  <ReactMarkdown>{m.content}</ReactMarkdown>
                </div>
              )}
            </div>
          ))}
          {send.isPending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Solace is thinking…
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="glass mt-3 flex items-end gap-2 rounded-3xl p-3">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="What's on your mind?"
          rows={1}
          className="max-h-40 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
        />
        <button
          onClick={submit}
          disabled={send.isPending || !input.trim()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
