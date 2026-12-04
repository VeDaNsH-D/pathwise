import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">
          Pathwise Privacy Policy
        </h1>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Home
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Student Data &amp; Privacy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Pathwise is built for students and respects data minimization. Your
            uploaded study materials, tutor conversations, diagrams, and study
            plans are strictly isolated to your account.
          </p>
          <p>
            <strong>No third-party ad tracking:</strong> We do not sell student
            data or send raw chat conversations to third-party analytics.
          </p>
          <p>
            <strong>Security:</strong> Access tokens are short-lived and stored
            in memory only; refresh tokens use httpOnly cookies.
          </p>
          <p>
            <strong>Account &amp; Data Deletion:</strong> You can permanently
            delete your account and all associated documents, chunks,
            conversations, and plans at any time from your Study Profile page
            (<code>DELETE /me</code>).
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
