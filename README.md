# CAPACITI Placement Portal

A four-role placement portal for CAPACITI. Tech Team scores presentations, the TDC moves candidates through the stages and releases them to recruiters, recruiters interview and hire, and each candidate sees their own journey live.

**Stack:** Vue 3 (`<script setup>`), Vite, Vue Router, Pinia, Tailwind CSS, vue-i18n (5 languages), FullCalendar, canvas-confetti, @vueuse/core. The API runs on Node.js with Express, better-sqlite3, JWT in an httpOnly cookie, Server-Sent Events, node-cron and an OpenAI-compatible chat proxy.

---

## How to run

You need Node.js 18.17 or newer (tested on Node 22). Use two terminals.

```bash
# Terminal 1: API on http://localhost:4000
cp .env.example server/.env      # set JWT_SECRET; set DEMO_MODE=true for the demo controls
cd server && npm i && npm start
```

```bash
# Terminal 2: web app on http://localhost:5173
cd client && npm i && npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` and `/uploads` to the API, so the auth cookie and the SSE stream both run on one origin.

- `capaciti.db` is created automatically on first boot.
- To start again from nothing, run `cd server && npm run reset`.
- For production, run `cd client && npm run build`. Express then serves `client/dist` itself.
- `cd client && npm run check:i18n` checks that all 5 language packs have the same keys and placeholders, and that every key used in the code exists.

### The only seeded account

| Email | Password | Role |
|---|---|---|
| `tdc.lead@tdc.capaciti.org.za` | `Password123!` in development | TDC lead |

In production, the server requires `SEED_TDC_PASSWORD` (12+ characters) and refuses to start without it. Every other account is created through the **Register** form. Because nothing else is seeded, each dashboard first shows its designed empty state.

### The email address decides the role

There is no role picker. The server reads the role from the address at sign-up and stores it, so the same address always opens the same dashboard. Whatever "role" a request sends is ignored.

| Address | Role |
|---|---|
| `name.surname@candidate.capaciti.org.za` | Candidate |
| `name.surname@techteam.capaciti.org.za` | Tech Team |
| `name.surname@tdc.capaciti.org.za` | TDC |
| `anyone@<company>.recruiter.<tld>`, e.g. `sam.naidoo@acme.recruiter.co.za` | Recruiter (any company) |

- CAPACITI addresses must be `name.surname` (letters, with hyphens allowed, e.g. `mary-jane.van-wyk`).
- Any other address is refused, with a translated message saying why. The form shows the detected role as you type.
- **Sign-up logs you straight in** and opens your role's dashboard. There is no email confirmation step.
- **Only candidates choose a stream:** Web Development, Software Engineering, IT Support, Data Analytics or Cloud Computing. Tech Team and TDC work across every stream.
- **Optional recruiter approval:** set `RECRUITER_APPROVAL=true` to have a TDC approve each new recruiter before they can sign in. Pending recruiters then appear live on the TDC dashboard. It's off by default.
- **Without email confirmation, the address is a label, not proof.** Anyone who types a `tdc.` address gets the TDC dashboard. Before real use, add confirmation back or keep TDC accounts invite-only.
- The email can't be changed from the profile page, because changing it would change the role.
- The domain is configurable with `CAPACITI_DOMAIN`.

The only email the portal sends is the "you're approved" message to recruiters, when approval is on. It goes out through SMTP when `SMTP_HOST` is set; otherwise it's printed to the server console.

### Security hardening

