"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, Mail, User as UserIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  API_URL,
  ApiError,
  fetchMe,
  loginWithPassword,
  registerWithPassword,
} from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "register") {
        await registerWithPassword(name, email, password);
      } else {
        await loginWithPassword(email, password);
      }
      const user = await fetchMe();
      if (user.profile?.onboarding_completed) {
        router.push("/dashboard");
      } else {
        router.push("/onboarding");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to reach the server. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#111216] p-4 sm:p-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl md:grid-cols-2">
        {/* Left Form Panel */}
        <div className="flex flex-col justify-between p-6 sm:p-10">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 font-bold tracking-tight text-slate-900"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon.png"
                alt="Pathwise"
                className="size-8 rounded-lg object-contain"
              />
              <span className="text-base">PATHWISE</span>
            </Link>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="hidden sm:inline">
                {mode === "login"
                  ? "Don't have an account?"
                  : "Already have an account?"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setError(null);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-2xs transition hover:bg-slate-50"
              >
                {mode === "login" ? "Register" : "Login"}
              </button>
            </div>
          </div>

          {/* Center Form */}
          <div className="mx-auto my-8 w-full max-w-sm space-y-6">
            <div className="flex flex-col items-center text-center">
              <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-indigo-50 ring-8 ring-indigo-50/50">
                <UserIcon className="size-6 text-[#635bff]" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {mode === "login" ? "Welcome Back!" : "Create your account"}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                {mode === "login"
                  ? "Enter your details to login."
                  : "Start your personalized AI learning companion."}
              </p>
            </div>

            {/* Google OAuth Button */}
            <a
              href={`${API_URL}/auth/google/login`}
              className="flex h-10 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.18 7.22 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.03 14.02c-.25-.73-.39-1.52-.39-2.32s.14-1.59.39-2.32V6.24H1.03C.37 7.55 0 9.03 0 11.7s.37 4.15 1.03 5.46l4-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.22 0 3.05 2.82 1.03 6.24l4 3.14c.98-2.94 3.73-5.13 6.97-5.13Z"
                />
              </svg>
              Continue with Google
            </a>

            <div className="relative flex items-center">
              <span className="w-full border-t border-slate-200" />
              <span className="bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                OR
              </span>
              <span className="w-full border-t border-slate-200" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "register" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="name"
                    className="text-xs font-medium text-slate-700"
                  >
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ada Lovelace"
                      className="h-10 rounded-xl border-slate-200 pl-9 text-sm text-slate-900"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="text-xs font-medium text-slate-700"
                >
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@university.edu"
                    className="h-10 rounded-xl border-slate-200 pl-9 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="password"
                  className="text-xs font-medium text-slate-700"
                >
                  Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="h-10 rounded-xl border-slate-200 pl-9 pr-9 text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 text-slate-600">
                  <input
                    type="checkbox"
                    checked={keepLoggedIn}
                    onChange={(e) => setKeepLoggedIn(e.target.checked)}
                    className="size-3.5 rounded border-slate-300 accent-[#635bff]"
                  />
                  Keep me logged in
                </label>
                <Link
                  href="/privacy"
                  className="font-medium text-slate-600 underline-offset-4 hover:underline"
                >
                  Privacy Policy
                </Link>
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-600" role="alert">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                className="h-10 w-full rounded-xl bg-[#635bff] text-sm font-semibold text-white hover:bg-[#5249f5]"
                disabled={submitting}
              >
                {submitting
                  ? "Please wait..."
                  : mode === "login"
                    ? "Login"
                    : "Create Account"}
              </Button>
            </form>
          </div>

          <p className="text-center text-[11px] text-slate-400">
            AI Learning Companion for Students
          </p>
        </div>

        {/* Right Photo Panel */}
        <div className="relative hidden p-3 md:block">
          <div className="relative h-full min-h-[540px] w-full overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-900 via-[#34267a] to-[#635bff]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/auth-hero.jpg"
              alt="Student studying with Pathwise"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </main>
  );
}
