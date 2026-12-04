import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-background px-6 py-16">
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-8 text-center">
        <div className="space-y-3">
          <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
            Pathwise
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Your AI Learning Companion
          </h1>
          <p className="mx-auto max-w-xl text-base text-muted-foreground sm:text-lg">
            Upload your notes and textbooks, ask questions grounded in your
            material, explore curated resources, and stay on track with a
            personalized study plan.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link href="/login" className={buttonVariants({ size: "lg" })}>
            Get Started
          </Link>
          <Link
            href="/privacy"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Privacy Policy
          </Link>
        </div>

        <div className="grid w-full gap-4 text-left sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">RAG Tutor</CardTitle>
              <CardDescription>
                Socratic answers grounded in your uploaded PDFs and slides.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Source citations included on every response.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Curated Paths</CardTitle>
              <CardDescription>
                Video and course recommendations matched to your level.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Filter by free or paid, duration, and topic.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Study Planner</CardTitle>
              <CardDescription>
                Schedules tailored to your exam dates and daily hours.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Built-in spaced repetition for long-term retention.
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
