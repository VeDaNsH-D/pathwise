"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { AuthGuard } from "@/components/auth-guard";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ApiError,
  deleteAccount,
  submitOnboarding,
  type PreferredFormat,
  type User,
} from "@/lib/api";

function OnboardingForm({ user }: { user: User }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [level, setLevel] = useState(user.profile?.level ?? "Undergraduate");
  const [subjectsText, setSubjectsText] = useState(
    user.profile?.subjects.join(", ") ?? "",
  );
  const [goals, setGoals] = useState(user.profile?.goals ?? "");
  const [preferredFormat, setPreferredFormat] = useState<PreferredFormat>(
    user.profile?.preferred_format ?? "mixed",
  );
  const [dailyHours, setDailyHours] = useState(
    String(user.profile?.daily_hours ?? 2),
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const subjects = subjectsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjects.length === 0) {
      setError("Please enter at least one subject.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await submitOnboarding({
        level,
        subjects,
        goals,
        preferred_format: preferredFormat,
        daily_hours: Number(dailyHours) || 1,
      });
      queryClient.setQueryData(["me"], updated);
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save onboarding.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-background px-6 py-12">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Personalize your learning path</CardTitle>
          <CardDescription>
            Hi {user.name} — tell Pathwise about your study goals so your tutor
            and recommendations adapt to you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="level">Academic level</Label>
              <Input
                id="level"
                required
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                placeholder="e.g. High School, Undergraduate, Graduate"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="subjects">Subjects (comma-separated)</Label>
              <Input
                id="subjects"
                required
                value={subjectsText}
                onChange={(e) => setSubjectsText(e.target.value)}
                placeholder="e.g. Calculus, Data Structures, Organic Chemistry"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="goals">Learning goals</Label>
              <Input
                id="goals"
                required
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder="e.g. Prepare for finals in 6 weeks"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="format">Preferred format</Label>
                <select
                  id="format"
                  value={preferredFormat}
                  onChange={(e) =>
                    setPreferredFormat(e.target.value as PreferredFormat)
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="mixed">Mixed</option>
                  <option value="video">Video</option>
                  <option value="reading">Reading</option>
                  <option value="practice">Practice</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="hours">Daily study hours</Label>
                <Input
                  id="hours"
                  type="number"
                  min={0.5}
                  max={16}
                  step={0.5}
                  required
                  value={dailyHours}
                  onChange={(e) => setDailyHours(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Saving..." : "Save and continue"}
            </Button>
          </form>

          <div className="mt-6 border-t pt-4">
            <Button
              type="button"
              variant="destructive"
              className="w-full"
              onClick={async () => {
                await deleteAccount();
                router.replace("/login");
              }}
            >
              Delete My Account &amp; Data
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}

export default function OnboardingPage() {
  return <AuthGuard>{(user) => <OnboardingForm user={user} />}</AuthGuard>;
}