- **Settings checked at boot:** in production, the server refuses to start without a 32+ character `JWT_SECRET` and a `SEED_TDC_PASSWORD`. In development, a random secret is generated on each boot instead of using a known one.
- **Sessions, one per tab:** each tab keeps its own JWT (HS256) in `sessionStorage` and sends it as `Authorization: Bearer`. There's no shared login cookie, so four tabs in one browser can be four different roles, and a new tab starts signed out. Browsers never attach Bearer headers automatically, which also rules out cross-site request forgery. The live stream uses a one-minute, single-purpose ticket instead of the session token. Each request reloads the user from the database, so a role change or a declined account takes effect immediately.
- **Passwords:** bcrypt (cost 12), at least 10 characters with a letter and a number. When the email doesn't exist, login still runs a dummy hash check so the response time doesn't reveal which addresses are registered.
- **Account states** (pending, declined) are only revealed to someone who knows the password.
- **Rate limits:** login (10 per 15 minutes per IP and email, 50 per IP), register, chat (20 per 5 minutes per user), CV help and interview feedback (40 per 5 minutes per user), and a ceiling on the whole API.
- **AI output can't inject markup:** chat replies are rendered with a small markdown renderer that escapes all HTML first and never creates links.
- **Security headers (helmet):** a strict Content Security Policy (no inline scripts), `nosniff`, `frame-ancestors 'none'`, no referrer, and HSTS in production.
- **Uploads:** images are checked by their real file signature, not just the declared type, so a script renamed to `.png` is rejected. PDFs must start with `%PDF-`. JSON bodies are limited to 100 KB, except on the upload routes (8 MB).
- **Demo features are off by default.** "Try skip", the birthday trigger and the Demo controls footer only exist with `DEMO_MODE=true`. Keep it off in production.
- **Proxies:** set `TRUST_PROXY` behind a load balancer so rate limits see real client IPs.

Still not covered: there's no email confirmation (see above), the session token is readable by page scripts (the strict CSP is the guard against injected scripts), tokens can't be revoked before they expire (7 days), there's no password reset flow yet, and the rate limiter keeps its counts in memory, so it resets on restart and won't share across several server processes.

---

## The roles

| Role | Can do | Cannot do |
|---|---|---|
| **Candidate** | See their own status bar (read-only). Upload a CV (PDF) and projects. Read scorecard feedback filtered by date. See interviews, bootcamps and upskilling meetings. Use the AI assistant. React in the cohort feed. | Change their own status, or see anyone else's data |
| **Tech Team** | See candidates in every stream. Submit scorecards (5 criteria scored 1 to 5, notes, presentation date). Manage certificate requirements for each stream. Post in the feed. | Change status, release candidates, or see recruiter interviews |
| **TDC** | Use the pipeline board. Make every status move. Mark candidates Work Ready. Release them to recruiters. Write scorecard feedback and decide what recruiters can see. Record skills gaps. Schedule bootcamps and meetings. See activity from every role. | |
| **Recruiter** | See only candidates who are **Work Ready and released**. View their CV, projects and the scorecards the TDC shared. Schedule interviews. Move each hire through Interview, Offer, Onboarding and Hired. | See anyone else. To a recruiter, every other candidate returns 404 |

Every route is protected by `requireAuth`, and role-specific routes also use `requireRole([...])`. All candidate reads go through `server/services/scope.js`, so each role's visibility rule is defined in one place. Candidate write routes also check ownership (`candidate_id === :id`).

---

## The one hard thing we built: enforced cross-role handoffs

### 1. The status state machine is enforced twice

`PATCH /api/candidates/:id/status` is the only way the status bar moves. It runs as **one SQLite transaction: validate, update, insert into the audit log, commit.**

- A forward move is allowed one step at a time: Enrolled → In Training → Work Ready → Placed → Completed.
- A backward move is also one step at a time, TDC only, and needs a written reason of at least 10 characters, which goes into `audit_log`.
- Completed is final.
- An invalid move returns a 400 with an i18n key, and nothing is written.

On top of that, **SQLite triggers** in `schema.sql` (`trg_candidates_stage_guard` and `trg_candidates_release_guard`) reject skipped stages, and releasing anyone who is not Work Ready, even when the SQL is run by hand.

