"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { exchangeOAuthCode, fetchMe, refreshSession } from "@/lib/api";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");

      let ok = false;
      if (code) {
        try {
          await exchangeOAuthCode(code);
          ok = true;
        } catch {
          ok = false;
        }
      }

      if (!ok) {
        const token = await refreshSession();
        ok = Boolean(token);
      }

      if (!active) return;
      if (!ok) {
        setError("Authentication failed. Redirecting to login...");
        setTimeout(() => router.replace("/login"), 1200);
        return;
      }

      try {
        const user = await fetchMe();
        if (!active) return;
        router.replace(
          user.profile?.onboarding_completed ? "/dashboard" : "/onboarding",
        );
      } catch {
        if (active) router.replace("/login");
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="flex flex-1 items-center justify-center bg-[#111216] p-8 text-sm text-zinc-300">
      {error ?? "Completing sign-in..."}
    </main>
  );
}
