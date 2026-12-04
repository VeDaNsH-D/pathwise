"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Transformer } from "markmap-lib";
import { Markmap } from "markmap-view";
import mermaid from "mermaid";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  generateDiagram,
  listDiagrams,
  type DiagramItem,
  type User,
} from "@/lib/api";

const transformer = new Transformer();

function DiagramPreview({
  type,
  sourceText,
}: {
  type: "flowchart" | "mindmap";
  sourceText: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (type === "flowchart") {
      mermaid.initialize({ startOnLoad: false, theme: "default" });
      const id = `pw-mermaid-${Math.random().toString(36).slice(2, 9)}`;
      mermaid
        .render(id, sourceText)
        .then(({ svg }) => {
          if (!cancelled && containerRef.current) {
            setRenderError(null);
            containerRef.current.innerHTML = svg;
          }
        })
        .catch(() => {
          if (!cancelled) setRenderError("Invalid Mermaid syntax");
        });
    } else if (svgRef.current) {
      const svgEl = svgRef.current;
      Promise.resolve().then(() => {
        if (cancelled) return;
        try {
          svgEl.innerHTML = "";
          const { root } = transformer.transform(sourceText);
          Markmap.create(svgEl, undefined, root);
          setRenderError(null);
        } catch {
          setRenderError("Invalid Markmap Markdown syntax");
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [type, sourceText]);

  function handleDownloadSvg() {
    const svgEl =
      type === "flowchart"
        ? containerRef.current?.querySelector("svg")
        : svgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pathwise-${type}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase text-slate-500">
          {type} preview
        </span>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={handleDownloadSvg}
        >
          Download SVG
        </Button>
      </div>
      {renderError ? (
        <p className="rounded-xl bg-red-50 p-4 text-xs text-red-600">
          {renderError}
        </p>
      ) : type === "flowchart" ? (
        <div
          ref={containerRef}
          className="min-h-[260px] overflow-auto rounded-xl border border-slate-200 bg-white p-4"
        />
      ) : (
        <svg
          ref={svgRef}
          className="h-[320px] w-full rounded-xl border border-slate-200 bg-white"
        />
      )}
    </div>
  );
}

function VisualsContent({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [topic, setTopic] = useState("");
  const [kind, setKind] = useState<"flowchart" | "mindmap">("flowchart");
  const [activeType, setActiveType] = useState<"flowchart" | "mindmap">(
    "flowchart",
  );
  const [sourceText, setSourceText] = useState(
    'flowchart TD\n  A["Upload Notes"] --> B["Ask AI Tutor"]\n  B --> C["Generate Visuals"]',
  );
  const [error, setError] = useState<string | null>(null);

  const { data: diagrams = [] } = useQuery({
    queryKey: ["diagrams"],
    queryFn: listDiagrams,
  });

  const genMutation = useMutation({
    mutationFn: () => generateDiagram(kind, { topic }),
    onSuccess: (diag: DiagramItem) => {
      setError(null);
      setActiveType(diag.type);
      setSourceText(diag.source_text);
      queryClient.invalidateQueries({ queryKey: ["diagrams"] });
    },
    onError: (err: Error) => setError(err.message),
  });

  function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    genMutation.mutate();
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Visual Learning Studio
          </h1>
          <p className="text-sm text-slate-500">
            Turn any topic into an editable Mermaid flowchart or Markmap mind
            map.
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs"
        >
          <Input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter a topic (e.g. Photosynthesis, TCP Handshake, QuickSort)..."
            className="min-w-[220px] flex-1"
            required
          />
          <select
            aria-label="Diagram type"
            value={kind}
            onChange={(e) => setKind(e.target.value as "flowchart" | "mindmap")}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
          >
            <option value="flowchart">Flowchart (Mermaid)</option>
            <option value="mindmap">Mind Map (Markmap)</option>
          </select>
          <Button type="submit" disabled={genMutation.isPending}>
            {genMutation.isPending ? "Generating..." : "Generate"}
          </Button>
        </form>

        {error && <p className="text-xs text-destructive">{error}</p>}

        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <DiagramPreview type={activeType} sourceText={sourceText} />

            <div className="space-y-1.5">
              <label
                htmlFor="diagram-source"
                className="text-xs font-medium text-slate-600"
              >
                Editable Source ({activeType})
              </label>
              <textarea
                id="diagram-source"
                rows={6}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800"
              />
            </div>
          </div>

          <aside className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Saved Diagrams
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
              {diagrams.length === 0 && (
                <li className="text-slate-500">No saved diagrams yet.</li>
              )}
              {diagrams.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveType(d.type);
                      setSourceText(d.source_text);
                    }}
                    className="w-full rounded-xl border border-slate-200/80 p-2.5 text-left transition hover:border-[#635bff]/40 hover:bg-slate-50"
                  >
                    <p className="truncate font-medium text-slate-800">
                      {d.title}
                    </p>
                    <p className="text-[11px] uppercase text-slate-500">
                      {d.type}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

export default function VisualsPage() {
  return <AuthGuard>{(user) => <VisualsContent user={user} />}</AuthGuard>;
}