**UI proof:** with `DEMO_MODE=true`, the TDC candidate page has a **Try skip** button. It asks for a non-adjacent move with the API check turned off on purpose, so the **database trigger** is what rejects it. The red toast explains that the transaction was aborted and no audit row was written. That flag can never loosen a rule, because adjacent moves are always validated as normal.

### 2. Handoff 1: the TDC releases a candidate to recruiters

`POST /api/candidates/:id/release` is the only code that sets `released_to_recruiter = 1`. In the release dialog, the TDC picks which scorecards recruiters may see. The recruiter query filters on both conditions:

```sql
WHERE c.current_stage = 'Work Ready' AND c.released_to_recruiter = 1
```

Moving someone back from Work Ready to In Training withdraws the release automatically.

**"Try to view an unreleased candidate"** (needs `DEMO_MODE=true`): sign in as a recruiter, open **Demo controls** in the footer, type the ID of any unreleased candidate (TDC users see the ID as "Candidate #N" on each detail page) and press **Try**. The API answers **404**, not 403, because that candidate does not exist for recruiters. You can also open `/candidates/<id>` directly as a recruiter and get the same result.

### 3. Handoff 2: an interview notifies the candidate and the TDC instantly

`POST /api/interviews` writes the interview row once. It then pushes SSE `interview:scheduled` and `notification` events to **the candidate** and **the TDC who released them** (`candidates.released_by`). Both dashboards update without a refresh: the candidate's "Coming up" card, the TDC activity feed, and both notification bells.

---

## Live updates (SSE)

`GET /api/stream` keeps one authenticated stream open per tab, with a heartbeat every 25 seconds. If the connection drops, the tab reconnects with a fresh ticket (backing off up to 15 seconds), then every open screen reloads its data so nothing missed during the gap stays stale. The server pushes these events:

`notification`, `birthday`, `candidate:updated`, `scorecard:updated`, `interview:scheduled`, `interview:updated`, `feed:new`, `feed:like`, `events:updated`, `certificates:updated`, `recruiters:pending`, `user:updated`, `practice:updated`.

**Tested with four tabs in one browser,** one per role. These all appear in the other tabs in about 0.1 seconds, with no refresh:

