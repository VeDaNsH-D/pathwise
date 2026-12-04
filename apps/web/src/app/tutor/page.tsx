"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import { AppShell } from "@/components/app-shell";
import { AuthGuard } from "@/components/auth-guard";
import { MarkdownContent } from "@/components/markdown-content";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  deleteDocument,
  exportConversationPdf,
  getConversation,
  listConversations,
  listDocuments,
  startAgoraSession,
  streamChat,
  submitFeedback,
  transcribeAudio,
  uploadDocument,
  type FeedbackTag,
  type MessageItem,
  type SourceItem,
  type User,
} from "@/lib/api";

const REASON_TAGS: { value: FeedbackTag; label: string }[] = [
  { value: "incorrect", label: "Incorrect" },
  { value: "too_hard", label: "Too hard" },
  { value: "too_easy", label: "Too easy" },
  { value: "not_relevant", label: "Not relevant" },
];

function MessageFeedbackControls({ messageId }: { messageId: string }) {
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<FeedbackTag[]>([]);
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const mutation = useMutation({
    mutationFn: submitFeedback,
    onSuccess: () => setSubmitted(true),
  });

  function toggleTag(tag: FeedbackTag) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }

  function handleQuickVote(rating: 1 | -1) {
    setSelectedRating(rating);
    setSubmitted(false);
    if (rating === 1) {
      mutation.mutate({
        target_type: "message",
        target_id: messageId,
        rating: 1,
      });
    }
  }

  function handleSubmitDownvote(e: FormEvent) {
    e.preventDefault();
    mutation.mutate({
      target_type: "message",
      target_id: messageId,
      rating: -1,
      tags: selectedTags,
      comment: comment || null,
    });
  }

  return (
    <div className="mt-1 flex flex-col gap-1.5 border-t pt-1.5 text-[11px]">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => handleQuickVote(1)}
          className={`rounded border px-1.5 py-0.5 ${
            selectedRating === 1 ? "bg-primary text-primary-foreground" : ""
          }`}
        >
          Helpful
        </button>
        <button
          type="button"
          onClick={() => handleQuickVote(-1)}
          className={`rounded border px-1.5 py-0.5 ${
            selectedRating === -1 ? "bg-destructive text-white" : ""
          }`}
        >
          Needs work
        </button>
        {submitted && (
          <span className="text-muted-foreground">Feedback saved</span>
        )}
      </div>

      {selectedRating === -1 && !submitted && (
        <form onSubmit={handleSubmitDownvote} className="space-y-1.5 pt-1">
          <div className="flex flex-wrap gap-1">
            {REASON_TAGS.map((tag) => (
              <button
                key={tag.value}
                type="button"
                onClick={() => toggleTag(tag.value)}
                className={`rounded border px-1.5 py-0.5 ${
                  selectedTags.includes(tag.value)
                    ? "bg-secondary font-medium"
                    : "bg-background"
                }`}
              >
                {tag.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <Input
              className="h-7 text-xs"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional comment..."
            />
            <Button type="submit" size="xs" disabled={mutation.isPending}>
              Send
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function TutorWorkspace({ user }: { user: User }) {
  const searchParams = useSearchParams();
  const initialConv = searchParams.get("conversation");

  const queryClient = useQueryClient();
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConv);
  const [input, setInput] = useState("");
  const [allowFallback, setAllowFallback] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [streamingSources, setStreamingSources] = useState<SourceItem[]>([]);
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<string | null>(
    null,
  );
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [agoraStatus, setAgoraStatus] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  function speakText(text: string, msgId?: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setChatError("Text-to-speech is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    if (msgId && speakingMsgId === msgId) {
      setSpeakingMsgId(null);
      return;
    }
    const plain = text
      .replace(/```[\s\S]*?```/g, " code block ")
      .replace(/[*_`#>-]/g, " ")
      .replace(/\[([^\]]+)\]/g, "$1");
    const utterance = new SpeechSynthesisUtterance(plain);
    utterance.rate = 1.0;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    if (msgId) setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  }

  async function handleAgoraCheck() {
    try {
      const session = await startAgoraSession();
      setAgoraStatus(
        session.enabled
          ? `Agora RTC ready (channel: ${session.channel})`
          : session.message,
      );
    } catch (err) {
      setAgoraStatus(
        err instanceof Error ? err.message : "Failed to check Agora session",
      );
    }
  }

  async function handleVoiceInput() {
    if (isStreaming || transcribing) return;
    setChatError(null);

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/ogg";
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      const chunks: Blob[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
        setRecording(false);
        if (chunks.length === 0) return;

        setTranscribing(true);
        try {
          const blob = new Blob(chunks, { type: mimeType });
          const res = await transcribeAudio(blob);
          if (res.text) {
            setInput((prev) => (prev ? `${prev} ${res.text}` : res.text));
          } else {
            setChatError("Could not hear speech. Please try again.");
          }
        } catch (err) {
          setChatError(
            err instanceof Error ? err.message : "Voice transcription failed",
          );
        } finally {
          setTranscribing(false);
        }
      };

      setRecording(true);
      recorder.start();
    } catch {
      setRecording(false);
      setChatError("Microphone access denied or unavailable.");
    }
  }

  const { data: documents = [] } = useQuery({
    queryKey: ["documents"],
    queryFn: listDocuments,
    refetchInterval: (query) => {
      const items = query.state.data ?? [];
      return items.some((d) => d.status === "processing") ? 3000 : false;
    },
  });

  const { data: conversations = [] } = useQuery({
    queryKey: ["conversations"],
    queryFn: listConversations,
  });

  const { data: activeConv } = useQuery({
    queryKey: ["conversation", activeConvId],
    queryFn: () => getConversation(activeConvId!),
    enabled: Boolean(activeConvId),
  });

  const uploadMutation = useMutation({
    mutationFn: uploadDocument,
    onSuccess: () => {
      setUploadError(null);
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (err: Error) => {
      setUploadError(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDocument,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
  });

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadMutation.mutate(file);
    e.target.value = "";
  }

  async function handleExport(mode: "full" | "summary") {
    if (!activeConvId || exporting) return;
    setExporting(true);
    setChatError(null);
    try {
      await exportConversationPdf(activeConvId, mode);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || isStreaming) return;

    setChatError(null);
    setInput("");
    setOptimisticUserMsg(message);
    setStreamingText("");
    setStreamingSources([]);
    setIsStreaming(true);

    let resolvedConvId = activeConvId;

    try {
      await streamChat(
        {
          conversation_id: activeConvId,
          message,
          allow_general_fallback: allowFallback,
        },
        {
          onMeta: (meta) => {
            resolvedConvId = meta.conversation_id;
            setActiveConvId(meta.conversation_id);
            setStreamingSources(meta.sources);
          },
          onToken: (text) => {
            setStreamingText((prev) => prev + text);
          },
          onDone: async (done) => {
            resolvedConvId = done.conversation_id;
            await queryClient.invalidateQueries({
              queryKey: ["conversations"],
            });
            await queryClient.invalidateQueries({
              queryKey: ["conversation", done.conversation_id],
            });
            if (autoSpeak) {
              setStreamingText((latest) => {
                if (latest) speakText(latest, done.message_id);
                return latest;
              });
            }
          },
          onError: (detail) => {
            setChatError(detail);
          },
        },
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to send");
    } finally {
      setIsStreaming(false);
      setOptimisticUserMsg(null);
      setStreamingText("");
      setStreamingSources([]);
      if (resolvedConvId) {
        setActiveConvId(resolvedConvId);
      }
    }
  }

  const messages: MessageItem[] = activeConv?.messages ?? [];

  return (
    <AppShell
      user={user}
      headerActions={
        activeConvId ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport("full")}
              disabled={exporting}
              className="rounded-lg border border-zinc-700 bg-[#1c1d24] px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-zinc-600"
            >
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => handleExport("summary")}
              disabled={exporting}
              className="rounded-lg bg-[#635bff] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#5249f5]"
            >
              Study Notes PDF
            </button>
          </div>
        ) : null
      }
    >
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              AI Tutor
            </h1>
            <p className="text-xs text-slate-500">
              Answers grounded in your uploaded study material
            </p>
          </div>
        </div>

        <div className="grid flex-1 gap-4 md:grid-cols-[280px_1fr]">
        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Study Material</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="block">
                <span className="sr-only">Upload study material</span>
                <Input
                  type="file"
                  accept=".pdf,.docx,.pptx,.txt,.md"
                  onChange={handleFileChange}
                  disabled={uploadMutation.isPending}
                  className="cursor-pointer text-xs"
                />
              </label>
              {uploadError && (
                <p className="text-xs text-destructive">{uploadError}</p>
              )}
              <ul className="space-y-2 text-xs">
                {documents.length === 0 && (
                  <li className="text-muted-foreground">
                    No documents uploaded yet.
                  </li>
                )}
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-md border px-2 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{doc.filename}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {doc.status}
                        {doc.page_count > 0 ? ` • ${doc.page_count}p` : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => deleteMutation.mutate(doc.id)}
                      disabled={deleteMutation.isPending}
                    >
                      Del
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm">Conversations</CardTitle>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setActiveConvId(null)}
              >
                New
              </Button>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-xs">
                {conversations.length === 0 && (
                  <li className="text-muted-foreground">No chats yet.</li>
                )}
                {conversations.map((conv) => (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => setActiveConvId(conv.id)}
                      className={`w-full truncate rounded-md px-2 py-1.5 text-left transition-colors ${
                        activeConvId === conv.id
                          ? "bg-secondary font-medium"
                          : "hover:bg-muted"
                      }`}
                    >
                      {conv.title}
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </aside>

        <Card className="flex flex-col justify-between">
          <CardContent className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
            {messages.length === 0 && !optimisticUserMsg && (
              <div className="my-auto text-center text-sm text-muted-foreground">
                Upload your notes on the left and ask any question to begin.
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-1.5 rounded-xl p-3.5 text-sm ${
                  msg.role === "user"
                    ? "ml-auto max-w-[85%] bg-[#635bff] text-white"
                    : "mr-auto max-w-[90%] bg-slate-100 text-slate-900"
                }`}
              >
                {msg.role === "user" ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <MarkdownContent content={msg.content} />
                )}
                {msg.role === "assistant" && msg.sources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.sources.map((src) => (
                      <span
                        key={src.chunk_id}
                        className="rounded border bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        title={src.excerpt}
                      >
                        {src.filename} • p.{src.page_no}
                      </span>
                    ))}
                  </div>
                )}
                {msg.role === "assistant" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => speakText(msg.content, msg.id)}
                      className="rounded border bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {speakingMsgId === msg.id ? "Stop Reading" : "Read Aloud"}
                    </button>
                  </div>
                )}
                {msg.role === "assistant" && (
                  <MessageFeedbackControls messageId={msg.id} />
                )}
              </div>
            ))}

            {optimisticUserMsg && (
              <div className="ml-auto max-w-[85%] rounded-lg bg-primary p-3 text-sm text-primary-foreground">
                <p className="whitespace-pre-wrap">{optimisticUserMsg}</p>
              </div>
            )}

            {isStreaming && (
              <div className="mr-auto flex max-w-[90%] flex-col gap-1.5 rounded-xl bg-slate-100 p-3.5 text-sm text-slate-900">
                {streamingText ? (
                  <MarkdownContent content={streamingText} />
                ) : (
                  <p className="text-slate-500">Thinking...</p>
                )}
                {streamingSources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {streamingSources.map((src) => (
                      <span
                        key={src.chunk_id}
                        className="rounded border bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground"
                      >
                        {src.filename} • p.{src.page_no}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {chatError && (
              <p className="text-xs text-destructive" role="alert">
                {chatError}
              </p>
            )}
          </CardContent>

          <form onSubmit={handleSend} className="space-y-2 border-t p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowFallback}
                    onChange={(e) => setAllowFallback(e.target.checked)}
                  />
                  Allow general knowledge fallback
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={autoSpeak}
                    onChange={(e) => setAutoSpeak(e.target.checked)}
                  />
                  Auto-read answers aloud
                </label>
              </div>
              <button
                type="button"
                onClick={handleAgoraCheck}
                className="text-[11px] font-medium text-[#635bff] hover:underline"
              >
                Agora Voice Status
              </button>
            </div>
            {agoraStatus && (
              <p className="text-[11px] text-slate-600">{agoraStatus}</p>
            )}
            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question about your notes..."
                disabled={isStreaming}
              />
              <Button
                type="button"
                variant={recording ? "destructive" : "outline"}
                onClick={handleVoiceInput}
                disabled={isStreaming || transcribing}
              >
                {recording
                  ? "Stop"
                  : transcribing
                    ? "Transcribing..."
                    : "Voice"}
              </Button>
              <Button type="submit" disabled={isStreaming || !input.trim()}>
                {isStreaming ? "Streaming..." : "Send"}
              </Button>
            </div>
          </form>
        </Card>
        </div>
      </div>
    </AppShell>
  );
}

export default function TutorPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
          Loading tutor...
        </main>
      }
    >
      <AuthGuard>{(user) => <TutorWorkspace user={user} />}</AuthGuard>
    </Suspense>
  );
}
