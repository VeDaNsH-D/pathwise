"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { Button, buttonVariants } from "@/components/ui/button";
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

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <AppShell user={user}>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Left / Main column */}
        <div className="space-y-6">
          {/* Hero Banner inspired by Quantum course player */}
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1d1836] via-[#34267a] to-[#635bff] p-6 text-white shadow-sm md:p-8">
            <div className="relative z-10 max-w-xl space-y-3">
              <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-xs">
                AI Learning Companion
              </span>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Ready to learn, {user.name.split(" ")[0]}?
              </h1>
              <p className="text-sm text-indigo-100/90">
                {user.profile?.goals
                  ? `Goal: ${user.profile.goals}`
                  : "Upload your notes or textbooks and ask questions grounded in your material."}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/tutor"
                  className="inline-flex items-center rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#231b57] shadow-xs transition hover:bg-indigo-50"
                >
                  Launch AI Tutor
                </Link>
                <Link
                  href="/onboarding"
                  className="inline-flex items-center rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/20"
                >
                  Update Study Goals
                </Link>
              </div>
            </div>
          </section>

          {/* Study Details 4-tile strip */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Study Details
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <p className="text-xs text-slate-500">Streak</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {summary?.learning_streak ?? 0} days
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <p className="text-xs text-slate-500">Documents</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {summary?.topics_summary.mastered ?? 0} /{" "}
                  {summary?.topics_summary.total_documents ?? 0}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <p className="text-xs text-slate-500">Skill Level</p>
                <p className="mt-1 truncate text-lg font-bold text-slate-900">
                  {user.profile?.level ?? "Student"}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <p className="text-xs text-slate-500">Daily Target</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {user.profile?.daily_hours ?? 1}h / day
                </p>
              </div>
            </div>
          </section>

          {/* Weekly Activity Chart */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Weekly Study Activity
                </h2>
                <p className="text-xs text-slate-500">
                  Estimated study minutes from tutor sessions (last 7 days)
                </p>
              </div>
              <span className="rounded-full bg-[#635bff]/10 px-2.5 py-1 text-xs font-medium text-[#635bff]">
                Last 7 days
              </span>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary?.weekly_activity ?? []}>
                  <XAxis dataKey="label" fontSize={12} stroke="#64748b" />
                  <YAxis fontSize={12} width={32} stroke="#64748b" />
                  <Tooltip />
                  <Bar dataKey="minutes" fill="#635bff" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Recent Tutor Chats */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Recent Tutor Chats
              </h2>
              <Link
                href="/tutor"
                className="text-xs font-medium text-[#635bff] hover:underline"
              >
                Open Tutor &rarr;
              </Link>
            </div>
            <ul className="space-y-2 text-sm">
              {(!summary || summary.recent_chats.length === 0) && (
                <li className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No conversations yet. Upload a document and start chatting!
                </li>
              )}
              {summary?.recent_chats.map((chat) => (
                <li key={chat.id}>
                  <Link
                    href={`/tutor?conversation=${chat.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 px-3.5 py-2.5 transition-colors hover:border-[#635bff]/40 hover:bg-slate-50"
                  >
                    <span className="truncate font-medium text-slate-800">
                      {chat.title}
                    </span>
                    <span className="ml-3 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {chat.message_count} msgs
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right Rail */}
        <aside className="space-y-5">
          {/* Quick Action / Study Plan Summary Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Study Format</span>
              <span className="rounded-full bg-[#635bff]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#635bff]">
                {user.profile?.preferred_format ?? "mixed"}
              </span>
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900">
              {user.profile?.subjects.length ?? 0} Active Subjects
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {user.profile?.subjects.length ? (
                user.profile.subjects.map((sub) => (
                  <span
                    key={sub}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {sub}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">
                  No subjects selected yet.
                </span>
              )}
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <Link href="/tutor" className={buttonVariants({ className: "w-full" })}>
                Ask AI Tutor
              </Link>
              <Link
                href="/onboarding"
                className={buttonVariants({
                  variant: "outline",
                  className: "w-full",
                })}
              >
                Edit Preferences
              </Link>
            </div>
          </div>

          {/* Student Profile Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Student</h3>
              <Link
                href="/onboarding"
                className="text-xs font-medium text-[#635bff] hover:underline"
              >
                Edit profile
              </Link>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-[#635bff] text-sm font-semibold text-white">
                {initials || "S"}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {user.name}
                </p>
                <p className="truncate text-xs text-slate-500">{user.email}</p>
              </div>
            </div>
          </div>

          {/* Today's Plan Preview */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Today&apos;s Plan
              </h3>
              <Link
                href="/planner"
                className="text-xs font-medium text-[#635bff] hover:underline"
              >
                Open Planner
              </Link>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {(!summary || summary.today_plan.length === 0) && (
                <li className="text-slate-500">
                  No sessions today. Generate a plan!
                </li>
              )}
              {summary?.today_plan.slice(0, 3).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2"
                >
                  <span className="truncate font-medium text-slate-800">
                    {item.topic}
                  </span>
                  <span className="ml-2 shrink-0 text-slate-500">
                    {item.duration_minutes}m
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Suggested Resources Preview */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Suggested Courses
              </h3>
              <Link
                href="/recommendations"
                className="text-xs font-medium text-[#635bff] hover:underline"
              >
                Explore
              </Link>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {(!summary || summary.recommended_resources.length === 0) && (
                <li className="text-slate-500">
                  Open Recommendations to discover courses.
                </li>
              )}
              {summary?.recommended_resources.slice(0, 3).map((res) => (
                <li key={res.id}>
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate rounded-lg bg-slate-50 px-2.5 py-2 font-medium text-slate-800 hover:bg-slate-100"
                  >
                    {res.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Product Feedback Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">
              Product Feedback
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Rate your Pathwise experience so far.
            </p>
            <form onSubmit={handleProductFeedback} className="mt-3 space-y-2.5">
              <select
                aria-label="Rating"
                value={productRating}
                onChange={(e) => setProductRating(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
              >
                <option value={5}>5 - Excellent</option>
                <option value={4}>4 - Good</option>
                <option value={3}>3 - Okay</option>
                <option value={2}>2 - Needs work</option>
                <option value={1}>1 - Poor</option>
              </select>
              <Input
                value={productComment}
                onChange={(e) => {
                  setProductComment(e.target.value);
                  setFeedbackSent(false);
                }}
                placeholder="Suggestions or bugs..."
                className="text-xs"
              />
              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={feedbackMutation.isPending}
              >
                {feedbackMutation.isPending ? "Sending..." : "Send Feedback"}
              </Button>
              {feedbackSent && (
                <p className="text-center text-xs text-emerald-600">
                  Thanks for your feedback!
                </p>
              )}
            </form>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}

export default function DashboardPage() {
  return <AuthGuard>{(user) => <DashboardContent user={user} />}</AuthGuard>;
}
