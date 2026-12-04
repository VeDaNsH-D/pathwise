"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { fetchMe, refreshSession, type User } from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";

interface AuthGuardProps {
  children: (user: User) => ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [refreshDone, setRefreshDone] = useState(false);

  useEffect(() => {
    if (accessToken) return;
    let active = true;
    refreshSession().then((token) => {
      if (!active) return;
      setRefreshDone(true);
      if (!token) {
        router.replace("/login");
      }
    });
    return () => {
      active = false;
    };
  }, [accessToken, router]);

  const hasSession = Boolean(accessToken);

  const {
    data: user,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
    enabled: hasSession,
    retry: false,
  });

  useEffect(() => {
    if (isError) {
      router.replace("/login");
    }
  }, [isError, router]);

  if ((!hasSession && !refreshDone) || !hasSession || isLoading || !user) {
    return (
      <main className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Loading your session...
      </main>
    );
  }

  return <>{children(user)}</>;
}
