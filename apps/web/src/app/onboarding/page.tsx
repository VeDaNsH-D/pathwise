"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ApiError,
  deleteAccount,
  submitOnboarding,
  type PreferredFormat,
  type User,
} from "@/lib/api";

function OnboardingForm({ user }: { user: User }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [level, setLevel] = useState(user.profile?.level ?? "Undergraduate");
  const [subjectsText, setSubjectsText] = useState(
    user.profile?.subjects.join(", ") ?? "",
  );
  const [goals, setGoals] = useState(user.profile?.goals ?? "");
  const [preferredFormat, setPreferredFormat] = useState<PreferredFormat>(
    user.profile?.preferred_format ?? "mixed",
  );
  const [dailyHours, setDailyHours] = useState(
    String(user.profile?.daily_hours ?? 2),
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const subjects = subjectsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjects.length === 0) {
      setError("Please enter at least one subject.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await submitOnboarding({
        level,
        subjects,
        goals,
        preferred_format: preferredFormat,
        daily_hours: Number(dailyHours) || 1,
      });
      queryClient.setQueryData(["me"], updated);
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save onboarding.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell user={user}>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1d1836] via-[#34267a] to-[#635bff] p-6 text-white shadow-sm">
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              Study Profile
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Personalize your learning path
            </h1>
            <p className="mt-1 text-sm text-indigo-100/90">
              Hi {user.name} — tell Pathwise about your study goals so your
              tutor, recommendations, and planner adapt to you.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="level" className="text-xs text-slate-700">
                  Academic level
                </Label>
                <Input
                  id="level"
                  required
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="e.g. High School, Undergraduate, Graduate"
                  className="rounded-xl border-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="subjects" className="text-xs text-slate-700">
                  Subjects (comma-separated)
                </Label>
                <Input
                  id="subjects"
                  required
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  placeholder="e.g. Calculus, Data Structures, Organic Chemistry"
                  className="rounded-xl border-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="goals" className="text-xs text-slate-700">
                  Learning goals
                </Label>
                <Input
                  id="goals"
                  required
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  placeholder="e.g. Prepare for finals in 6 weeks"
                  className="rounded-xl border-slate-200"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="format" className="text-xs text-slate-700">
                    Preferred format
                  </Label>
                  <select
                    id="format"
                    value={preferredFormat}
                    onChange={(e) =>
                      setPreferredFormat(e.target.value as PreferredFormat)
                    }
                    className="flex h-9 w-full rounded-xl border border-slate-200 bg-white px-3 py-1 text-sm text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="mixed">Mixed</option>
                    <option value="video">Video</option>
                    <option value="reading">Reading</option>
                    <option value="practice">Practice</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="hours" className="text-xs text-slate-700">
                    Daily study hours
                  </Label>
                  <Input
                    id="hours"
                    type="number"
                    min={0.5}
                    max={16}
                    step={0.5}
                    required
                    value={dailyHours}
                    onChange={(e) => setDailyHours(e.target.value)}
                    className="rounded-xl border-slate-200"
                  />
                </div>
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-600" role="alert">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Saving..." : "Save and continue"}
                </Button>
                <Link
                  href="/dashboard"
                  className={buttonVariants({ variant: "outline" })}
                >
                  Back to Dashboard
                </Link>
              </div>
            </form>
          </section>
        </div>

        <aside className="space-y-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-slate-900">
              How Pathwise uses this
            </h2>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>
                <strong className="text-slate-800">AI Tutor:</strong> adapts
                explanations to your academic level.
              </li>
              <li>
                <strong className="text-slate-800">Recommendations:</strong>{" "}
                prioritizes your subjects and preferred format.
              </li>
              <li>
                <strong className="text-slate-800">Study Planner:</strong>{" "}
                schedules sessions within your daily hour budget.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-rose-700">
              Privacy &amp; Data Deletion
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Permanently delete your account, uploaded notes, chats, diagrams,
              and study plans.
            </p>
            <Button
              type="button"
              variant="destructive"
              className="mt-4 w-full"
              onClick={async () => {
                await deleteAccount();
                router.replace("/login");
              }}
            >
              Delete My Account &amp; Data
            </Button>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}

export default function OnboardingPage() {
  return <AuthGuard>{(user) => <OnboardingForm user={user} />}</AuthGuard>;
}