- a new candidate registering (on the TDC pipeline)
- a stage move (on the candidate's status bar and the Tech Team's queue)
- a feed post and its likes (in every feed)
- a release (on the recruiter's list)
- an interview (on the candidate's "Coming up" card and both notification bells)
- a name change (on the TDC's candidate page)
- a published CV and a finished practice round (on the candidate's page for the TDC and Tech Team)

Notifications are stored as `{"key": "...", "params": {...}}`, so each person reads them in their own language. Each user can switch notification types on or off on the Profile page.

## AI: always on, with or without a provider

Three features use AI: the **placement assistant**, the **CV writing help** and **interview practice**. Each works in one of two modes:

- **With a provider configured,** they use any OpenAI-compatible API, set by `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` in `server/.env`. Free options include Groq and Google Gemini, or Ollama running locally with no key. `.env.example` lists the exact settings. Answers come in the candidate's language.
- **With no provider, or when the provider fails,** a built-in offline coach takes over. It has a knowledge base covering the stages, scorecards, CVs, portfolios, STAR and interview prep, plus essentials for each of the five streams. It also has a question bank with 10 behavioural and 35 technical questions, and rule-based feedback. The candidate always gets an answer, never an error.

The chat panel shows which mode is active ("AI assistant" or "Offline coach"). The system prompt and key never leave the server (`server/services/chatbot.js`, `server/services/ai.js`). Replies stream token by token and render bold text, lists and code safely. History is kept in the tab, survives a reload, and is cleared on logout. The suggestion chips send a topic as well as the text, so they work offline in every language. The offline coach's free-text answers, the question bank and the "strong answer" outlines are in English. Feedback labels, scores and all the surrounding UI are translated.

## CV builder (candidates)

`/cv`: an editor with a **live A4 preview** and three templates (CAPACITI, Classic, Minimal).

- **Strength score out of 100**, with ten checks such as summary length, action verbs, numbers in bullets, skills and links. Each check tells you what to fix.
- **Autosave**, with a status indicator.
- **Starts from your profile:** name, email and portfolio projects. **Import from my portfolio** adds any new projects later.
- **Writing help:** "Write it for me" or "Improve" for the profile, and **Strengthen** on any bullet. You get three suggestions to pick from and edit. The AI is told never to invent employers, dates or numbers.
- **Download PDF** renders the CV on the server with PDFKit, with section headings in your language.
- **Use as my CV** turns it into the official CV that recruiters and the TDC see. Their screens update live.

## Interview practice (candidates)

`/practice`: choose a stream, question type (mixed, behavioural or technical), 3 or 5 questions, and entry or intermediate level.

- **Answering:** type your answer, or **speak it** with the browser's speech recognition (Chrome and Edge). **Read the question aloud** is also available, and a timer runs for each question.
- **Feedback on every answer:** a score out of 5, what worked, what to improve, and what a strong answer covers. The offline scoring looks at the key points covered, length, STAR structure, specifics and filler words.
- **After the round:** a summary, plus a progress chart of recent rounds. You can resume an unfinished round.
- **Privacy:** the TDC and Tech Team see a live **progress card** on the candidate's page (rounds, average, trend), but **never the answers**.

## Birthdays and confetti

- A node-cron job runs daily at 00:00 in `TZ`, which defaults to Africa/Johannesburg. It notifies each birthday person and their stream peers (plus every TDC), and broadcasts a live `birthday` event. The same job runs at boot to catch up, when someone registers with today's birthday, and, with `DEMO_MODE=true`, from TDC **Demo controls → Run the birthday job now**. A `birthday_runs` table stops anyone being celebrated twice on the same day.
- When a candidate logs in, or a cohort-mate's birthday event arrives, a chevron card appears with a confetti burst. The burst fires once per session per birthday, and with `prefers-reduced-motion` the card appears without confetti. The bell also gets a notification.
- The calendar marks today's birthdays with a chevron badge.

## Accessibility

The app includes:

- a skip link and visible `:focus-visible` rings
- `aria-label` on every icon button
- `aria-live` on toasts, the bell, the theme toggle, form errors and the tour
- `aria-describedby` linking each form field to its error
- focus-trapped modals and tour, and Escape to close
- a native `<select>` for language
- keyboard-reachable everything

**Contrast:** coral `#F04E45` on white is only 3.6:1, so it is used for accents. Text and buttons use `coral-strong #D3372E` (4.6:1 with white). On navy, text uses `#FF7A70` (6.1:1). Muted text is `#5A6279` (6.1:1) in light mode and `#A0A6B8` (6.4:1) in dark mode. All of these meet WCAG AA.

**Theme:** the first visit follows `prefers-color-scheme`. After that, your choice is saved to localStorage and to your user record. Every component reads semantic CSS variables, so dark mode covers everything.

**Layouts:** below 768px you get a bottom nav, at 768px an icon rail, and at 1280px and up a full sidebar.

## Languages

The packs are English, isiZulu, isiXhosa, Afrikaans and Sepedi (`client/src/i18n/*.json`, 748 keys each). There is no hardcoded UI text. Server errors and validation messages come back as i18n keys plus params, and the client translates them. Switching language is instant, and the choice is saved to your user record and to localStorage.

The translations were written for this build. Please have a first-language speaker check the isiZulu, isiXhosa and Sepedi wording before production.

## Guided tour

The tour uses a custom composable (`useTour.js`) and `TourOverlay.vue`: a spotlight, a positioned tooltip, a focus trap, `aria-live` step announcements, and Escape to skip. Each role gets its own 4 to 6 steps. The candidate tour includes the CV builder and interview practice. Skipping or finishing sets `tour_completed = 1` on the user record, so the tour never shows again on any device. **Profile → Show the guided tour again** brings it back.

## Schema notes

`server/db/schema.sql` follows the brief, plus a few small additions (each is marked `ext` in the file):

- `candidates`: `released_by`, `released_at`, `stage_changed_at` (for "days in stage"), `skills_gap_notes`, `skills_gap_tags`
- `users`: `notification_prefs`, `approved` (1 approved, 0 pending, -1 declined), and `email_verified`, which is kept for older databases but no longer used
- `db/migrate.js` fixes older databases at boot: it unlocks accounts that were waiting for confirmation, renames the old Software Development stream to Software Engineering, and clears streams on non-candidates
- `events.candidate_id`, for one-to-one upskilling meetings
- `feed_likes`, so each person can like a post only once
- `birthday_runs`, to keep the birthday job idempotent
- a `CHECK` on `interviews.status`
- `cv_documents`: one working CV per candidate, plus when it was last made official
- `practice_sessions`: questions, answers and feedback as JSON, the overall score and the mode (AI or offline)
- the two guard triggers

`PRAGMA foreign_keys = ON` is set at boot and checked.

## API

| Area | Endpoints |
|---|---|
| Config | `GET /api/config` (public settings: demo mode, domain, approval, mail, whether AI is configured) |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Users | `PATCH /api/users/me`, `GET /api/users/birthdays/today`, `GET /api/users/recruiters/pending` (TDC), `POST /api/users/:id/approve` (TDC), `POST /api/users/:id/decline` (TDC; used when `RECRUITER_APPROVAL=true`) |
| Candidates | `GET /api/candidates`, `GET /api/candidates/work-ready` (recruiter), `GET /api/candidates/activity` (TDC), `GET /api/candidates/:id`, `GET /api/candidates/:id/cv`, `GET /api/candidates/:id/audit`, `PATCH /api/candidates/:id/status` (TDC), `POST /api/candidates/:id/release` (TDC), `PATCH /api/candidates/:id/skills-gap` (TDC) |
| Projects | `GET /api/candidates/:id/projects`, `POST /api/candidates/:id/projects`, `DELETE /api/candidates/:id/projects/:projectId`, `POST /api/candidates/:id/cv` (own candidate only) |
| Scorecards | `POST /api/scorecards` (Tech Team), `GET /api/scorecards?candidateId=&from=&to=&pending=1&mine=1`, `PATCH /api/scorecards/:id/feedback` (TDC), `PATCH /api/scorecards/:id/share` (TDC) |
| Certificates | `GET /api/certificates?stream=`, `POST`, `PATCH /:id`, `DELETE /:id` (Tech Team, any stream) |
| Interviews | `POST /api/interviews` (recruiter, sends SSE to the candidate and TDC), `GET /api/interviews?candidateId=`, `PATCH /api/interviews/:id/status` (recruiter) |
| Events | `GET /api/events` (events, interviews and birthdays combined, scoped by role), `POST /api/events` (TDC) |
| Feed | `GET /api/feed`, `POST /api/feed` (Tech Team and TDC), `POST /api/feed/:id/like` |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` |
| CV builder | `GET /api/cv`, `PUT /api/cv` (autosave), `POST /api/cv/pdf`, `POST /api/cv/publish`, `POST /api/cv/assist` (candidate, own CV only) |
| Interview practice | `POST /api/practice/sessions`, `POST /api/practice/sessions/:id/answers`, `POST /api/practice/sessions/:id/finish`, `GET /api/practice/sessions`, `GET /api/practice/sessions/:id` (candidate, own only), `GET /api/practice/summary/:candidateId` (TDC and Tech Team: scores only) |
| Chat, Stream, Demo | `POST /api/chat` (candidate, SSE), `POST /api/stream/ticket`, `GET /api/stream?ticket=` (SSE), `POST /api/demo/birthdays` (TDC, demo mode only) |

CVs are stored outside the public folder and served only through `/api/candidates/:id/cv`, which checks who is asking. The app fetches them with the tab's session and opens them in a new tab. Images (avatars, project screenshots, feed images) are served at `/uploads/img` under long random file names, so the URL itself is the key and every tab can load them whichever role it's signed in as.

---

## 5-minute demo script

Set `DEMO_MODE=true` in `server/.env` first, so the Demo controls and **Try skip** appear. Open three or four tabs in the same browser, one per role, so you can watch live updates arrive. Each tab keeps its own sign-in.

**0:00 Setup (window A, TDC).** Sign in as `tdc.lead@tdc.capaciti.org.za` / `Password123!`. As you type the address, the form shows "You'll sign in as: TDC". The 5-step TDC tour starts. Step through it with the keyboard, or press Escape to skip. The pipeline shows its empty state.

**0:40 Candidate (window B).** Register `thandiwe.mokoena@candidate.capaciti.org.za` and pick **Web Development**. There's no role picker: the form shows "You'll sign in as: Candidate", fills in her name, and opens her dashboard. The candidate tour starts. Point out the large chevron status bar at "Enrolled". Upload a PDF CV and add a project.

**1:20 Birthday (window C).** Register `sipho.khumalo@candidate.capaciti.org.za` in the **same stream**, with **today** as his birthday. In window B, a birthday card appears live with confetti, and the bell count goes up. Turn on reduced motion in your OS and reload: you see the card only. In window A, the calendar shows Sipho's birthday with a chevron badge.

**1:50 Tech Team (window C).** Log out, then register `ayanda.dube@techteam.capaciti.org.za` (no stream to pick: Tech Team covers them all). Thandiwe appears under "Awaiting scorecards" once she is In Training. Do that now in window A: open Thandiwe and click **Move to In Training**. Window B's status bar moves live. Back in C, click **Score**, give 1 to 5 per criterion, add notes and submit. Window B shows a new notification and the scorecard in the feedback timeline.

**2:40 TDC (window A).** The scorecard is in the feedback queue. Write feedback and save; window B sees it straight away. Open Thandiwe and click **Try skip**. A red toast explains the database rejected the transaction, and the audit log is unchanged. Click **Move back to Enrolled** with no reason: it is blocked. Then move her forward to **Work Ready**. "Release to recruiter" turns on. Release her and tick the scorecard to share it.

**3:30 Recruiter (window C).** Log out, then register `sam.naidoo@acme.recruiter.co.za`. The recruiter dashboard opens, and Thandiwe is the only candidate listed. Open **Demo controls**, enter Sipho's ID and press **Try**: you get a 404, because he does not exist for recruiters. Open Thandiwe: you see her CV, projects and only the shared scorecard. Click **Schedule interview**. **Handoff 2:** window B's "Coming up" card and bell update, and window A's bell and activity feed update, all without a refresh. Move the interview to **Offer**; both of them are notified again.

**4:00 CV builder and practice (window B).** Open **CV builder**: fill in a headline, phone and a role, and watch the strength score and live preview update. Click the wand on a weak bullet like "responsible for fixing bugs". Switch templates, **Download PDF**, then **Use as my CV**: window A's candidate page shows "View CV" live. Open **Interview practice**, start a mixed round, answer (or press **Speak instead**), and read the feedback. When you finish, window A's **Interview practice** card updates live.

**4:30 Chatbot (window B).** Open the coral chevron bubble at the bottom right and tap "How do I prepare for an interview?". The answer streams in with formatting. The header says **Offline coach**, or **AI assistant** if you set `AI_API_KEY`.

**4:40 Theme and language (any window).** Use the sun/moon toggle: every screen, including the calendar and modals, switches to navy dark mode, and a screen reader hears "Dark mode on". Switch the language to **isiZulu**, then **Sepedi**: the whole UI, notifications and server errors change at once. Reload: both choices are kept because they're saved to the user.

**5:00 Done.** Log out to clear the chat history. Log back in and the tour does not return.
