# Pathwise

**Pathwise** is an AI learning companion for students that unifies a RAG-grounded Socratic tutor, interactive AI quiz generator, visual flowchart/mind-map studio, hybrid course/video recommender, SM-2 spaced-repetition study planner, and a screen-aware Chrome Manifest V3 extension.

- **Web App (Vercel):** https://pathwise-plum-psi.vercel.app
- **Backend API (Render):** https://pathwise-pvo9.onrender.com

---

## Implemented Features

- **Authentication & Onboarding:** Email/password (Argon2id) + Google OAuth 2.0 (PKCE), short-lived JWT access tokens (in-memory only), rotating `httpOnly` refresh cookies with reuse detection, personalized onboarding profile, `/privacy` policy, and one-click `DELETE /me` account removal.
- **Midnight-Dark Dashboard:** Dynamic topic-themed module covers, live monthly calendar, Recharts weekly activity area chart, recent tutor chats, today's study plan, and quick product feedback (`/dashboard/summary` with 60s cache).
- **AI Tutor with RAG:** Upload PDF, DOCX, PPTX, or text files (`PyMuPDF`, `python-docx`, `python-pptx`), chunked and embedded (`768` dims via `gemini-embedding-001`), queried with hybrid search (`pgvector` HNSW cosine + PostgreSQL `TSVECTOR` GIN merged via Reciprocal Rank Fusion), and streamed over SSE with inline page citations.
- **AI Quiz Generator:** NotebookLM-style interactive quizzes (`/quiz`) on any topic or uploaded document with difficulty selection, Socratic hints, instant answer explanations, source citations, and score tracking.
- **Visual Learning Studio:** Generates editable **Mermaid** flowcharts and **Markmap** mind maps with server-side syntax validation, SVG download, and inclusion in PDF exports.
- **PDF Export & Feedback:** Server-side **ReportLab** PDF export (`full`, `selected`, or AI `summary` study notes) with Markdown formatting, citations, and saved diagrams, plus per-message Helpful/Needs-work feedback.
- **Hybrid Recommendations:** Combines cached YouTube Data API v3 results (3-day TTL) with a curated free/paid course catalog, ranked by topic, level, and user interactions (`like`, `save`, `dislike`).
- **Study Planner (SM-2):** Breaks exam goals into timed sessions, schedules within daily hour budgets, schedules SM-2 spaced-repetition revisions, auto-reschedules missed sessions, and exports `.ics` calendars.
- **Voice Input & Output:** In-browser `MediaRecorder` transcription via Gemini multimodal audio (`/voice/transcribe`), Web Speech `Read Aloud` / auto-read, and an isolated Agora RTC token module (`/voice/agora/session`).
- **Chrome MV3 Extension (`apps/extension`):** Shadow DOM overlay on any webpage with visible-tab screenshot capture (`/chat/screen`), selected-text Q&A, note clipping to RAG, and quick flowcharts.

---

## Monorepo Layout

```text
pathwise/
  apps/
    web/            # Next.js 16 (App Router, TypeScript, Tailwind, shadcn/ui, TanStack Query)
    extension/      # Chrome MV3 extension (React + Vite + TypeScript, Shadow DOM)
  services/
    api/            # FastAPI, Pydantic v2, SQLAlchemy 2 Async, Alembic (0001-0006), pgvector
  docs/             # Architecture and documentation
  .github/workflows/# GitHub Actions CI (API, Web, Extension)
```

---

## Local Setup

### 1. Environment Variables

Copy the example environment files (never commit `.env` or `.env.local`):

```bash
cp services/api/.env.example services/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Configure `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and optionally `YOUTUBE_API_KEY` and `AGORA_APP_ID` / `AGORA_APP_CERTIFICATE` in `services/api/.env`.

### 2. Start Database & API

**Option A — Docker Compose:**
```bash
docker compose up --build
```

**Option B — Local Python (`services/api`):**
```bash
cd services/api
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Verify `http://localhost:8000/healthz` returns `{"status":"ok"}`.

### 3. Start the Web App (`apps/web`)

```bash
cd apps/web
npm install
npm run dev
```

Open `http://localhost:3000`.

### 4. Load the Chrome Extension (`apps/extension`)

```bash
cd apps/extension
npm install
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `apps/extension/dist`.

---

## Running Checks & Tests

```bash
# Backend lint + tests (17 pytest tests)
cd services/api
ruff check .
pytest -v

# Frontend lint + type-check + build
cd apps/web
npm run lint
npx next typegen && npx tsc --noEmit
npm run build

# Extension type-check + build
cd apps/extension
npm run build
```
