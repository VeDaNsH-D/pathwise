import { useAuthStore } from "@/lib/auth-store";

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

export type PreferredFormat = "video" | "reading" | "practice" | "mixed";

export interface Profile {
  level: string | null;
  subjects: string[];
  goals: string | null;
  preferred_format: PreferredFormat | null;
  daily_hours: number | null;
  onboarding_completed: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string;
  created_at: string;
  profile: Profile | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface OnboardingPayload {
  level: string;
  subjects: string[];
  goals: string;
  preferred_format: PreferredFormat;
  daily_hours: number;
}

let refreshPromise: Promise<string | null> | null = null;

export async function refreshSession(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        useAuthStore.getState().clear();
        return null;
      }
      const data = (await res.json()) as TokenResponse;
      useAuthStore.getState().setAccessToken(data.access_token);
      return data.access_token;
    } catch {
      useAuthStore.getState().clear();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  retryOnUnauthorized = true,
): Promise<T> {
  const token = useAuthStore.getState().accessToken;
  const headers = new Headers(init.headers);
  const isFormData =
    typeof FormData !== "undefined" && init.body instanceof FormData;
  if (!headers.has("Content-Type") && init.body && !isFormData) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && retryOnUnauthorized) {
    const newToken = await refreshSession();
    if (newToken) {
      return apiFetch<T>(path, init, false);
    }
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export async function loginWithPassword(
  email: string,
  password: string,
): Promise<TokenResponse> {
  const data = await apiFetch<TokenResponse>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    },
    false,
  );
  useAuthStore.getState().setAccessToken(data.access_token);
  return data;
}

export async function registerWithPassword(
  name: string,
  email: string,
  password: string,
): Promise<TokenResponse> {
  const data = await apiFetch<TokenResponse>(
    "/auth/register",
    {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    },
    false,
  );
  useAuthStore.getState().setAccessToken(data.access_token);
  return data;
}

export async function exchangeOAuthCode(code: string): Promise<TokenResponse> {
  const data = await apiFetch<TokenResponse>(
    "/auth/exchange",
    {
      method: "POST",
      body: JSON.stringify({ code }),
    },
    false,
  );
  useAuthStore.getState().setAccessToken(data.access_token);
  return data;
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<void>("/auth/logout", { method: "POST" }, false);
  } finally {
    useAuthStore.getState().clear();
  }
}

export function fetchMe(): Promise<User> {
  return apiFetch<User>("/me");
}

export function submitOnboarding(payload: OnboardingPayload): Promise<User> {
  return apiFetch<User>("/me/onboarding", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface DocumentItem {
  id: string;
  filename: string;
  status: "processing" | "ready" | "failed" | string;
  page_count: number;
  created_at: string;
}

export interface SourceItem {
  chunk_id: string;
  document_id: string;
  filename: string;
  page_no: number;
  excerpt: string;
}

export interface MessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: SourceItem[];
  tokens: number;
  created_at: string;
}

export interface ConversationItem {
  id: string;
  title: string;
  summary: string | null;
  created_at: string;
}

export interface ConversationDetail extends ConversationItem {
  messages: MessageItem[];
}

export function listDocuments(): Promise<DocumentItem[]> {
  return apiFetch<DocumentItem[]>("/documents");
}

export function uploadDocument(file: File): Promise<DocumentItem> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<DocumentItem>("/documents", {
    method: "POST",
    body: form,
  });
}

export function deleteDocument(documentId: string): Promise<void> {
  return apiFetch<void>(`/documents/${documentId}`, { method: "DELETE" });
}

export function listConversations(): Promise<ConversationItem[]> {
  return apiFetch<ConversationItem[]>("/conversations");
}

export function getConversation(
  conversationId: string,
): Promise<ConversationDetail> {
  return apiFetch<ConversationDetail>(`/conversations/${conversationId}`);
}

export type FeedbackTag =
  | "incorrect"
  | "too_hard"
  | "too_easy"
  | "not_relevant";

export interface FeedbackCreate {
  target_type: "message" | "recommendation" | "product";
  target_id?: string | null;
  rating: number;
  tags?: FeedbackTag[];
  comment?: string | null;
}

