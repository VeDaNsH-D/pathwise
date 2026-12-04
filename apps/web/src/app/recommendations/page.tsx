"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getRecommendations,
  recordInteraction,
  type ResourceItem,
  type User,
} from "@/lib/api";

function RecommendationsContent({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [topicInput, setTopicInput] = useState("");
  const [searchTopic, setSearchTopic] = useState("");
  const [freeFilter, setFreeFilter] = useState<"all" | "free" | "paid">("all");
  const [levelFilter, setLevelFilter] = useState("");

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["recommendations", searchTopic, freeFilter, levelFilter],
    queryFn: () =>
      getRecommendations({
        topic: searchTopic,
        free: freeFilter,
        level: levelFilter || undefined,
      }),
  });

  const interactionMutation = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: string;
      action: "view" | "click" | "save" | "like" | "dislike";
    }) => recordInteraction(id, action),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recommendations"] });
    },
  });

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    setSearchTopic(topicInput.trim());
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Recommended Learning Paths
          </h1>
          <p className="text-sm text-slate-500">
            Curated courses and YouTube tutorials ranked for your level and
            subjects.
          </p>
        </div>

        <form
          onSubmit={handleSearch}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs"
        >
          <Input
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            placeholder="Search a topic (e.g. Linear Algebra, Python, Recursion)..."
            className="min-w-[220px] flex-1"
          />
          <select
            aria-label="Pricing filter"
            value={freeFilter}
            onChange={(e) =>
              setFreeFilter(e.target.value as "all" | "free" | "paid")
            }
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
          >
            <option value="all">Free &amp; Paid</option>
            <option value="free">Free only</option>
            <option value="paid">Paid only</option>
          </select>
          <select
            aria-label="Level filter"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
          >
            <option value="">All levels</option>
            <option value="High School">High School</option>
            <option value="Beginner">Beginner</option>
            <option value="Undergraduate">Undergraduate</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
          <Button type="submit">Search</Button>
        </form>

        {isLoading ? (
          <p className="text-sm text-slate-500">Loading recommendations...</p>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500">
            No matching resources found. Try clearing filters or searching a
            broader topic.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item: ResourceItem) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-[#635bff]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#635bff]">
                      {item.provider} • {item.kind}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        item.is_free
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {item.is_free ? "Free" : `$${item.price ?? 49}`}
                    </span>
                  </div>

                  <h2 className="text-base font-semibold text-slate-900">
                    {item.title}
                  </h2>

                  <p className="text-xs text-slate-500">
                    {item.level} • {item.duration_minutes} min
                  </p>

                  {item.description && (
                    <p className="text-xs text-slate-600">{item.description}</p>
                  )}

                  {item.why_this && (
                    <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                      <span className="font-semibold text-[#635bff]">
                        Why this:
                      </span>{" "}
                      {item.why_this}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() =>
                      interactionMutation.mutate({
                        id: item.id,
                        action: "click",
                      })
                    }
                    className="inline-flex items-center rounded-lg bg-[#635bff] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#5249f5]"
                  >
                    Open Resource &rarr;
                  </a>

                  <div className="flex items-center gap-1.5 text-xs">
                    {(["like", "save", "dislike"] as const).map((action) => (
                      <button
                        key={action}
                        type="button"
                        onClick={() =>
                          interactionMutation.mutate({ id: item.id, action })
                        }
                        className={`rounded-lg border px-2 py-1 capitalize transition ${
                          item.user_action === action
                            ? "border-[#635bff] bg-[#635bff]/10 font-medium text-[#635bff]"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {action}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function RecommendationsPage() {
  return (
    <AuthGuard>{(user) => <RecommendationsContent user={user} />}</AuthGuard>
  );
}
