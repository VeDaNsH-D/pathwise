"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  downloadPlanIcs,
  generatePlan,
  getTodayPlan,
  listPlans,
  updatePlanItem,
  type Plan,
  type PlanItem,
  type User,
} from "@/lib/api";

function PlannerContent({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [goal, setGoal] = useState("");
  const [examDate, setExamDate] = useState("");
  const [dailyHours, setDailyHours] = useState(
    String(user.profile?.daily_hours ?? 2),
  );
  const [weakTopics, setWeakTopics] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: todayItems = [] } = useQuery({
    queryKey: ["plan-today"],
    queryFn: getTodayPlan,
  });

  const { data: plans = [] } = useQuery({
    queryKey: ["plans"],
    queryFn: listPlans,
  });

  const genMutation = useMutation({
    mutationFn: () =>
      generatePlan({
        goal,
        exam_date: examDate || undefined,
        daily_hours: Number(dailyHours) || 2,
        weak_topics: weakTopics
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      setError(null);
      setGoal("");
      setWeakTopics("");
      queryClient.invalidateQueries({ queryKey: ["plans"] });
      queryClient.invalidateQueries({ queryKey: ["plan-today"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (err: Error) => setError(err.message),
  });

  const itemMutation = useMutation({
    mutationFn: ({
      id,
      status,
      quality,
    }: {
      id: string;
      status: "completed" | "missed";
      quality?: number;
    }) => updatePlanItem(id, status, quality),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["plans"] });
      queryClient.invalidateQueries({ queryKey: ["plan-today"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });

  function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!goal.trim()) return;
    genMutation.mutate();
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Study Planner &amp; Spaced Repetition
          </h1>
          <p className="text-sm text-slate-500">
            Break down exam goals into scheduled sessions with automatic SM-2
            revision.
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:grid-cols-2 lg:grid-cols-4"
        >
          <Input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Goal (e.g. Ace Algorithms Final)"
            required
            className="sm:col-span-2"
          />
          <Input
            type="date"
            aria-label="Exam date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
          />
          <Input
            type="number"
            min={0.5}
            max={16}
            step={0.5}
            value={dailyHours}
            onChange={(e) => setDailyHours(e.target.value)}
            placeholder="Hours / day"
          />
          <Input
            value={weakTopics}
            onChange={(e) => setWeakTopics(e.target.value)}
            placeholder="Weak topics (comma-separated, optional)"
            className="sm:col-span-2 lg:col-span-3"
          />
          <Button type="submit" disabled={genMutation.isPending}>
            {genMutation.isPending ? "Generating..." : "Generate Plan"}
          </Button>
          {error && (
            <p className="text-xs text-destructive sm:col-span-2">{error}</p>
          )}
        </form>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Today's View */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h2 className="text-base font-semibold text-slate-900">
              Today&apos;s Study Sessions
            </h2>
            <p className="text-xs text-slate-500">
              Complete sessions to schedule SM-2 revisions, or mark missed to
              auto-reschedule.
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {todayItems.length === 0 && (
                <li className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No sessions scheduled for today. Generate a plan above!
                </li>
              )}
              {todayItems.map((item: PlanItem) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 p-3"
                >
                  <div>
                    <p className="font-medium text-slate-800">{item.topic}</p>
                    <p className="text-xs text-slate-500">
                      {item.duration_minutes} min •{" "}
                      <span className="capitalize">{item.status}</span>
                      {item.next_review_at
                        ? ` • Next review: ${new Date(item.next_review_at).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  {item.status === "pending" && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="xs"
                        onClick={() =>
                          itemMutation.mutate({
                            id: item.id,
                            status: "completed",
                            quality: 5,
                          })
                        }
                        disabled={itemMutation.isPending}
                      >
                        Done
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          itemMutation.mutate({
                            id: item.id,
                            status: "missed",
                          })
                        }
                        disabled={itemMutation.isPending}
                      >
                        Missed
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* All Plans */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h2 className="text-base font-semibold text-slate-900">
              Your Study Plans
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              {plans.length === 0 && (
                <li className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No plans generated yet.
                </li>
              )}
              {plans.map((plan: Plan) => (
                <li
                  key={plan.id}
                  className="rounded-xl border border-slate-200/80 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {plan.goal}
                      </p>
                      <p className="text-xs text-slate-500">
                        {plan.start_date} &rarr; {plan.end_date} •{" "}
                        {plan.items.length} sessions
                      </p>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => downloadPlanIcs(plan.id)}
                    >
                      Export .ics
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

export default function PlannerPage() {
  return <AuthGuard>{(user) => <PlannerContent user={user} />}</AuthGuard>;
}
