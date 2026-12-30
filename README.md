# Model Arena for the Team

An internal blind LLM evaluation workbench built with **FastAPI**, **React (Vite)**, **PostgreSQL (Supabase)**, and **OpenRouter**. Team members run prompts across multiple models in parallel, score responses blindly (or via an LLM Judge), and track rankings on task-specific leaderboards.

---

## Live Demo
- **Domain:** https://model-arena-one.vercel.app

---

## Project Structure

```text
model-arena/
├── frontend/                     # React + Vite SPA + Dockerfile
│   ├── src/
│   │   ├── api/client.js         # Fetch wrapper with JWT Bearer header
│   │   ├── components/
│   │   │   └── AuthGate.jsx      # Login / Register split-screen gate
│   │   ├── pages/
│   │   │   ├── ArenaPage.jsx     # Blind A/B/C bench, SSE streaming, retry & voting
│   │   │   ├── LeaderboardPage.jsx # Two-pane task leaderboards & vote ledger
│   │   │   └── NewTaskPage.jsx   # Create agency task, weights & model cost ($/1M)
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── Dockerfile
│   ├── package.json
│   └── vite.config.js
├── backend/                      # FastAPI async backend + Dockerfile + Railway config
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth.py           # POST /auth/register, POST /auth/login
│   │   │   ├── tasks.py          # GET /tasks, POST /tasks
│   │   │   ├── arena.py          # POST /arena/run (SSE), /retry/{id}, /vote
│   │   │   └── leaderboard.py    # GET /leaderboard, GET /leaderboard/{task_id}/votes
│   │   ├── models/               # SQLAlchemy models (User, Task, Run, Response, Vote)
│   │   ├── prompts/              # Versioned judge prompt (llm_judge_v1.txt)
│   │   ├── services/
│   │   │   ├── auth_service.py   # Bcrypt hashing & JWT auth
│   │   │   ├── openrouter_service.py # Parallel SSE streaming & 1M-token cost calc
│   │   │   └── judge_service.py  # OpenRouter Decisions API + speed/cost scoring
│   │   ├── database.py           # Async SQLAlchemy engine & session factory
│   │   └── main.py               # FastAPI app, lifespan (httpx client + seed) & CORS
│   ├── migrations/               # Alembic async migrations
│   ├── tests/                    # Pytest unit & integration tests
│   ├── alembic.ini
│   ├── Dockerfile
│   ├── pytest.ini
│   ├── railway.toml
│   └── requirements.txt
├── seed/
│   ├── seed_data.json            # Sample users, 5 agency tasks, and initial votes
│   └── loader.py                 # Idempotent startup seeder
├── .github/workflows/ci.yml      # GitHub Actions: ruff lint, pytest, vite build
├── .env.example                  # Required environment variables template
├── docker-compose.yml            # Local multi-container setup (backend + frontend)
└── README.md
```

---


## Prerequisites

- **Python 3.11+**
- **Node.js 20+**
- **PostgreSQL** database (e.g. a free **Supabase** project)
- **OpenRouter API key** (`https://openrouter.ai`)

---

## Run Locally (Without Docker)

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root and fill in your values:

```env
DATABASE_URL=postgresql+asyncpg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
OPENROUTER_API_KEY=your-openrouter-api-key
JWT_SECRET_KEY=your-strong-random-secret
JWT_ALGORITHM=HS256
CORS_ORIGINS=http://localhost:3000
VITE_API_URL=http://localhost:8000
```

### 2. Backend Setup & Run

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Run database migrations
python -m alembic upgrade head

# Start FastAPI server (auto-seeds on first boot)
python -m uvicorn app.main:app --reload --port 8000
```

- Health check: `http://localhost:8000/health`
- API docs: `http://localhost:8000/docs`

### 3. Frontend Setup & Run

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### 4. Run Backend Lint & Tests

```powershell
cd backend
python -m ruff check .
python -m pytest tests/ -v
```

---

## Run Locally (With Docker Compose)

Ensure `.env` is present in the repository root, then run:

```powershell
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000`
