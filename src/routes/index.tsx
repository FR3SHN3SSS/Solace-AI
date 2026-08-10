import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Brain,
  HeartHandshake,
  LineChart,
  Lock,
  MessageCircleHeart,
  Sparkles,
  Wind,
  BookOpen,
  Check,
} from "lucide-react";

export const Route = createFileRoute("/")({ component: Landing });

const features = [
  {
    icon: MessageCircleHeart,
    title: "AI CBT Coach",
    body: "A warm, evidence-informed companion trained on CBT principles. Available whenever you need to think something through.",
  },
  {
    icon: LineChart,
    title: "Daily Mood Tracking",
    body: "Track mood, energy, sleep, and stress. Spot patterns before they spiral.",
  },
  {
    icon: BookOpen,
    title: "Thought Journal",
    body: "Guided CBT thought records that turn spirals into perspective.",
  },
  {
    icon: Wind,
    title: "Breathing & Grounding",
    body: "Short, soothing exercises for the moments in-between.",
  },
  {
    icon: Sparkles,
    title: "Weekly AI Insights",
    body: "Gentle summaries of what's working and where to grow.",
  },
  {
    icon: Lock,
    title: "Privacy First",
    body: "Your data is yours. Export or delete it anytime, no questions asked.",
  },
];

const cbtSteps = [
  { n: "01", title: "Notice", body: "Catch the automatic thought that lit up the feeling." },
  { n: "02", title: "Examine", body: "Weigh the evidence, kindly. What holds up? What doesn't?" },
  { n: "03", title: "Reframe", body: "Craft a truer, more compassionate way of seeing it." },
  { n: "04", title: "Act", body: "One small, values-aligned step forward." },
];

const testimonials = [
  {
    name: "Maya, 29",
    quote: "It's like a therapist's toolkit in my pocket. I feel calmer within minutes.",
  },
  {
    name: "Jordan, 34",
    quote: "The daily mood check-ins have completely changed how I understand my anxiety.",
  },
  {
    name: "Sam, 42",
    quote: "Affordable, thoughtful, and never preachy. I actually look forward to using it.",
  },
];

