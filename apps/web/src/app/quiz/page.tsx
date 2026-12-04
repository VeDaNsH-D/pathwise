"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  generateQuiz,
  listDocuments,
  listQuizzes,
  submitQuiz,
  type QuizItem,
  type QuizSubmitResult,
  type User,
} from "@/lib/api";

function QuizWorkspace({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [topic, setTopic] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    "medium",
  );
  const [numQuestions, setNumQuestions] = useState(5);
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [showHint, setShowHint] = useState(false);
  const [submitResult, setSubmitResult] = useState<QuizSubmitResult | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const { data: documents = [] } = useQuery({
    queryKey: ["documents"],
    queryFn: listDocuments,
  });

  const { data: quizzes = [] } = useQuery({
    queryKey: ["quizzes"],
    queryFn: listQuizzes,
  });

  const genMutation = useMutation({
    mutationFn: () =>
      generateQuiz({
        topic,
        document_id: documentId || null,
        difficulty,
        num_questions: numQuestions,
      }),
    onSuccess: (quiz) => {
      setError(null);
      setActiveQuiz(quiz);
      setCurrentIdx(0);
      setAnswers({});
      setShowHint(false);
      setSubmitResult(null);
      queryClient.invalidateQueries({ queryKey: ["quizzes"] });
    },
    onError: (err: Error) => setError(err.message),
  });

  const submitMutation = useMutation({
    mutationFn: () => submitQuiz(activeQuiz!.id, answers),
    onSuccess: (res) => {
      setSubmitResult(res);
      queryClient.invalidateQueries({ queryKey: ["quizzes"] });
    },
  });

  function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    genMutation.mutate();
  }

  function openSavedQuiz(quiz: QuizItem) {
    setActiveQuiz(quiz);
    setCurrentIdx(0);
    setAnswers({});
    setShowHint(false);
    setSubmitResult(null);
  }

  const currentQuestion = activeQuiz?.questions[currentIdx];
  const selectedOption = currentQuestion
    ? answers[currentQuestion.id]
    : undefined;
  const hasAnsweredCurrent = selectedOption !== undefined;

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            AI Quiz Generator
          </h1>
          <p className="text-sm text-slate-500">
            Generate NotebookLM-style interactive quizzes on any topic or from
            your uploaded study material.
          </p>
        </div>

        {/* Generator Form */}
        <form
          onSubmit={handleGenerate}
          className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:grid-cols-2 lg:grid-cols-5"
        >
          <Input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic (e.g. Binary Trees, Photosynthesis)..."
            required
            className="lg:col-span-2"
          />

          <select
            aria-label="Source document"
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
          >
            <option value="">All materials / topic</option>
            {documents
              .filter((d) => d.status === "ready")
              .map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.filename}
                </option>
              ))}
          </select>

          <div className="flex gap-2">
            <select
              aria-label="Difficulty"
              value={difficulty}
              onChange={(e) =>
                setDifficulty(e.target.value as "easy" | "medium" | "hard")
              }
              className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select
              aria-label="Question count"
              value={numQuestions}
              onChange={(e) => setNumQuestions(Number(e.target.value))}
              className="h-9 w-20 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800"
            >
              <option value={5}>5 Qs</option>
              <option value={8}>8 Qs</option>
              <option value={10}>10 Qs</option>
            </select>
          </div>

          <Button type="submit" disabled={genMutation.isPending}>
            {genMutation.isPending ? "Generating..." : "Generate Quiz"}
          </Button>
        </form>

        {error && <p className="text-xs text-destructive">{error}</p>}

        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          {/* Active Quiz Player */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
            {!activeQuiz ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Enter a topic above to generate an interactive quiz with hints
                and explanations.
              </div>
            ) : submitResult ? (
              <div className="space-y-5">
                <div className="rounded-2xl bg-gradient-to-br from-[#1d1836] via-[#34267a] to-[#635bff] p-6 text-white">
                  <p className="text-xs uppercase tracking-wider text-indigo-200">
                    Quiz Complete
                  </p>
                  <h2 className="mt-1 text-2xl font-bold">
                    {submitResult.score} / {submitResult.total_questions} (
                    {submitResult.percentage}%)
                  </h2>
                  <p className="mt-1 text-xs text-indigo-100">
                    {activeQuiz.title} • {activeQuiz.difficulty}
                  </p>
                </div>

                <div className="space-y-3">
                  {activeQuiz.questions.map((q, idx) => {
                    const userAns = answers[q.id];
                    const isRight = userAns === q.correct_index;
                    return (
                      <div
                        key={q.id}
                        className={`rounded-xl border p-4 text-sm ${
                          isRight
                            ? "border-emerald-200 bg-emerald-50/50"
                            : "border-rose-200 bg-rose-50/50"
                        }`}
                      >
                        <p className="font-semibold text-slate-900">
                          {idx + 1}. {q.question}
                        </p>
                        <p className="mt-1 text-xs text-slate-700">
                          Correct answer:{" "}
                          <strong>{q.options[q.correct_index]}</strong>
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {q.explanation}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => openSavedQuiz(activeQuiz)}
                  >
                    Retake Quiz
                  </Button>
                  <Link
                    href="/planner"
                    className="inline-flex items-center rounded-lg bg-[#635bff] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Plan Revision in Study Planner
                  </Link>
                </div>
              </div>
            ) : (
              currentQuestion && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {activeQuiz.title}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Question {currentIdx + 1} of{" "}
                        {activeQuiz.questions.length} •{" "}
                        <span className="capitalize">
                          {activeQuiz.difficulty}
                        </span>
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setShowHint((v) => !v)}
                    >
                      {showHint ? "Hide Hint" : "Show Hint"}
                    </Button>
                  </div>

                  {showHint && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <strong>Hint:</strong> {currentQuestion.hint}
                    </div>
                  )}

                  <p className="text-base font-semibold text-slate-900">
                    {currentQuestion.question}
                  </p>

                  <div className="space-y-2.5">
                    {currentQuestion.options.map((opt, optIdx) => {
                      const isSelected = selectedOption === optIdx;
                      const isCorrect =
                        optIdx === currentQuestion.correct_index;

                      let style =
                        "border-slate-200 bg-white text-slate-800 hover:border-[#635bff]/50 hover:bg-slate-50";
                      if (hasAnsweredCurrent) {
                        if (isCorrect) {
                          style =
                            "border-emerald-500 bg-emerald-50 text-emerald-950";
                        } else if (isSelected) {
                          style = "border-rose-500 bg-rose-50 text-rose-950";
                        } else {
                          style =
                            "border-slate-200 bg-slate-50 text-slate-400";
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={hasAnsweredCurrent}
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [currentQuestion.id]: optIdx,
                            }))
                          }
                          className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${style}`}
                        >
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {hasAnsweredCurrent && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                      <p className="font-semibold text-slate-900">
                        {selectedOption === currentQuestion.correct_index
                          ? "Correct!"
                          : "Not quite."}
                      </p>
                      <p className="mt-1">{currentQuestion.explanation}</p>
                      {currentQuestion.source_citation && (
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          Source: {currentQuestion.source_citation}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={currentIdx === 0}
                      onClick={() => {
                        setCurrentIdx((i) => Math.max(0, i - 1));
                        setShowHint(false);
                      }}
                    >
                      Previous
                    </Button>

                    {currentIdx < activeQuiz.questions.length - 1 ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setCurrentIdx((i) => i + 1);
                          setShowHint(false);
                        }}
                      >
                        Next Question
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={submitMutation.isPending}
                        onClick={() => submitMutation.mutate()}
                      >
                        {submitMutation.isPending
                          ? "Scoring..."
                          : "Finish & Save Score"}
                      </Button>
                    )}
                  </div>
                </div>
              )
            )}
          </section>

          {/* Saved Quizzes Sidebar */}
          <aside className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Your Quizzes
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
              {quizzes.length === 0 && (
                <li className="text-slate-500">No quizzes generated yet.</li>
              )}
              {quizzes.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    onClick={() => openSavedQuiz(q)}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      activeQuiz?.id === q.id
                        ? "border-[#635bff] bg-indigo-50/50"
                        : "border-slate-200/80 hover:bg-slate-50"
                    }`}
                  >
                    <p className="truncate font-medium text-slate-900">
                      {q.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {q.difficulty} • {q.total_questions} Qs
                      {q.score !== null ? ` • Score: ${q.score}/${q.total_questions}` : ""}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

export default function QuizPage() {
  return <AuthGuard>{(user) => <QuizWorkspace user={user} />}</AuthGuard>;
}
