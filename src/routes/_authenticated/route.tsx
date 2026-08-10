import { createFileRoute, Outlet, redirect, Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import {
  HeartHandshake,
  LayoutDashboard,
  MessageCircleHeart,
  LineChart,
  BookOpen,
  Brain,
  Sparkles,
  ListChecks,
  Settings as SettingsIcon,
  LogOut,
  TrendingUp,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarded")
      .eq("id", data.user.id)
      .maybeSingle();
    if (!profile?.onboarded) throw redirect({ to: "/onboarding" });
    return { user: data.user };
  },
  component: AuthedLayout,
});

const nav = [
  { to: "/dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/coach", label: "AI Coach", icon: MessageCircleHeart },
  { to: "/mood", label: "Mood", icon: LineChart },
  { to: "/journal", label: "Journal", icon: BookOpen },
  { to: "/thought-records", label: "Thoughts", icon: Brain },
  { to: "/exercises", label: "Exercises", icon: Sparkles },
  { to: "/habits", label: "Habits", icon: ListChecks },
  { to: "/insights", label: "Insights", icon: TrendingUp },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

function AuthedLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen">
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 lg:px-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <Link to="/dashboard" className="mb-8 flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-2xl bg-primary text-primary-foreground">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-semibold">Solace</span>
          </Link>
          <nav className="space-y-1">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeProps={{ className: "bg-primary/10 text-primary" }}
                className="flex items-center gap-3 rounded-2xl px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <n.icon className="h-4 w-4" /> {n.label}
              </Link>
            ))}
          </nav>
          <button
            onClick={handleSignOut}
            className="mt-6 flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </aside>

        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 px-2 py-2 backdrop-blur lg:hidden">
          <nav className="mx-auto flex max-w-lg items-center justify-between gap-1">
            {nav
              .filter((n) =>
                ["/dashboard", "/coach", "/mood", "/journal", "/settings"].includes(n.to),
              )
              .map((n) => (
                <Link
                  key={n.to}
                  to={n.to}
                  activeProps={{ className: "text-primary" }}
                  className="flex flex-1 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] text-muted-foreground"
                >
                  <n.icon className="h-5 w-5" /> {n.label}
                </Link>
              ))}
          </nav>
        </div>

        <main className="min-w-0 flex-1 pb-24 lg:pb-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
