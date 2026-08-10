import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  createConversation,
  deleteConversation,
  listConversations,
} from "@/features/coach/functions";
import { MessageCircleHeart, Plus, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/coach/")({ component: CoachIndex });

function CoachIndex() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const listFn = useServerFn(listConversations);
  const createFn = useServerFn(createConversation);
  const deleteFn = useServerFn(deleteConversation);

  const { data: convos, isLoading } = useQuery({
    queryKey: ["conversations"],
    queryFn: () => listFn(),
  });

  const create = useMutation({
    mutationFn: async () => createFn({ data: {} }),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: ["conversations"] });
      navigate({ to: "/coach/$id", params: { id: row.id } });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { conversationId: id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["conversations"] }),
  });

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 font-display text-4xl">
            <MessageCircleHeart className="h-8 w-8 text-primary" /> AI Coach
          </h1>
          <p className="text-muted-foreground">
            A warm, evidence-informed companion — not a therapist.
          </p>
        </div>
        <button
          onClick={() => create.mutate()}
          disabled={create.isPending}
          className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> New session
        </button>
      </header>

      {isLoading ? (
        <div className="glass rounded-3xl p-8 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : (convos ?? []).length === 0 ? (
        <div className="glass rounded-3xl p-12 text-center">
          <p className="font-display text-2xl">Ready when you are.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Start a session to talk through a thought, a feeling, or a decision.
          </p>
          <button
            onClick={() => create.mutate()}
            className="mt-6 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Start first session
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {(convos ?? []).map((c) => (
            <li key={c.id} className="glass flex items-center justify-between rounded-2xl p-4">
              <Link to="/coach/$id" params={{ id: c.id }} className="flex-1 min-w-0">
                <p className="truncate font-medium">{c.title}</p>
                <p className="text-xs text-muted-foreground">
                  {format(new Date(c.updated_at), "MMM d, h:mm a")}
                </p>
              </Link>
              <button
                onClick={() => del.mutate(c.id)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
