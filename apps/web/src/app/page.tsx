import Link from "next/link";

export default function HomePage() {
  return (
    <main className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#183049] text-white">
      {/* Background atmospheric hero image + gradient vignette */}
      <div className="pointer-events-none absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/landing-hero.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#132942]/70 via-[#132942]/20 to-[#0c1a2b]/85" />
      </div>

      {/* Architectural HUD circle + square frame */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="relative flex size-[min(78vw,620px)] items-center justify-center rounded-full border border-white/15">
          <div className="size-[72%] border border-white/15" />
        </div>
      </div>

      {/* Corner 4-point star accents */}
      <span className="pointer-events-none absolute left-4 top-4 text-sm text-white/80">
        ✦
      </span>
      <span className="pointer-events-none absolute right-4 top-4 text-sm text-white/80">
        ✦
      </span>
      <span className="pointer-events-none absolute bottom-4 left-4 text-sm text-white/80">
        ✦
      </span>
      <span className="pointer-events-none absolute bottom-4 right-4 text-sm text-white/80">
        ✦
      </span>

      {/* Top HUD Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-8 pt-6 text-[11px] uppercase tracking-widest">
        <div>
          <p className="text-white/55">Project:</p>
          <p className="font-semibold text-white">Pathwise</p>
        </div>

        <div className="hidden text-center sm:block">
          <p className="text-white/55">Platform:</p>
          <p className="font-semibold text-white">AI Study Companion</p>
        </div>

        <div className="flex items-center gap-6">
          <div className="hidden text-right md:block">
            <p className="text-white/55">Field:</p>
            <p className="font-semibold text-white">AI Education</p>
          </div>
          <Link
            href="/login"
            className="rounded-full border border-white/30 bg-white/15 px-5 py-2 text-xs font-semibold normal-case tracking-normal text-white backdrop-blur-md transition hover:bg-white hover:text-[#132942]"
          >
            Login &rarr;
          </Link>
        </div>
      </header>

      {/* Center Stage with Floating Glassmorphic Widgets */}
      <section className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-center justify-between gap-6 px-8 py-12">
        {/* Left Glassmorphic Feature Card */}
        <div className="hidden w-56 flex-col gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur-md lg:flex">
          <div className="overflow-hidden rounded-xl border border-white/15 bg-[#11243a]/70 p-3">
            <p className="text-[11px] font-semibold text-amber-200">
              RAG Tutor + Visuals
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/75">
              Upload PDFs, slides &amp; notes. Get cited answers, Mermaid
              flowcharts, and SM-2 study plans.
            </p>
          </div>
          <div className="flex items-center justify-between px-1 text-[11px] text-white/80">
            <span>Pathwise Studio</span>
            <span className="text-white/50">MVP</span>
          </div>
        </div>

        {/* Center Portal Hero */}
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <div className="mb-3 flex size-14 items-center justify-center overflow-hidden rounded-2xl bg-white/95 p-1.5 shadow-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.png"
              alt="Pathwise"
              className="size-full object-contain"
            />
          </div>
          <h1 className="text-4xl font-extrabold uppercase tracking-[0.18em] text-white drop-shadow-sm sm:text-5xl">
            Pathwise
          </h1>
          <p className="mt-3 max-w-sm text-sm text-white/85 drop-shadow-xs">
            Your personal AI tutor, curated learning path, visual studio, and
            spaced-repetition planner in one place.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/login"
              className="rounded-full bg-white px-7 py-3 text-sm font-semibold text-[#132942] shadow-lg transition hover:bg-amber-50"
            >
              Login to Start
            </Link>
            <Link
              href="/privacy"
              className="rounded-full border border-white/30 bg-white/10 px-5 py-3 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/20"
            >
              Privacy
            </Link>
          </div>
        </div>

        {/* Right Glassmorphic Voice & AI Status Widgets */}
        <div className="hidden w-52 flex-col items-end gap-3 lg:flex">
          <div className="w-full rounded-2xl border border-white/20 bg-white/10 p-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between text-[11px] text-white/85">
              <span>Hold to speak:</span>
              <span className="text-white/60">Voice AI</span>
            </div>
            <div className="mt-3 flex h-6 items-end gap-1">
              {[4, 10, 6, 14, 8, 18, 12, 20, 9, 15, 7, 12, 5, 9].map(
                (h, idx) => (
                  <span
                    key={idx}
                    style={{ height: `${h}px` }}
                    className="w-1 rounded-full bg-white/80"
                  />
                ),
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs text-white/85 backdrop-blur-md">
            <span>Generating...</span>
            <span className="size-4 rounded-full bg-white" />
          </div>
        </div>
      </section>

      {/* Bottom HUD Bar */}
      <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-end justify-between gap-4 px-8 pb-6">
        <Link
          href="/login"
          className="rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs text-white/85 backdrop-blur-md transition hover:bg-white/20"
        >
          pathwise.ai
        </Link>

        <p className="text-right text-[11px] font-semibold uppercase tracking-widest text-white/85">
          Building Brighter Minds Together
        </p>
      </footer>
    </main>
  );
}
