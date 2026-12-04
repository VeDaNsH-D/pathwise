"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { logout, type User } from "@/lib/api";

interface AppShellProps {
  user: User;
  children: ReactNode;
  headerActions?: ReactNode;
  darkCanvas?: boolean;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/tutor", label: "AI Tutor" },
  { href: "/quiz", label: "Quiz" },
  { href: "/recommendations", label: "Recommendations" },
  { href: "/visuals", label: "Visuals" },
  { href: "/planner", label: "Study Planner" },
  { href: "/onboarding", label: "Study Profile" },
];

export function AppShell({
  user,
  children,
  headerActions,
  darkCanvas = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#111216] text-white">
      {/* Top dark bar */}
      <header className="flex h-14 shrink-0 items-center justify-between px-4 md:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Toggle sidebar"
            onClick={() => {
              if (window.innerWidth < 768) {
                setMobileMenuOpen((v) => !v);
              } else {
                setSidebarOpen((v) => !v);
              }
            }}
            className="flex size-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#1c1d24] text-zinc-300 transition hover:border-zinc-700 hover:text-white"
          >
            <Menu className="size-4" />
          </button>
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-white"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.png"
              alt="Pathwise"
              className="size-8 rounded-lg bg-white p-0.5 object-contain"
            />
            <span className="text-base">Pathwise</span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {headerActions}
          <div className="hidden items-center gap-2 rounded-full bg-[#1c1d24] px-2.5 py-1 text-xs text-zinc-300 sm:flex">
            <span className="flex size-6 items-center justify-center rounded-full bg-[#635bff] text-[11px] font-semibold text-white">
              {initials || "S"}
            </span>
            <span className="max-w-[140px] truncate">{user.name}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-zinc-800 bg-[#1c1d24] px-2.5 py-1.5 text-xs text-zinc-300 transition-colors hover:border-zinc-700 hover:text-white"
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="relative flex flex-1 overflow-hidden">
        {/* Mobile slide-over sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 flex w-64 flex-col justify-between bg-[#111216] p-4 text-white shadow-xl">
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-semibold">Workspace</span>
                  <button
                    type="button"
                    aria-label="Close menu"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg p-1 text-zinc-400 hover:text-white"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
                          active
                            ? "bg-[#635bff]/20 font-medium text-white ring-1 ring-[#635bff]/50"
                            : "text-zinc-400 hover:bg-[#1c1d24] hover:text-zinc-100"
                        }`}
                      >
                        <span
                          className={`size-2 rounded-full ${
                            active ? "bg-[#635bff]" : "bg-zinc-600"
                          }`}
                        />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              </div>
            </aside>
          </div>
        )}

        {/* Dark left sidebar (desktop toggleable) */}
        {sidebarOpen && (
          <aside className="hidden w-60 shrink-0 flex-col justify-between px-3 pb-5 pt-2 md:flex">
          <div className="space-y-6">
            <div>
              <p className="px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Workspace
              </p>
              <nav className="mt-2 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
                        active
                          ? "bg-[#635bff]/20 font-medium text-white ring-1 ring-[#635bff]/50"
                          : "text-zinc-400 hover:bg-[#1c1d24] hover:text-zinc-100"
                      }`}
                    >
                      <span
                        className={`size-2 rounded-full ${
                          active ? "bg-[#635bff]" : "bg-zinc-600"
                        }`}
                      />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            {user.profile?.subjects && user.profile.subjects.length > 0 && (
              <div>
                <p className="px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Your Subjects
                </p>
                <ul className="mt-2 space-y-1">
                  {user.profile.subjects.slice(0, 6).map((subject, idx) => (
                    <li key={subject}>
                      <Link
                        href="/tutor"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs text-zinc-400 transition-colors hover:bg-[#1c1d24] hover:text-zinc-100"
                      >
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-[10px] text-zinc-400">
                          {idx + 1}
                        </span>
                        <span className="truncate">{subject}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-[#181920] p-3 text-xs text-zinc-400">
            <p className="font-medium text-zinc-200">
              {user.profile?.level ?? "Student"}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-zinc-500">
              {user.profile?.daily_hours
                ? `${user.profile.daily_hours}h daily goal`
                : "Set your daily goal"}
            </p>
          </div>
        </aside>
        )}

        {/* Main canvas */}
        <main
          className={`flex flex-1 flex-col overflow-y-auto rounded-t-2xl md:rounded-tl-3xl md:rounded-tr-none ${
            darkCanvas
              ? "border-t border-l border-white/10 bg-[#0b0f19] text-white"
              : "bg-[#f6f7fb] text-slate-900"
          }`}
        >
          {/* Mobile nav strip */}
          <div className="flex items-center gap-2 border-b border-slate-200/80 bg-white px-4 py-2 md:hidden">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                    active
                      ? "bg-[#635bff] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-4 md:p-7">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
