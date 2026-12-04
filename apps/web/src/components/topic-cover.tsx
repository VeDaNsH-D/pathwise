"use client";

interface CoverTheme {
  category: string;
  gradient: string;
  accent: string;
  kind: "code" | "math" | "science" | "design" | "space";
}

export function getTopicTheme(topic: string): CoverTheme {
  const t = topic.toLowerCase();

  if (
    /(python|code|program|algo|struct|web|js|javascript|typescript|react|db|sql|tcp|network|os|system)/.test(
      t,
    )
  ) {
    return {
      category: "Computer Science",
      gradient: "from-teal-950 via-emerald-900/70 to-cyan-900/60",
      accent: "#2dd4bf",
      kind: "code",
    };
  }

  if (/(math|calc|algebra|linear|prob|stat|geom|trig)/.test(t)) {
    return {
      category: "Mathematics",
      gradient: "from-indigo-950 via-violet-900/70 to-purple-900/60",
      accent: "#a78bfa",
      kind: "math",
    };
  }

  if (/(bio|chem|phys|mech|organic|cell|quantum|thermo|science)/.test(t)) {
    return {
      category: "Science",
      gradient: "from-sky-950 via-blue-900/70 to-indigo-900/60",
      accent: "#38bdf8",
      kind: "science",
    };
  }

  if (/(design|ui|ux|art|product|writ|hist|econ|lit)/.test(t)) {
    return {
      category: "Humanities & Design",
      gradient: "from-amber-950 via-orange-900/70 to-rose-950/60",
      accent: "#fbbf24",
      kind: "design",
    };
  }

  return {
    category: "Study Module",
    gradient: "from-slate-900 via-indigo-950 to-violet-900/70",
    accent: "#818cf8",
    kind: "space",
  };
}

export function TopicCover({ topic }: { topic: string }) {
  const theme = getTopicTheme(topic);

  return (
    <div
      className={`relative flex h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${theme.gradient}`}
    >
      {theme.kind === "code" && (
        <svg viewBox="0 0 120 70" className="h-20 w-32 opacity-90" fill="none">
          <rect
            x="18"
            y="10"
            width="84"
            height="50"
            rx="8"
            fill="#0f172a"
            stroke={theme.accent}
            strokeWidth="2"
          />
          <path
            d="M42 29L33 35L42 41M78 29L87 35L78 41M64 25L56 45"
            stroke={theme.accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {theme.kind === "math" && (
        <svg viewBox="0 0 120 70" className="h-20 w-32 opacity-90" fill="none">
          <circle
            cx="60"
            cy="35"
            r="22"
            stroke={theme.accent}
            strokeWidth="2"
            strokeDasharray="4 3"
          />
          <path
            d="M22 48C38 48 45 18 60 18C75 18 82 48 98 48"
            stroke="#c4b5fd"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="60" cy="18" r="3.5" fill={theme.accent} />
        </svg>
      )}
      {theme.kind === "science" && (
        <svg viewBox="0 0 120 70" className="h-20 w-32 opacity-90" fill="none">
          <ellipse
            cx="60"
            cy="35"
            rx="32"
            ry="13"
            transform="rotate(25 60 35)"
            stroke={theme.accent}
            strokeWidth="2"
          />
          <ellipse
            cx="60"
            cy="35"
            rx="32"
            ry="13"
            transform="rotate(-25 60 35)"
            stroke="#7dd3fc"
            strokeWidth="2"
          />
          <circle cx="60" cy="35" r="5" fill={theme.accent} />
        </svg>
      )}
      {theme.kind === "design" && (
        <svg viewBox="0 0 120 70" className="h-20 w-32 opacity-90" fill="none">
          <rect
            x="28"
            y="14"
            width="64"
            height="42"
            rx="6"
            fill="#1c1917"
            stroke={theme.accent}
            strokeWidth="2"
          />
          <path
            d="M60 22L72 44H48L60 22Z"
            fill={theme.accent}
            fillOpacity="0.85"
          />
        </svg>
      )}
      {theme.kind === "space" && (
        <svg viewBox="0 0 120 70" className="h-20 w-32 opacity-90" fill="none">
          <path
            d="M60 12L66 29L83 35L66 41L60 58L54 41L37 35L54 29L60 12Z"
            fill={theme.accent}
            fillOpacity="0.85"
          />
          <circle cx="28" cy="20" r="2.5" fill="#e0e7ff" />
          <circle cx="94" cy="48" r="2" fill="#e0e7ff" />
        </svg>
      )}
    </div>
  );
}
