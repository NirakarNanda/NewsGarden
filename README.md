<div align="center">

# 🌱 NewsGarden

**While you sleep, a tiny newsroom wakes up.**

A small AI newsroom that grows one calm newspaper edition a day.
15 cute agents collect, write, edit and design the pages.
Nothing publishes until a human approves it.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**[Live demo](https://newsgarden-jet.vercel.app)** · **[Backend health](https://newsgarden-backend.onrender.com/api/health)**

![The NewsGarden campus, where the agents work](./frontend/public/campus/backgrounds/campus-reference.png)

</div>

---

## The story

As a child, I loved reading the morning newspaper. I do not have that luxury
now. Mornings became scrolling through noise and remembering nothing.

I kept seeing creators build little offices full of UI agents, and I thought:
what if my newsroom looked like that, and grew one calm edition a day?

NewsGarden is the answer. A tiny pixel newsroom with a café, a manga library
and a badminton court, where AI agents do the daily work of a newspaper, and a
human still makes the final call.

> AI drafts. A human decides.

## Features

- **15 specialized agents** across discovery, research, editorial, visual,
  design and quality, coordinated by a Brain agent.
- **Live campus UI**: watch the agents work in their rooms in real time.
  Their state on screen is their real backend state, not an animation loop.
- **Human approval gate**: every edition waits in review. Publishing is
  impossible without an approved record, enforced by the backend.
- **Real newspaper pages**: broadsheet style editions with masthead, columns,
  headlines and illustrations, readable page by page.
- **Bring your own AI key**: visitors can run an edition with their own free
  AI API key. It is sent per run, kept only in session storage in the
  browser, and never stored or logged on the server.
- **Daily scheduler**: a fresh edition builds automatically every morning
  (07:00 by default), or on demand from the campus panel.
- **Realtime updates**: Server-Sent Events stream agent activity, run
  progress and edition status to the browser, with replay on reconnect.
- **Free to run**: free-tier friendly AI providers, free Wikimedia Commons
  images with attribution, and a demo mode that needs no backend at all.
- **Honest states**: live, degraded, offline and demo data are labelled as
  what they are. If any agent falls back from AI, the edition is labelled
  **"AI fallback used"**, never silently.

Current scope: tech, science and culture news. Politics, elections, war,
deaths, disasters and markets are out of scope by design.

## How it works

```
Browser
   |
   |  same-origin /api proxy
   v
Next.js frontend  <---- SSE /api/events (realtime) ----+
   |                                                    |
   v                                                    |
Express backend                                         |
   |                                                    |
   +--> Brain agent --> 15 specialized agents           |
   |         |                                          |
   |         +--> Collect stories (RSS)                 |
   |         +--> Research and fact check               |
   |         +--> Write and edit articles               |
   |         +--> Design newspaper pages                |
   |         +--> Quality review                        |
   |                                                    |
   +--> MongoDB (editions, articles, activity)          |
   |                                                    |
   +--> Edition waits in review ------------------------+
                |
                v
        Human approves --> Published
```

Edition lifecycle: `draft -> in-review -> approved -> published`.
There is no auto-publish path anywhere in the codebase. A revision request
sends the edition back with a note, and a rebuilt edition needs a fresh
approval.

## Tech stack

| Layer     | Technology                                                        |
| --------- | ----------------------------------------------------------------- |
| Frontend  | Next.js 15.5, React 19, TypeScript, Tailwind CSS 4, GSAP          |
| Backend   | Node.js, Express 5, TypeScript, Mongoose, Zod                     |
| Database  | MongoDB (local or Atlas)                                          |
| AI        | Ollama (local), Google Gemini, or any OpenAI-compatible API      |
| Realtime  | Server-Sent Events with replay and heartbeats                     |
| Images    | Wikimedia Commons (free, attributed), SVG placeholder fallback    |
| Tests     | Vitest (backend and frontend), Playwright e2e                     |
| Hosting   | Vercel (frontend), Render (backend), MongoDB Atlas                |
| Tooling   | npm workspaces monorepo, ESLint, Prettier, Docker Compose         |

## Quick start

Prerequisites: **Node.js 20.19+** (22 recommended), **npm**, and **MongoDB**
(local or Atlas). Install from the repo root only. This is an npm workspaces
monorepo with a single root `package-lock.json`.

```sh
# 1. Install (workspaces: shared, backend, frontend)
npm install

# 2. Configure the backend
cp backend/.env.example backend/.env
# Edit backend/.env: at minimum set MONGODB_URI.
# AI defaults to local Ollama, no key needed (see "AI providers").

# 3. Run everything (backend :4000 + frontend :3000)
npm run dev
```

Open http://localhost:3000. To build an edition immediately instead of
waiting for the 07:00 schedule, set `RUN_ON_START=true` in `backend/.env`,
or press **Run today's edition** on the campus panel (needs the API key if
`API_KEY` is set).

No backend handy? Set `NEXT_PUBLIC_USE_MOCK=true` in `frontend/.env.local`
for demo mode: every screen runs on built-in sample data behind a visible
**DEMO DATA** badge.

### Docker

