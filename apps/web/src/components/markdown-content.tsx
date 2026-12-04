"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const LATEX_REPLACEMENTS: [RegExp, string][] = [
  [/\\ge(?![a-zA-Z])/g, "≥"],
  [/\\geq(?![a-zA-Z])/g, "≥"],
  [/\\le(?![a-zA-Z])/g, "≤"],
  [/\\leq(?![a-zA-Z])/g, "≤"],
  [/\\ne(?![a-zA-Z])/g, "≠"],
  [/\\neq(?![a-zA-Z])/g, "≠"],
  [/\\approx(?![a-zA-Z])/g, "≈"],
  [/\\times(?![a-zA-Z])/g, "×"],
  [/\\cdot(?![a-zA-Z])/g, "·"],
  [/\\rightarrow(?![a-zA-Z])/g, "→"],
  [/\\to(?![a-zA-Z])/g, "→"],
  [/\\leftarrow(?![a-zA-Z])/g, "←"],
  [/\\infty(?![a-zA-Z])/g, "∞"],
  [/\\sum(?![a-zA-Z])/g, "∑"],
  [/\\sqrt(?![a-zA-Z])/g, "√"],
  [/\\in(?![a-zA-Z])/g, "∈"],
  [/\\pm(?![a-zA-Z])/g, "±"],
  [/\\Omega(?![a-zA-Z])/g, "Ω"],
  [/\\Theta(?![a-zA-Z])/g, "Θ"],
];

function convertMathExpr(expr: string): string {
  let out = expr;
  for (const [pattern, sym] of LATEX_REPLACEMENTS) {
    out = out.replace(pattern, sym);
  }
  out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
  out = out.replace(/\\text\{([^{}]+)\}/g, "$1");
  out = out.replace(/_\{([^{}]+)\}/g, "$1");
  out = out.replace(/\^\{([^{}]+)\}/g, "^$1");
  out = out.replace(/_([A-Za-z0-9])/g, "$1");
  return out.trim();
}

export function cleanLatexMath(text: string): string {
  return text
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => convertMathExpr(expr))
    .replace(/(?<!\$)\$([^$\n]+?)\$(?!\$)/g, (_, expr: string) =>
      convertMathExpr(expr),
    );
}

export function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-800">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h2 className="mt-3 text-base font-bold text-slate-900">
              {children}
            </h2>
          ),
          h2: ({ children }) => (
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h4 className="mt-2 text-sm font-semibold text-slate-900">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-950">{children}</strong>
          ),
          code: ({ className, children }) => {
            const isBlock = Boolean(className);
            if (isBlock) {
              return (
                <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                  <code>{children}</code>
                </pre>
              );
            }
            return (
              <code className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-xs text-slate-900">
                {children}
              </code>
            );
          },
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[#635bff] underline underline-offset-2"
            >
              {children}
            </a>
          ),
        }}
      >
        {cleanLatexMath(content)}
      </ReactMarkdown>
    </div>
  );
}
