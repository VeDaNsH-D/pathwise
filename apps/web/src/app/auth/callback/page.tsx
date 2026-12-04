"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { fetchMe, refreshSession } from "@/lib/api";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = await refreshSession();
      if (!active) return;
      if (!token) {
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
    <main className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
      {error ?? "Completing sign-in..."}
    </main>
  );
}
