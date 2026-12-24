# PyTicket

Modern, self-hosted issue tracking, agile sprints, custom workflows, analytics, and team collaboration built with **Next.js (App Router)**, **TypeScript**, **Prisma**, and **PostgreSQL**.

---

## Features Included (Phases 1–4 + Extensions)

| Area | What's Built |
|---|---|
| **Auth & Roles** | Secure JWT HttpOnly cookie sessions (`jose`), bcrypt password hashing, server-side RBAC (`ADMIN`, `MANAGER`, `MEMBER`, `VIEWER`), open self-registration (new accounts are `MEMBER`s with no projects until someone gives them access; the first account becomes `ADMIN`), admin user management, per-project roles (someone can be a Manager in one project and a Viewer in another), and password reset by email |
| **Projects & Custom Workflows** | Multi-project workspace with configurable columns per project (`To Do → In Progress → In Review → Testing → Done` by default; `PYW` showcases a 6-stage custom workflow), WIP limits, colors, and transition guardrails |
| **Custom Fields** | Text, number, date, dropdown, and checkbox fields added per project, shown on its tickets, tracked in history, and found by search |
| **Drag-and-Drop Board** | Smooth `@dnd-kit` Kanban board with optimistic updates, workflow rule validation, red **Blocked** badges, subtask progress bars, avatar filters, quick filters (My Issues, Blocked, Bugs), inline quick-create, and column editing for managers (add, rename, recolor, limit, reorder, delete) |
| **Backlog & Sprints** | Sprint creation, start, and **complete** rollover modal (move unfinished tickets to Backlog, next planned sprint, or new sprint), inline ranking, sprint assignment, and epic filter pills |
| **Epics → Stories → Subtasks** | Dedicated Epics tree view with live completion %, story point rollups, nested subtasks, and one-click completion checkboxes |
| **Linked Tickets** | `BLOCKS`, `DUPLICATES`, and `RELATES_TO` links with automatic high-contrast red **Blocked** badges and warning banners whenever a blocker is unresolved |
| **Timeline** | Project timeline of tickets, sprints, and releases with week and month zoom |
| **Pages** | Documents for each project in a page tree, with a rich text editor, autosave, search, and protection against overwriting a teammate's edits |
| **Calendar** | Month view of each project's tickets by due date, with sprints and releases |
| **Releases / Versions** | Track what ships in each version (`v1.0.0`, `v1.1.0`, `v2.0.0`), status breakdown bar, ship release action |
| **Ticket Details Drawer & Page** | Slide-over drawer + full `/tickets/[key]` page with inline editing, subtasks, links, file attachments (safe UUID storage), labels, multiple assignees, watchers who get a ticket's updates without being assigned, comment reactions, time tracking (original estimate, logged, remaining), GitHub PR/commit links, **@mention autocomplete comments**, and full audit history |
| **Reports & Analytics** | Live **Sprint Burndown** (ideal vs actual remaining points), **Velocity** (points per sprint), **Open Tickets per Person**, **Status Distribution** donut chart, tickets created and completed per week, typical time to finish, open tickets by priority, type and age, time logged per person, and CSV export |
| **Global Search** | `Cmd+K` / `Ctrl+K` command palette anywhere in the app + full `/search` page with faceted filters, built-in quick filters, private saved searches, and bulk edit (status, priority, assignee, sprint) |
| **Notifications** | In-app notification inbox with unread badges, `@mention` alerts, assignment/status/blocked alerts, and SMTP email delivery with automatic retries and an Email Outbox showing each message's status |
| **Automation Rules & Forms** | Trigger → condition → action rule engine executed live on ticket events + shareable public Intake Forms (`/forms/[slug]`) that submit tickets directly into projects |
| **GitHub** | Signed GitHub webhook ingestion (`/api/integrations/github/webhook`) auto-linking commits & PRs matching ticket keys |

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