export function submitFeedback(payload: FeedbackCreate): Promise<unknown> {
  return apiFetch("/feedback", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface DashboardSummary {
  learning_streak: number;
  topics_summary: {
    mastered: number;
    in_progress: number;
    total_documents: number;
  };
  recent_chats: {
    id: string;
    title: string;
    created_at: string;
    message_count: number;
  }[];
  weekly_activity: {
    date: string;
    label: string;
    messages: number;
    minutes: number;
  }[];
  today_plan: {
    id: string;
    topic: string;
    duration_minutes: number;
    status: string;
    scheduled_at: string;
  }[];
  recommended_resources: {
    id: string;
    title: string;
    provider: string;
    kind: string;
    url: string;
    is_free: boolean;
  }[];
}

export function getDashboardSummary(): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>("/dashboard/summary");
}

export async function exportConversationPdf(
  conversationId: string,
  mode: "full" | "summary",
): Promise<void> {
  let token = useAuthStore.getState().accessToken;
  const doFetch = (bearer: string | null) =>
    fetch(`${API_URL}/conversations/${conversationId}/export`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify({ mode }),
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    token = await refreshSession();
    if (token) res = await doFetch(token);
  }
  if (!res.ok) {
    throw new ApiError(res.status, `Export failed (${res.status})`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `pathwise-${mode}-${conversationId.slice(0, 8)}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

// --- Week 6: Recommendations ---

export interface ResourceItem {
  id: string;
  kind: "youtube" | "course" | string;
  title: string;
  url: string;
  provider: string;
  is_free: boolean;
  price: number | null;
  level: string;
  duration_minutes: number;
  language: string;
  description: string | null;
  score: number;
  why_this: string;
  user_action: string | null;
}

export function getRecommendations(params: {
  topic?: string;
  free?: "all" | "free" | "paid";
  level?: string;
  max_duration?: number;
}): Promise<ResourceItem[]> {
  const qs = new URLSearchParams();
  if (params.topic) qs.set("topic", params.topic);
  if (params.free) qs.set("free", params.free);
  if (params.level) qs.set("level", params.level);
  if (params.max_duration) qs.set("max_duration", String(params.max_duration));
  const query = qs.toString();
  return apiFetch<ResourceItem[]>(`/recommendations${query ? `?${query}` : ""}`);
}

export function recordInteraction(
  resourceId: string,
  action: "view" | "click" | "save" | "like" | "dislike",
): Promise<unknown> {
  return apiFetch("/interactions", {
    method: "POST",
    body: JSON.stringify({ resource_id: resourceId, action }),
  });
}

// --- Week 7: Visuals ---

export interface DiagramItem {
  id: string;
  message_id: string | null;
  type: "flowchart" | "mindmap";
  title: string;
  source_text: string;
  created_at: string;
}

export function listDiagrams(): Promise<DiagramItem[]> {
  return apiFetch<DiagramItem[]>("/diagrams");
}

export function generateDiagram(
  kind: "flowchart" | "mindmap",
  payload: { topic?: string; message_id?: string; document_id?: string },
): Promise<DiagramItem> {
  return apiFetch<DiagramItem>(`/diagrams/${kind}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// --- Week 8: Study Planner ---

export interface PlanItem {
  id: string;
  plan_id: string;
  topic: string;
  scheduled_at: string;
  duration_minutes: number;
  status: "pending" | "completed" | "missed";
  repetitions: number;
  ease_factor: number;
  interval_days: number;
  next_review_at: string | null;
}

export interface Plan {
  id: string;
  goal: string;
  start_date: string;
  end_date: string;
  created_at: string;
  items: PlanItem[];
}

export function generatePlan(payload: {
  goal: string;
  exam_date?: string;
  daily_hours: number;
  weak_topics: string[];
}): Promise<Plan> {
  return apiFetch<Plan>("/plans/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listPlans(): Promise<Plan[]> {
  return apiFetch<Plan[]>("/plans");
}

export function getTodayPlan(): Promise<PlanItem[]> {
  return apiFetch<PlanItem[]>("/plans/today");
}

export function updatePlanItem(
  itemId: string,
  status: "completed" | "missed" | "pending",
  quality = 4,
): Promise<PlanItem> {
  return apiFetch<PlanItem>(`/plan-items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ status, quality }),
  });
}

export async function downloadPlanIcs(planId: string): Promise<void> {
  let token = useAuthStore.getState().accessToken;
  const doFetch = (bearer: string | null) =>
    fetch(`${API_URL}/plans/${planId}/ics`, {
      credentials: "include",
      headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
    });
  let res = await doFetch(token);
  if (res.status === 401) {
    token = await refreshSession();
    if (token) res = await doFetch(token);
  }
  if (!res.ok) throw new ApiError(res.status, "ICS export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pathwise-plan-${planId.slice(0, 8)}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// --- Week 9 & 10: Voice & Account Deletion ---

export async function transcribeAudio(blob: Blob): Promise<{ text: string }> {
  const form = new FormData();
  form.append("file", blob, "recording.webm");
  return apiFetch<{ text: string }>("/voice/transcribe", {
    method: "POST",
    body: form,
  });
}

export interface AgoraSession {
  enabled: boolean;
  provider: string;
  app_id: string | null;
  channel: string;
  uid: number;
  token: string | null;
  expires_at: number | null;
  message: string;
}

export function startAgoraSession(): Promise<AgoraSession> {
  return apiFetch<AgoraSession>("/voice/agora/session", { method: "POST" });
}

// --- Quiz Generator ---

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  hint: string;
  explanation: string;
  source_citation: string | null;
}

export interface QuizItem {
  id: string;
  title: string;
  topic: string;
  difficulty: string;
  questions: QuizQuestion[];
  score: number | null;
  total_questions: number;
  created_at: string;
}

export interface QuizSubmitResult {
  quiz_id: string;
  score: number;
  total_questions: number;
  percentage: number;
  results: {
    question_id: string;
    selected_index: number | null;
    correct_index: number;
    is_correct: boolean;
  }[];
}

export function generateQuiz(payload: {
  topic: string;
  document_id?: string | null;
  difficulty: "easy" | "medium" | "hard";
  num_questions: number;
}): Promise<QuizItem> {
  return apiFetch<QuizItem>("/quizzes/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listQuizzes(): Promise<QuizItem[]> {
  return apiFetch<QuizItem[]>("/quizzes");
}

export function submitQuiz(
  quizId: string,
  answers: Record<string, number>,
): Promise<QuizSubmitResult> {
  return apiFetch<QuizSubmitResult>(`/quizzes/${quizId}/submit`, {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
}

export async function deleteAccount(): Promise<void> {
  await apiFetch<void>("/me", { method: "DELETE" });
  useAuthStore.getState().clear();
}

export interface StreamChatCallbacks {
  onMeta?: (data: { conversation_id: string; sources: SourceItem[] }) => void;
  onToken?: (text: string) => void;
  onDone?: (data: {
    conversation_id: string;
    message_id: string;
    tokens: number;
  }) => void;
  onError?: (detail: string) => void;
}

export async function streamChat(
  payload: {
    conversation_id?: string | null;
    message: string;
    allow_general_fallback?: boolean;
  },
  callbacks: StreamChatCallbacks,
): Promise<void> {
  let token = useAuthStore.getState().accessToken;
  const doFetch = (bearer: string | null) =>
    fetch(`${API_URL}/chat`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify(payload),
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    token = await refreshSession();
    if (token) {
      res = await doFetch(token);
    }
  }

  if (!res.ok || !res.body) {
    throw new ApiError(res.status, `Chat request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      let eventName = "message";
      let dataLine = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLine += line.slice(5).trim();
        }
      }
      if (!dataLine) continue;
      const parsed = JSON.parse(dataLine) as Record<string, unknown>;
      if (eventName === "meta") {
        callbacks.onMeta?.(
          parsed as { conversation_id: string; sources: SourceItem[] },
        );
      } else if (eventName === "token") {
        callbacks.onToken?.(String(parsed.text ?? ""));
      } else if (eventName === "done") {
        callbacks.onDone?.(
          parsed as {
            conversation_id: string;
            message_id: string;
            tokens: number;
          },
        );
      } else if (eventName === "error") {
        callbacks.onError?.(String(parsed.detail ?? "Stream error"));
      }
    }
  }
}
