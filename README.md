# PyTicket — by Pycube

Modern, self-hosted issue tracking, agile sprints, custom workflows, analytics, and team collaboration built with **Next.js (App Router)**, **TypeScript**, **Prisma**, and **PostgreSQL**.

---

## Features Included (Phases 1–4 + Extensions)

| Area | What's Built |
|---|---|
| **Auth & Roles** | Secure JWT HttpOnly cookie sessions (`jose`), bcrypt password hashing, server-side RBAC (`ADMIN`, `MANAGER`, `MEMBER`, `VIEWER`), login/register pages, and quick-fill demo accounts |
| **Projects & Custom Workflows** | Multi-project workspace with configurable columns per project (`To Do → In Progress → In Review → Testing → Done` by default; `PYW` showcases a 6-stage custom workflow), WIP limits, colors, and transition guardrails |
| **Drag-and-Drop Board** | Smooth `@dnd-kit` Kanban board with optimistic updates, workflow rule validation, red **Blocked** badges, subtask progress bars, avatar filters, quick filters (My Issues, Blocked, Bugs), and inline quick-create |
| **Backlog & Sprints** | Sprint creation, start, and **complete** rollover modal (move unfinished tickets to Backlog, next planned sprint, or new sprint), inline ranking, sprint assignment, and epic filter pills |
| **Epics → Stories → Subtasks** | Dedicated Epics tree view with live completion %, story point rollups, nested subtasks, and one-click completion checkboxes |
| **Linked Tickets** | `BLOCKS`, `DUPLICATES`, and `RELATES_TO` links with automatic high-contrast red **Blocked** badges and warning banners whenever a blocker is unresolved |
| **Releases / Versions** | Track what ships in each version (`v1.0.0`, `v1.1.0`, `v2.0.0`), status breakdown bar, ship release action with Slack announcement |
| **Ticket Details Drawer & Page** | Slide-over drawer + full `/tickets/[key]` page with inline editing, subtasks, links, drag-and-drop file attachments (safe UUID storage), GitHub PR/commit links, **@mention autocomplete comments**, and full audit history |
| **Reports & Analytics** | Live **Sprint Burndown** (ideal vs actual remaining points), **Velocity** (points per sprint), **Open Tickets per Person**, **Status Distribution** donut chart, and CSV export |
| **Global Search** | `Cmd+K` / `Ctrl+K` command palette anywhere in the app + full `/search` page with faceted filters and saved presets |
| **Notifications & Email Outbox** | In-app notification inbox with unread badges, `@mention` alerts, assignment/status/blocked alerts, and an Email Outbox ready for SMTP delivery |
| **Automation Rules & Forms** | Trigger → condition → action rule engine executed live on ticket events + shareable public Intake Forms (`/forms/[slug]`) that submit tickets directly into projects |
| **GitHub & Slack** | GitHub webhook ingestion (`/api/integrations/github/webhook`) auto-linking commits & PRs matching ticket keys, plus Slack webhook dispatcher & delivery log |

---

## Quick Start

### 1. Start PostgreSQL
```bash
docker compose up -d
```

### 2. Configure Environment
Copy `.env.example` to `.env`, then set `AUTH_SECRET` (32+ random characters) and `SEED_PASSWORD` (used for the seeded accounts).

### 3. Install, Push Schema, Seed & Run
```bash
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open **http://localhost:3000** and sign in!

---

## Seeded Accounts

| Role | Name | Email |
|---|---|---|
| **Admin** | Rohith Telidevara | `rohithtelidevara@gmail.com` |
| **Manager** | Rohith | `rohith4750@gmail.com` |

---

## Tech Stack

- **Frontend:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Lucide Icons, `@dnd-kit`, Recharts
- **API & Auth:** Next.js Route Handlers, Zod validation, `jose` HS256 JWT cookies, `bcryptjs`
- **Database:** PostgreSQL 16 + Prisma 6 ORM

## Useful Scripts

- `npm run dev` — Start development server
- `npm run build` — Generate Prisma client & create production build
- `npm run typecheck` — Strict TypeScript verification
- `npm run db:push` — Sync Prisma schema to PostgreSQL
- `npm run db:seed` — **Deletes all existing data**, then seeds Pycube demo data
- `npm run db:studio` — Open Prisma Studio database explorer
