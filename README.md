# Pathwise

AI learning companion for students — personal tutor with RAG, curated learning paths, visual summaries, and a study planner.

## Monorepo Layout

```text
pathwise/
  apps/
    web/            # Next.js (App Router, TypeScript, Tailwind, shadcn/ui, TanStack Query)
    extension/      # Chrome MV3 extension (upcoming)
  services/
    api/            # FastAPI backend, SQLAlchemy 2 async, Alembic, pgvector
  docs/             # Architecture, prompts, and project plan
  .github/workflows/
```

## Prerequisites

- **Docker & Docker Compose** (recommended for local Postgres + pgvector and API)
- **Node.js 22+** and **npm** (for `apps/web`)
- **Python 3.11+** (for running `services/api` outside Docker)

## Local Setup

### 1. Environment Variables

Copy the example environment files (never commit `.env` or `.env.local`):

```bash
cp services/api/.env.example services/api/.env
cp apps/web/.env.example apps/web/.env.local
```

### 2. Start Database & API with Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL (`pgvector/pgvector:pg16`), runs Alembic migrations (`CREATE EXTENSION IF NOT EXISTS vector`), and starts FastAPI on `http://localhost:8000`.

Verify the health endpoint:

```bash
curl http://localhost:8000/healthz
# {"status":"ok"}
```

### 3. Start the Web App (`apps/web`)

```bash
cd apps/web
npm install
npm run dev
```

Open `http://localhost:3000` (and `http://localhost:3000/login` for the login placeholder).

## Running Checks & Tests

### Backend (`services/api`)

```bash
cd services/api
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
ruff check .
pytest
```

### Frontend (`apps/web`)

```bash
cd apps/web
npm run lint
npx tsc --noEmit
npm run build
```