```sh
cp backend/.env.example backend/.env   # once
docker compose up --build
```

Frontend `:3000`, backend `:4000`, MongoDB `:27017`, all with health checks.
Compose uses its own MongoDB by default and publishes ports on `127.0.0.1`
only. Ollama is expected on the host, or run it in compose with
`docker compose --profile ollama up --build`.

## Environment variables

Backend (`backend/.env`, template in `backend/.env.example`, never commit
real secrets):

| Variable                                  | Default                                | Purpose                                       |
| ----------------------------------------- | -------------------------------------- | --------------------------------------------- |
| `PORT`                                    | `4000`                                 | Backend listen port                           |
| `MONGODB_URI`                             | _(none, required)_                     | Database (local or Atlas SRV URI). Backend refuses to boot without it |
| `CORS_ORIGINS`                            | localhost dev origins                  | Comma-separated CORS allowlist                |
| `API_KEY`                                 | _(empty = open local dev)_             | Approval password. When set, ALL mutating routes need the `x-api-key` header. In production the backend refuses to boot without it |
| `AI_PROVIDER`                             | `ollama`                               | `ollama` \| `gemini` \| `openai`              |
| `OLLAMA_BASE_URL`                         | `http://localhost:11434`               | Ollama host                                   |
| `OLLAMA_MODEL`                            | `qwen3:4b`                             | Ollama model                                  |
| `GEMINI_API_KEY`                          | _(empty)_                              | Only for `AI_PROVIDER=gemini`                 |
| `GEMINI_MODEL`                            | `gemini-3.6-flash`                     | Only for `AI_PROVIDER=gemini`                 |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | _(empty)_                              | Only for `AI_PROVIDER=openai`                 |
| `DAILY_EDITION_CRON`                      | `0 7 * * *`                            | Daily edition schedule                        |
| `RUN_ON_START`                            | `false`                                | Build one edition at startup                  |
| `HEARTBEAT_INTERVAL_MS`                   | `15000`                                | Agent liveness interval                       |
| `AI_MAX_CONCURRENCY`                      | `4`                                    | Max parallel AI calls                         |
| `ACTIVITY_EVENT_TTL_DAYS`                 | `30` (`0` = keep forever)              | Activity event retention                      |
| `SMTP_HOST/PORT/USER/PASS/FROM`           | _(empty = console log)_                | Approval notification email (optional; also needs `nodemailer`, not a dependency) |
| `IMAGE_PROVIDER` / `IMAGE_API_KEY`        | `web` (free Wikimedia Commons)         | Leave `IMAGE_PROVIDER` commented out for free images; `placeholder` skips the web lookup |
| `FRONTEND_URL` / `BACKEND_INTERNAL_URL`   | `http://localhost:3000` / `http://localhost:4000` | CORS fallback / frontend to backend proxy target |

Frontend (`frontend/.env.local`, template in `frontend/.env.example`):

| Variable               | Default                 | Purpose                                                    |
| ---------------------- | ----------------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`  | `http://localhost:4000` | Direct backend URL (dev fallback; `/api` proxy is default) |
| `NEXT_PUBLIC_USE_MOCK` | `false`                 | `true` = demo mode: built-in fake data, visibly labelled   |

## AI providers (free options)

The AI path is env-driven and free by default:

- **Ollama** (default): fully local, no key. Install Ollama,
  `ollama pull qwen3:4b`, run.
- **Gemini**: `AI_PROVIDER=gemini` + `GEMINI_API_KEY` (generous free tier).
- **OpenAI-compatible**: `AI_PROVIDER=openai` + `AI_BASE_URL` / `AI_API_KEY`
  / `AI_MODEL`. This unlocks Groq, OpenRouter (`:free` models), Cerebras
  and similar free tiers.

Free cloud setup (Atlas + Groq) in `backend/.env`. All four AI lines are
needed together; `AI_MODEL` alone does nothing:

```ini
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/newsgarden
AI_PROVIDER=openai
AI_BASE_URL=https://api.groq.com/openai/v1
AI_API_KEY=<your free Groq key>
AI_MODEL=openai/gpt-oss-120b
# IMAGE_PROVIDER stays commented out = free Wikimedia images
```

Atlas note: allow your IP under Network Access, or the backend cannot
connect.

At startup the backend probes the configured provider; `GET /api/health`
reports `ai.reachable`. If the AI is unreachable, editions are still built
from collected stories and labelled **"AI fallback used"** everywhere,
never silently. Visitors can also bring their own free AI key in the UI;
it is used for that run only and never stored on the server.

## The human approval gate

- `POST /api/approval/:editionId/approve`: approve (API key required when
  `API_KEY` is set)
- `POST /api/approval/:editionId/revise`: send back with a note
- `POST /api/approval/:editionId/publish`: **returns 403 unless an approved
  `Approval` record exists**, even for authenticated callers

Only the latest decision counts. A revised or rebuilt edition cannot publish
on a historical approval, and double-publish is blocked.

## API overview

Base URL `/api` (same-origin through the frontend; direct on `:4000`).
Full reference: [docs/api.md](./docs/api.md).