const faqs = [
  {
    q: "Is Solace a replacement for therapy?",
    a: "No. Solace is an evidence-informed companion for daily practice — not a substitute for a licensed clinician. If you're in crisis, please reach out to a professional or emergency service.",
  },
  {
    q: "How is my data protected?",
    a: "Everything is stored per-user with row-level security. You can export or permanently delete your data anytime from Settings.",
  },
  {
    q: "What is CBT?",
    a: "Cognitive Behavioral Therapy is a widely researched, structured approach to noticing and reshaping unhelpful thought patterns and behaviors.",
  },
  {
    q: "Do I need to pay to start?",
    a: "No — the core companion is free. Optional premium unlocks deeper insights and unlimited coach sessions.",
  },
];

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <span className="font-display text-xl font-semibold">Solace</span>
        </Link>
        <nav className="hidden gap-8 text-sm text-muted-foreground md:flex">
          <a href="#how" className="hover:text-foreground">
            How it works
          </a>
          <a href="#features" className="hover:text-foreground">
            Features
          </a>
          <a href="#pricing" className="hover:text-foreground">
            Pricing
          </a>
          <a href="#faq" className="hover:text-foreground">
            FAQ
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/auth" className="text-sm text-muted-foreground hover:text-foreground">
            Sign in
          </Link>
          <Link
            to="/auth"
            search={{ mode: "signup" } as never}
            className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Get started
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-7xl px-6 pb-20 pt-10 text-center md:pt-20">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border bg-card/60 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" /> Evidence-informed. Never a replacement for care.
          </div>
          <h1 className="mx-auto mt-6 max-w-3xl font-display text-5xl font-semibold leading-[1.05] md:text-7xl">
            Your daily <span className="italic text-primary">CBT companion</span>.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
            Solace is a warm, private AI coach that helps you practice cognitive behavioral therapy
            techniques, track your mood, and build healthier patterns — for the price of a coffee a
            week.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/auth"
              search={{ mode: "signup" } as never}
              className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 hover:opacity-90"
            >
              Get started free
            </Link>
            <a
              href="#how"
              className="rounded-full border bg-card/50 px-6 py-3 text-sm font-medium backdrop-blur hover:bg-card"
            >
              See how it works
            </a>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            No credit card. Cancel anytime. Delete your data anytime.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="mx-auto mt-16 max-w-5xl"
        >
          <div className="glass rounded-3xl p-4 shadow-2xl shadow-primary/10">
            <div className="grid gap-4 rounded-2xl bg-background/60 p-6 md:grid-cols-3">
              <StatCard
                label="Today's mood"
                value="7.2"
                trend="+0.6 vs last week"
                tint="lavender"
              />
              <StatCard label="Current streak" value="12 days" trend="Longest yet 🌱" tint="sage" />
              <StatCard label="Sessions this week" value="4" trend="On pace with goal" tint="sky" />
            </div>
          </div>
        </motion.div>
      </section>

      {/* How CBT works */}
      <section id="how" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="text-sm font-medium text-primary">How it works</p>
          <h2 className="mt-2 font-display text-4xl md:text-5xl">
            A gentle CBT loop, guided daily.
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {cbtSteps.map((s) => (
            <div key={s.n} className="glass rounded-3xl p-6">
              <div className="font-display text-3xl text-primary/70">{s.n}</div>
              <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="text-sm font-medium text-primary">Features</p>
          <h2 className="mt-2 font-display text-4xl md:text-5xl">
            Everything you need, nothing that shames.
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="glass rounded-3xl p-6 transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="grid gap-4 md:grid-cols-3">
          {testimonials.map((t) => (
            <blockquote key={t.name} className="glass rounded-3xl p-6">
              <p className="font-display text-lg leading-snug">"{t.quote}"</p>
              <footer className="mt-4 text-sm text-muted-foreground">— {t.name}</footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-5xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="text-sm font-medium text-primary">Pricing</p>
          <h2 className="mt-2 font-display text-4xl md:text-5xl">Simple, affordable, honest.</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass rounded-3xl p-8">
            <h3 className="font-display text-2xl">Free</h3>
            <p className="mt-1 text-sm text-muted-foreground">Start your practice</p>
            <div className="mt-6 font-display text-5xl">$0</div>
            <ul className="mt-6 space-y-2 text-sm">
              {["Mood tracking", "3 coach sessions / day", "Thought records", "Basic insights"].map(
                (x) => (
                  <li key={x} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-primary" />
                    {x}
                  </li>
                ),
              )}
            </ul>
            <Link
              to="/auth"
              search={{ mode: "signup" } as never}
              className="mt-8 block rounded-full border bg-card px-5 py-3 text-center text-sm font-medium"
            >
              Start free
            </Link>
          </div>
          <div className="glass rounded-3xl border-primary/40 p-8 ring-2 ring-primary/30">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl">Plus</h3>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                Most loved
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">Unlimited daily practice</p>
            <div className="mt-6 font-display text-5xl">
              $6<span className="text-lg text-muted-foreground">/mo</span>
            </div>
            <ul className="mt-6 space-y-2 text-sm">
              {[
                "Unlimited coach sessions",
                "Weekly AI insights",
                "Advanced analytics",
                "Priority guidance",
                "Data export",
              ].map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-primary" />
                  {x}
                </li>
              ))}
            </ul>
            <Link
              to="/auth"
              search={{ mode: "signup" } as never}
              className="mt-8 block rounded-full bg-primary px-5 py-3 text-center text-sm font-semibold text-primary-foreground"
            >
              Get Plus
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="text-sm font-medium text-primary">FAQ</p>
          <h2 className="mt-2 font-display text-4xl md:text-5xl">Good questions.</h2>
        </div>
        <div className="space-y-3">
          {faqs.map((f) => (
            <details key={f.q} className="group glass rounded-2xl p-5">
              <summary className="flex cursor-pointer items-center justify-between font-medium">
                {f.q}
                <span className="text-primary transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-5xl px-6 py-20">
        <div className="glass rounded-3xl p-12 text-center">
          <Brain className="mx-auto h-8 w-8 text-primary" />
          <h2 className="mt-4 font-display text-4xl">Begin with today's small step.</h2>
          <p className="mx-auto mt-3 max-w-lg text-muted-foreground">
            Two minutes a day, a kinder mind over weeks.
          </p>
          <Link
            to="/auth"
            search={{ mode: "signup" } as never}
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Get started free
          </Link>
        </div>
      </section>

      <footer className="mx-auto max-w-7xl px-6 pb-12 pt-8 text-center text-sm text-muted-foreground">
        <p>
          Solace · Not a substitute for professional care. If you're in crisis, please contact local
          emergency services.
        </p>
        <p className="mt-2">© {new Date().getFullYear()} Solace. All rights reserved.</p>
      </footer>
    </div>
  );
}

function StatCard({
  label,
  value,
  trend,
  tint,
}: {
  label: string;
  value: string;
  trend: string;
  tint: "lavender" | "sage" | "sky";
}) {
  const bg = tint === "lavender" ? "bg-lavender/40" : tint === "sage" ? "bg-sage/40" : "bg-sky/40";
  return (
    <div className={`rounded-2xl ${bg} p-5`}>
      <p className="text-xs uppercase tracking-wide text-foreground/60">{label}</p>
      <p className="mt-2 font-display text-3xl">{value}</p>
      <p className="mt-1 text-xs text-foreground/60">{trend}</p>
    </div>
  );
}
