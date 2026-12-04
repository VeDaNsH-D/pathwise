"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { getTopicTheme, TopicCover } from "@/components/topic-cover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getDashboardSummary, submitFeedback, type User } from "@/lib/api";

function DashboardContent({ user }: { user: User }) {
  const [productRating, setProductRating] = useState(5);
  const [productComment, setProductComment] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const { data: summary } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: getDashboardSummary,
  });

  const feedbackMutation = useMutation({
    mutationFn: submitFeedback,
    onSuccess: () => {
      setFeedbackSent(true);
      setProductComment("");
    },
  });

  function handleProductFeedback(e: FormEvent) {
    e.preventDefault();
    feedbackMutation.mutate({
      target_type: "product",
      rating: productRating,
      comment: productComment || null,
    });
  }

  // Dynamic modules derived from user's subjects or recommended courses
  const subjects = user.profile?.subjects ?? [];
  const moduleCards =
    subjects.length > 0
      ? subjects.slice(0, 3).map((subj) => ({
          title: subj,
          subtitle: getTopicTheme(subj).category,
          href: `/recommendations?topic=${encodeURIComponent(subj)}`,
        }))
      : (summary?.recommended_resources ?? []).slice(0, 3).map((res) => ({
          title: res.title,
          subtitle: res.provider,
          href: "/recommendations",
        }));

  const weeklyMinutes = (summary?.weekly_activity ?? []).reduce(
    (acc, pt) => acc + pt.minutes,
    0,
  );
  const todayPlan = summary?.today_plan ?? [];
  const completedToday = todayPlan.filter((i) => i.status === "completed").length;
  const todayPct =
    todayPlan.length > 0
      ? Math.round((completedToday / todayPlan.length) * 100)
      : 0;

  // Current month calendar grid
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthLabel = now.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Mon=0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayDay = now.getDate();

  const scheduledDays = new Set(
    todayPlan
      .map((item) => new Date(item.scheduled_at))
      .filter((d) => d.getFullYear() === year && d.getMonth() === month)
      .map((d) => d.getDate()),
  );

  const calendarCells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <AppShell
      user={user}
      darkCanvas
      headerActions={
        <div className="hidden items-center gap-1.5 sm:flex">
          <Link
            href="/tutor"
            className="rounded-lg bg-[#635bff] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#5249f5]"
          >
            AI Tutor
          </Link>
          <Link
            href="/recommendations"
            className="rounded-lg bg-[#1c1d24] px-3 py-1.5 text-xs text-zinc-300 transition hover:text-white"
          >
            Discover
          </Link>
          <Link
            href="/visuals"
            className="rounded-lg bg-[#1c1d24] px-3 py-1.5 text-xs text-zinc-300 transition hover:text-white"
          >
            Visuals
          </Link>
          <Link
            href="/planner"
            className="rounded-lg bg-[#1c1d24] px-3 py-1.5 text-xs text-zinc-300 transition hover:text-white"
          >
            Planner
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Top Row: Continue Learning (Subjects/Modules) + Calendar */}
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <section className="rounded-2xl border border-white/10 bg-[#131929] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Continue Learning
              </h2>
              <Link
                href="/recommendations"
                className="text-xs font-medium text-indigo-400 hover:underline"
              >
                Explore all
              </Link>
            </div>

            {moduleCards.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0e1320] p-8 text-center">
                <p className="text-sm text-zinc-300">
                  Add your subjects in Study Profile to generate personalized
                  topic cards.
                </p>
                <Link
                  href="/onboarding"
                  className="mt-3 rounded-lg bg-[#635bff] px-4 py-2 text-xs font-semibold text-white"
                >
                  Set Subjects
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                {moduleCards.map((mod) => (
                  <Link
                    key={mod.title}
                    href={mod.href}
                    className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#0e1320] p-3 transition hover:border-[#635bff]/60"
                  >
                    <TopicCover topic={mod.title} />
                    <div className="mt-3 space-y-1">
                      <p className="text-[11px] font-medium text-indigo-300">
                        {mod.subtitle}
                      </p>
                      <h3 className="line-clamp-2 text-sm font-semibold text-white group-hover:text-indigo-200">
                        {mod.title}
                      </h3>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Real Month Calendar */}
          <section className="rounded-2xl border border-white/10 bg-[#131929] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Calendar</h2>
              <span className="text-xs text-zinc-400">{monthLabel}</span>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-zinc-500">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <span key={d} className="py-1 font-medium">
                  {d}
                </span>
              ))}
              {calendarCells.map((day, idx) => {
                if (day === null) return <span key={`empty-${idx}`} />;
                const isToday = day === todayDay;
                const hasSession = scheduledDays.has(day);
                return (
                  <span
                    key={day}
                    className={`relative mx-auto flex size-7 items-center justify-center rounded-full text-xs ${
                      isToday
                        ? "bg-[#635bff] font-bold text-white"
                        : "text-zinc-300"
                    }`}
                  >
                    {day}
                    {hasSession && !isToday && (
                      <span className="absolute bottom-0.5 size-1 rounded-full bg-emerald-400" />
                    )}
                  </span>
                );
              })}
            </div>
          </section>
        </div>

        {/* Middle Row: Weekly Activity + Profile/Feedback + Today's Plan */}
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Weekly Activity Area Chart */}
          <section className="rounded-2xl border border-white/10 bg-[#131929] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Weekly Activity
              </h2>
              <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-zinc-400">
                Last 7 days
              </span>
            </div>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary?.weekly_activity ?? []}>
                  <defs>
                    <linearGradient id="pwActivity" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#635bff" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#635bff" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="label" fontSize={11} stroke="#64748b" />
                  <YAxis fontSize={11} width={28} stroke="#64748b" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e1320",
                      borderColor: "rgba(255,255,255,0.1)",
                      borderRadius: 8,
                      color: "#fff",
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="minutes"
                    stroke="#818cf8"
                    strokeWidth={2}
                    fill="url(#pwActivity)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2 border-t border-white/10 pt-3 text-center">
              <div>
                <p className="text-[11px] text-zinc-400">Minutes</p>
                <p className="text-sm font-bold text-white">{weeklyMinutes}m</p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Docs</p>
                <p className="text-sm font-bold text-white">
                  {summary?.topics_summary.mastered ?? 0}/
                  {summary?.topics_summary.total_documents ?? 0}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Chats</p>
                <p className="text-sm font-bold text-white">
                  {summary?.recent_chats.length ?? 0}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Streak</p>
                <p className="text-sm font-bold text-white">
                  {summary?.learning_streak ?? 0}d
                </p>
              </div>
            </div>
          </section>

          {/* Recent Tutor Chats & Product Feedback */}
          <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131929] p-5">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">
                  Recent Tutor Chats
                </h2>
                <Link
                  href="/tutor"
                  className="text-xs font-medium text-indigo-400 hover:underline"
                >
                  Open Tutor
                </Link>
              </div>
              <ul className="space-y-2 text-xs">
                {(!summary || summary.recent_chats.length === 0) && (
                  <li className="rounded-xl bg-[#0e1320] p-3 text-zinc-400">
                    No tutor chats yet. Ask a question to get started.
                  </li>
                )}
                {summary?.recent_chats.slice(0, 3).map((chat) => (
                  <li key={chat.id}>
                    <Link
                      href={`/tutor?conversation=${chat.id}`}
                      className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0e1320] px-3 py-2 text-zinc-200 transition hover:border-[#635bff]/50"
                    >
                      <span className="truncate font-medium">{chat.title}</span>
                      <span className="ml-2 shrink-0 text-[11px] text-zinc-400">
                        {chat.message_count} msgs
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <form
              onSubmit={handleProductFeedback}
              className="mt-4 space-y-2 border-t border-white/10 pt-3"
            >
              <p className="text-xs font-medium text-zinc-300">
                Quick Product Feedback
              </p>
              <div className="flex gap-2">
                <select
                  aria-label="Rating"
                  value={productRating}
                  onChange={(e) => setProductRating(Number(e.target.value))}
                  className="h-8 rounded-lg border border-white/10 bg-[#0e1320] px-2 text-xs text-white"
                >
                  <option value={5}>5★</option>
                  <option value={4}>4★</option>
                  <option value={3}>3★</option>
                  <option value={2}>2★</option>
                  <option value={1}>1★</option>
                </select>
                <Input
                  value={productComment}
                  onChange={(e) => {
                    setProductComment(e.target.value);
                    setFeedbackSent(false);
                  }}
                  placeholder="Feedback..."
                  className="h-8 border-white/10 bg-[#0e1320] text-xs text-white"
                />
                <Button
                  type="submit"
                  size="xs"
                  disabled={feedbackMutation.isPending}
                >
                  Send
                </Button>
              </div>
              {feedbackSent && (
                <p className="text-[11px] text-emerald-400">
                  Thanks for your feedback!
                </p>
              )}
            </form>
          </section>

          {/* Upcoming / Today's Plan */}
          <section className="rounded-2xl border border-white/10 bg-[#131929] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Today&apos;s Study Plan
              </h2>
              <Link
                href="/planner"
                className="text-xs font-medium text-indigo-400 hover:underline"
              >
                Open Planner
              </Link>
            </div>
            <ul className="space-y-2.5 text-xs">
              {todayPlan.length === 0 && (
                <li className="rounded-xl bg-[#0e1320] p-4 text-zinc-400">
                  No sessions scheduled for today. Generate a plan in Study
                  Planner!
                </li>
              )}
              {todayPlan.slice(0, 4).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#0e1320] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">
                      {item.topic}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {item.duration_minutes} min •{" "}
                      <span className="capitalize">{item.status}</span>
                    </p>
                  </div>
                  <span
                    className={`size-2 shrink-0 rounded-full ${
                      item.status === "completed"
                        ? "bg-emerald-400"
                        : "bg-[#635bff]"
                    }`}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Bottom Daily Goal Banner */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#241b57] via-[#34267a] to-[#4b3fc6] p-5 text-white">
          <div className="space-y-1">
            <p className="text-xs font-medium text-indigo-200">Daily Goal</p>
            <h2 className="text-lg font-bold">
              {user.profile?.daily_hours ?? 2}h / day •{" "}
              {user.profile?.goals ?? "Learn a little every day"}
            </h2>
            <p className="text-xs text-indigo-200/80">
              {summary?.learning_streak ?? 0}-day streak •{" "}
              {user.profile?.level ?? "Student"} (
              {user.profile?.preferred_format ?? "mixed"})
            </p>
          </div>

          <div className="w-full max-w-xs space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-indigo-200">Today&apos;s Sessions</span>
              <span className="font-semibold">
                {completedToday} / {todayPlan.length} ({todayPct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${todayPct}%` }}
              />
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function DashboardPage() {
  return <AuthGuard>{(user) => <DashboardContent user={user} />}</AuthGuard>;
}