| Method | Path                               | Notes                                                                   |
| ------ | ---------------------------------- | ----------------------------------------------------------------------- |
| GET    | `/`                                | Service index (name, version, links)                                    |
| GET    | `/api/health`                      | Status incl. `ai` provider reachability and model                       |
| GET    | `/api/agents`                      | Agent states                                                            |
| POST   | `/api/agents/:id/run`              | Dispatch an on-demand agent task                                        |
| GET    | `/api/articles` / `:articleId`     | Paginated articles                                                      |
| GET    | `/api/editions` / `:editionId`     | Editions; `aiFallback` flag when AI fallback was used                   |
| GET    | `/api/editions/run`                | Current/last run state                                                  |
| POST   | `/api/editions/run`                | Start an edition build, `202`; `409` if one is running (auth required) |
| GET    | `/api/approval/pending`            | Editions awaiting a human decision                                      |
| POST   | `/api/approval/:editionId/approve` | Approve (key-gated)                                                     |
| POST   | `/api/approval/:editionId/revise`  | Request revision with a note (key-gated)                                |
| POST   | `/api/approval/:editionId/publish` | Publish, **403 without an approved record** (key-gated)                 |
| GET    | `/api/activity`                    | Recent activity events (paginated)                                      |
| GET    | `/api/events`                      | **Server-Sent Events** realtime stream (`?since=` replay, heartbeats)   |

Errors are structured JSON: `{ success: false, error, code, path, requestId }`.
`/api` is rate-limited (300 requests / 15 min per IP; mutating routes
stricter at 60 / 15 min).

## Project structure

```
shared/      @newsgarden/shared: edition contract, event and agent types
backend/     Express API, agent engine, workflows, MongoDB models
frontend/    Next.js 15 app: campus UI, newsroom, edition/article readers
docs/        api.md, architecture.md, setup.md
render.yaml  Render blueprint for the backend
```

More detail: [docs/architecture.md](./docs/architecture.md) and
[docs/setup.md](./docs/setup.md).

## Scripts

Run from the repo root:

| Command             | What it does                                          |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | Backend + frontend together (works on PowerShell too) |
| `npm run build`     | Production builds: shared, backend, frontend          |
| `npm run typecheck` | `tsc --noEmit` in every workspace                     |
| `npm test`          | Vitest suites in backend + frontend                   |
| `npm run lint`      | ESLint in every workspace                             |
| `npm run format`    | Prettier write over the repo                          |

Per workspace: `npm run <script> --workspace=newsgarden-backend` (or
`newsgarden-frontend`, `@newsgarden/shared`). On a fresh clone, build the
shared package once first (`npm run build --workspace=@newsgarden/shared`)
before running a single workspace's dev, typecheck or test. The root
scripts above do this automatically.

## Deployment

The live setup runs entirely on free tiers:

- **Frontend on Vercel**: root directory `frontend`, Next.js framework.
  `NEXT_PUBLIC_API_URL` points at the backend, `NEXT_PUBLIC_USE_MOCK=false`.
- **Backend on Render**: long-running Express with scheduler and SSE, so it
  needs a real server process rather than serverless functions.
  [`render.yaml`](./render.yaml) is the blueprint; secrets (`MONGODB_URI`,
  `AI_API_KEY`) are entered in the Render dashboard, never committed, and
  `API_KEY` is generated by Render.
- **Database on MongoDB Atlas**: free cluster, with network access opened
  for the backend host.

Note: the free backend sleeps when idle, so the first request after a quiet
period can take around 50 seconds to wake up. That is the free tier, not a
bug.

## Security notes

- Mutating routes require the `x-api-key` header when `API_KEY` is set, and
  production refuses to boot without `API_KEY`.
- Bring-your-own AI keys travel in the `x-ai-api-key` header for a single
  run, live only in browser session storage, and are never stored or logged
  on the server.
- Secrets live in environment variables only. `.env` files are git-ignored
  and excluded from Docker images via `.dockerignore`.
- RSS feed URLs are validated before fetching (protocol and SSRF guards),
  and outbound AI and feed calls have timeouts.
- Rate limiting, Helmet headers and a CORS allowlist are on by default.
- Interrupted edition runs are marked failed on startup with a clear reason,
  instead of hanging in a draft state forever.

## Roadmap

- [ ] Archive browsing across past editions
- [ ] More desks beyond tech, science and culture
- [ ] Email delivery of the approved morning edition
- [ ] AI illustration provider alongside Wikimedia images
- [ ] Reader reactions and a letters-to-the-editor page

## Contributing

Issues and pull requests are welcome.

1. Fork the repo and create a branch.
2. `npm install` from the root, then `npm run dev`.
3. Before opening a PR, make sure `npm run typecheck`, `npm run lint` and
   `npm test` pass.
4. Keep the approval gate intact: nothing may publish without a human
   decision.

## Author

Built by **Nirakar Nanda** ([@NirakarNanda](https://github.com/NirakarNanda)).
Coded with Next.js and Node, accelerated with AI tools. AI made me faster,
not absent.

## License

MIT © 2026 [Nirakar Nanda](https://github.com/NirakarNanda).
See [LICENSE](./LICENSE).