### 4. Connect GitHub (Optional)
1. In PyTicket, open the project's **Settings → Integrations** and save a **Webhook Secret** (16+ random characters).
2. In the GitHub repository, add a webhook for `https://<your-host>/api/integrations/github/webhook` with content type `application/json`, the same secret, and the `push` and `pull_request` events.

Requests without a valid signature are rejected. An event links only to tickets in projects that use the matching secret. When a pull request is merged into the main branch, tickets named in its title or branch move to the project's first Done status, unless a workflow rule prevents it. Tickets named only in its description are linked but not moved.

#### Connect PyRepo
PyRepo shows and reviews code that is stored on GitHub. Each project has one repository.
1. On GitHub, create a **fine-grained personal access token** whose resource owner is your account or organization. Give it only the repositories PyRepo needs, with **Contents** and **Pull requests** set to read and write. To create repositories from PyRepo, it also needs **Administration** (read and write) and access to all repositories.
2. Set `GITHUB_TOKEN` and `GITHUB_OWNER` (that account or organization) on the server, then restart it.
3. Enter each project's repository in **Settings → GitHub**, or create one from PyRepo.

GitHub records pull requests, comments, approvals and merges under the token's account, so PyRepo adds the person's name to each. PyRepo itself keeps who opened a pull request and who its reviewers are. People can't approve their own, and approvals don't block merging.

Anyone who registers becomes a Member, so that alone doesn't open private code. Private repositories, new branches, pull requests, comments and approvals need the Manager role, or a role given in the project's **Settings → Access**. Merging needs Manager.

### 5. Turn On Email (Optional)
Set the `SMTP_*` variables and `NEXT_PUBLIC_APP_URL` (used for links in emails) in `.env`, then restart the server. Notifications are sent within about 15 seconds, and a failed message is retried up to 4 times. Notifications created while SMTP was off are not sent later.

Password reset needs email. Without SMTP, the "Forgot password?" page says that email isn't set up.

---

## Project Roles

People see only the projects they were given access to, on the **Users & Roles** page (admins) or in the project's **Settings → Access** (its managers). Admins see every project. A user's workspace role applies in each of their projects until the project overrides it there.

| Role | Can do |
|---|---|
| Viewer | Read, watch tickets, and react to comments |
| Member | Also create and edit tickets |
| Manager | Also manage sprints, releases, forms, custom fields, access, and settings, and delete tickets |
| Admin | Everything, in every project. Workspace-wide only |

Creating projects still depends on the workspace role (Manager or Admin). Every role can read the projects it was given access to.

---

## Seeded Accounts

| Role | Name | Email |
|---|---|---|
| **Admin** | Rohith Telidevara | `rohithtelidevara@gmail.com` |
| **Manager** | Rohith | `rohith4750@gmail.com` |

---

## Tech Stack

- **Frontend:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, MUI, Redux Toolkit (RTK Query), Lucide Icons, `@dnd-kit`, Recharts
- **API & Auth:** Next.js Route Handlers, Zod validation, `jose` HS256 JWT cookies, `bcryptjs`
- **Database:** PostgreSQL 16 + Prisma 6 ORM

## Code Layout

| Folder | What goes there |
|---|---|
| `src/frontend/` | Everything that runs in the browser: `components`, `hooks`, `store`, `api` (calls to the server), and `lib` |
| `src/backend/` | Server-only code: database, sign-in, permissions, workflow rules, automations, email, and input validation |
| `src/shared/` | Code both sides use: types, constants, roles, and small helpers |
| `src/app/` | Routes, where Next.js requires them: `app/api/` is the backend's, and every other page is the frontend's |

`src/frontend/` and `src/backend/` must not import from each other, and `src/shared/` must not import from either.

## Useful Scripts

- `npm run dev` — Start development server
- `npm run build` — Generate Prisma client & create production build
- `npm run typecheck` — Strict TypeScript verification
- `npm run db:push` — Sync Prisma schema to PostgreSQL
- `npm run db:seed` — **Deletes all existing data**, then seeds demo data
- `npm run db:studio` — Open Prisma Studio database explorer
