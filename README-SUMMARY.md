# CAPACITI Placement Portal

A placement portal for CAPACITI with four roles: candidates, Tech Team, TDC and recruiters. Candidates move through the placement stages while Tech Team scores their work, the TDC manages each stage and releases candidates to recruiters, and recruiters interview and hire. Each candidate follows their own progress live.

For full details, see [README.md](README.md).

## Features

- **Separate dashboard per role**, opened automatically from the email address
- **Status bar** for each candidate: Enrolled → In Training → Work Ready → Placed → Completed
- **Stage rules enforced by the API and the database**: no skipping stages, a written reason for moving back, and every move recorded in an audit log
- **Releasing candidates to recruiters**: recruiters only see candidates the TDC marked Work Ready and released
- **Live updates** over Server-Sent Events: interviews, stage changes, feedback, feed posts and birthdays appear without a refresh
- **Scorecards** for presentations, with TDC feedback and control over what recruiters see
- **Cohort feed, calendar and notifications**, plus birthday confetti (skipped when reduced motion is on)
- **CV builder:** live A4 preview, three templates, a strength score, AI writing help, PDF export, and "Use as my CV"
- **Interview practice:** stream-specific questions, typed or spoken answers, scored feedback, a progress chart, and live progress for the TDC
- **Placement assistant chatbot** that always answers: AI when a provider is set, and a built-in offline coach otherwise
- **One session per tab**, so you can run all four roles side by side in one browser and watch everything update live
- **Five languages**: English, isiZulu, isiXhosa, Afrikaans, Sepedi
- **Light and dark mode**, WCAG AA contrast, full keyboard support, and a guided tour on first visit

## The email decides the role

| Email | Role |
|---|---|
| `name.surname@candidate.capaciti.org.za` | Candidate |
| `name.surname@techteam.capaciti.org.za` | Tech Team |
| `name.surname@tdc.capaciti.org.za` | TDC |
| `anyone@company.recruiter.co.za` | Recruiter (any company) |

Only candidates choose a stream: **Web Development, Software Engineering, IT Support, Data Analytics or Cloud Computing.** Tech Team and TDC work across every stream.

## Tech stack

| Part | Tools |
|---|---|
| Frontend | Vue 3, Vite, Vue Router, Pinia, Tailwind CSS, vue-i18n, FullCalendar |
| Backend | Node.js, Express, better-sqlite3, JWT (httpOnly cookie), bcryptjs, node-cron, helmet |
| Real-time | Server-Sent Events |
| Database | SQLite (`capaciti.db`, created on first run) |

## Quick start

Needs **Node.js 20 or newer**. Open the inner `capaciti-portal` folder in VS Code.

```bash
# Terminal 1: API on http://localhost:4000
cp .env.example server/.env        # Windows: Copy-Item .env.example server\.env
cd server
npm install
npm start
```

```bash
# Terminal 2: website on http://localhost:5173
cd client
npm install
npm run dev
```

Then open **http://localhost:5173** and sign in:

| Email | Password |
|---|---|
| `tdc.lead@tdc.capaciti.org.za` | `Password123!` |

Everyone else signs up through **Create an account**.

## Main settings (`server/.env`)

| Setting | What it does |
|---|---|
| `JWT_SECRET` | Signs login sessions. Required in production (32+ characters) |
| `DEMO_MODE` | `true` shows the Demo controls and the **Try skip** button. Keep `false` in production |
| `RECRUITER_APPROVAL` | `true` makes a TDC approve each new recruiter. Default `false` |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | Optional AI provider (OpenAI, Groq, Gemini, OpenRouter or local Ollama). Without one, the offline coach is used |
| `CAPACITI_DOMAIN` | Domain used for role addresses. Default `capaciti.org.za` |

## Project structure

```
capaciti-portal/
├── client/   Vue app (views, components, stores, 5 language packs)
├── server/   Express API (routes, middleware, services, SQLite schema, cron)
├── .env.example
└── README.md
```

## Useful commands

| Command (inside `server`) | Purpose |
|---|---|
| `npm start` | Start the API |
| `npm run reset` | Delete all data and start fresh with only the TDC account |

| Command (inside `client`) | Purpose |
|---|---|
| `npm run dev` | Start the website |
| `npm run build` | Build for production (the API then serves it) |
| `npm run check:i18n` | Check all 5 language packs are complete |

## Security in place

Password hashing, httpOnly session cookies, role checks on every route, rate limits on login and sign-up, security headers, upload type checks, and a database that rejects invalid stage moves on its own.

## Known limits

- **No email confirmation.** Anyone who types a `tdc.` address gets the TDC dashboard. That's fine for demos, but add confirmation or invite-only staff accounts before using real data.
- **No password reset yet.**
- **Sessions can't be revoked early.** A login stays valid for up to 7 days.
- **The offline coach and question bank are in English.** Set an AI provider to get answers and questions in every language.
