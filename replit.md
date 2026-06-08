# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Velora — a full-stack AI-powered trading education platform with iOS 26 light-mode glassmorphism design, session-based auth, per-user isolated data, auto-generated AI curriculum with robust local fallbacks, structured 50-question system, real leverage trading simulator, AI mentor chat, and progress tracking.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild
- **Frontend**: React + Vite + TailwindCSS v4 + Framer Motion
- **AI**: OpenAI via Replit AI Integrations (gpt-5.4) — quota exhausted, all AI uses local fallbacks
- **Auth**: express-session + bcryptjs
- **Charts**: Recharts
- **Voice**: OpenAI audio (useVoiceRecorder from @workspace/integrations-openai-ai-react)

## Design System

- **Style**: iOS 26 light-mode glassmorphism — white/gray/black ONLY
- **No icons anywhere** — text-only navigation and buttons
- **No emojis** anywhere in the UI
- **Palette**: #f2f2f7 (background), #1c1c1e (text), #8e8e93 (secondary), white (cards)
- **Language**: Tunisian Derja (tn) default + English (en) toggle

## Artifacts

- **API Server** (`artifacts/api-server`) — Express 5 backend at `/api`
- **Velora** (`artifacts/velora`) — React + Vite frontend at `/`

## Admin RBAC System

- **adminRole column** — added to `usersTable` (pushed to PostgreSQL); values: owner/support/moderator/finance/analyst/null
- **5 subtypes**: owner (full), support (threads+users), moderator (ban+support+users), finance (subs+keys+users), analyst (users+activity)
- **Permission middleware** — `requireAdminWithPermission(req, res, permission)` guards every admin route
- **Owner-only protection** — only owner (or null/legacy admin) can promote/change admin roles
- **Frontend RBAC UI** — Users tab: colored role badge + "Role" button expands role picker per admin; Roles tab: permission matrix + live admin list
- **`/api/admin/users/:id/admin-role`** — PUT endpoint to set/change adminRole (owner-only)
- **`/api/admin/rbac/roles`** — GET endpoint returns role definitions

## Simulator Upgrades (Latest)

- **Strategy Presets** — 4 presets: Scalping (10x, 0.5%/0.3%), Swing (2x, 4%/2%), Breakout (5x, 3%/1.5%), 3:1 R/R (1x, 6%/2%); auto-applies leverage+TP+SL; bilingual (tn/en)
- **Trade Journal** — collapsible panel showing all closed trades in reverse order with side badge, asset, TP/SL close reason, and P&L color-coded

## Security Hardening (Latest)

- **HSTS** — `max-age=31536000; includeSubDomains` header on all responses
- **CORP/COOP** — `Cross-Origin-Resource-Policy: same-origin`, `Cross-Origin-Opener-Policy: same-origin`
- **Body limit** — 2mb max on all JSON/text bodies
- **Ban middleware** — every request checks `bannedAt` in session; banned users get 403 immediately
- **Admin audit log** — all admin route mutations logged to `userActivityLogsTable`
- **Input depth limit** — body sanitizer limits nested object depth

## Key Features

- **Auth system** — session-based login/register with bcryptjs; Gmail email verification (send-code → verify-code); change-password endpoint; username NOT unique (email IS unique via partial index)
- **User Isolation** — ALL data (questions, answers, lesson_progress, simulation_progress) is filtered by `userId` from session. Each user has their own independent 50-question bank.
- **Dynamic level system** — level auto-computed from `questionAnswersTable` per user: ≥75% correct + ≥15 answers → advanced; ≥55% + ≥8 → intermediate; else beginner. Saved to `users.level` on every answer.
- **50-question system** — AI generates exactly 50 unique questions per user (falls back to FALLBACK_QUESTIONS if AI quota exhausted); tracks answered/unanswered; generates new batch when all 50 are done
- **Lesson system** — 3-phase flow: Lesson (explanation + example) → Exercises (3 per lesson: calc + thinking + choice) → Result (score + summary); "اسأل AI" button with contextual fallback using lesson body/example keywords
- **Exam system** — auto-unlocks every 5 completed lessons; shows modal; 3 skip chances then hard-block banner prevents lesson access
- **Lesson history** — history tab with performance chart, weak topics highlighted in red with retry button
- **Real leverage simulator** — capital + leverage + stop loss + take profit + P&L math shown per scenario
- **AI Mentor chat** — SSE streaming, topic-named conversations, voice input, history list
- **Settings** — language toggle (Tunisian Derja / English), level picker, change password, logout
- **Language system** — full `tn` (genuine Tunisian Derja dialect) + `en` (100% English); 150+ translation keys; stored in localStorage; all DAILY_CONTENT, LEVEL_NEXT, tip_focus keys are bilingual

## Database Schema

- `users` — id, username (NOT unique), hashed password, email (UNIQUE partial index for non-null), email_verified, **level** (beginner/intermediate/advanced), created_at
- `email_verifications` — temporary 6-digit codes for Gmail verification (expires in 10 min)
- `lessons` — AI-generated trading lessons with content, examples, risk advice
- `questions` — 50-question bank per user; columns: **userId**, batchNumber, orderIndex, type, level, options A/B/C, correctOption, explanation
- `question_answers` — user answers; columns: **userId**, questionId, userAnswer, isCorrect
- `simulations` — Trading scenarios with chart data, correct actions, explanations
- `lesson_progress` — User lesson completion records; columns: **userId**, lessonId, score, completedAt
- `simulation_progress` — User simulation answer records; columns: **userId**, simulationId, action, isCorrect, score
- `conversations` — AI chat conversations (with title)
- `messages` — Chat messages (user + assistant)
- `otp` — OTP codes for password reset and email change (6-digit, 10 min expiry)
- `subscription_codes` — activation keys (XXXX-XXXX format, 30-day subscriptions)
- `support_threads` — support chat threads (userId, subject, status open/closed)
- `support_messages` — support messages (threadId, senderType user/admin, content, readByAdmin, readByUser)
- `users.role` — "user" (default) or "admin"; grants access to `/api/admin/*` routes

## Navigation

5-tab bottom nav: **Home · Lessons · Simulator · Guide · Settings**  
Support Chat accessible from Settings → 💬 Support row → `/support`.  
Admin panel at `/admin` (admin role required).

## Subscription & Trial System

- 3-day free trial on register (`trialExpiresAt = now + 3 days`, `subscriptionStatus = inactive`)
- Activation keys: XXXX-XXXX format; `POST /api/subscriptions/redeem` sets status=active + 30-day expiry
- Subscription gate: `SubscriptionGate` component wraps premium pages; `useFeatureLock` shows centered modal on locked actions
- **Feature lock modal**: global `FeatureLockProvider` wraps app; `useFeatureLock().triggerLock()` from any component shows centered modal with shake + vibrate; "Go to Settings" button navigates to subscription

## Support Chat System

- Users: `/support` page — create/view thread, send messages, poll every 5s for admin replies
- Admin: `/admin` page — list all threads with unread badge, reply as admin, open/close threads
- Admin access: user must have `role = "admin"` in DB; set via `POST /api/admin/make-admin` with `x-admin-secret` header
- `ADMIN_SECRET` env var controls admin promotion endpoint

## Email System

- 6 email types: welcome, OTP verification, OTP password reset, OTP email change, subscription expiry warning (7 days), subscription expired
- Scheduler runs hourly checking `subNotifiedExpiringSoon` / `subNotifiedExpired` columns
- Gmail SMTP via nodemailer using `GMAIL_USER` + `GMAIL_APP_PASSWORD` secrets

## Orders System

- `orders` table — persisted to PostgreSQL with `userId` isolation; columns: id, userId, customerName, phone, address, governorate, items (jsonb), shippingFee, status, aiConfirmed, createdAt
- `GET /api/orders` — fetch all orders for session user
- `POST /api/orders` — create order (items as JSON array)
- `PUT /api/orders/:id/status` — update order status (pending/processing/delivered)
- `DELETE /api/orders/:id` — delete order
- Frontend: orders fetched from API on mount; "+ Order" modal with product selector, governorate dropdown, qty, shipping; "Confirm & Send to Shipping" button always visible on pending cards
- `queryClient` — moved to `artifacts/velora/src/lib/query-client.ts` (shared); cleared on logout via `queryClient.clear()`

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## API Routes

### Auth
- `POST /api/auth/send-verification` — send 6-digit code to Gmail (or return devCode if no GMAIL creds)
- `POST /api/auth/verify-code` — verify the code
- `POST /api/auth/register` — register (username + password + optional email)
- `POST /api/auth/login` — login (username + password)
- `POST /api/auth/logout` — logout
- `GET /api/auth/me` — current session user
- `PUT /api/auth/change-password` — change password (requires session)

### Questions (50-question system, per-user isolated)
- `POST /api/questions/init-batch` — generate 50 questions for this user if not present; responds immediately, generates async
- `GET /api/questions` — all questions for THIS user with answered status
- `POST /api/questions/:id/answer` — submit answer; auto-computes level; auto-generates new batch when all 50 done
- `GET /api/questions/answered` — answer history for THIS user

### Lessons
- `GET /api/lessons` — list lessons
- `GET /api/lessons/summary` — count by level
- `GET /api/lessons/:id` — lesson detail
- `POST /api/lessons` — generate single AI lesson
- `POST /api/lessons/init-curriculum` — auto-seed all 15 lessons

### Progress & Simulation
- `GET /api/progress` — user progress stats (filtered by userId from session; reads level from users table)
- `POST /api/progress/lesson/:lessonId` — mark lesson complete (userId attached)
- `GET/POST /api/simulations` — list / generate AI trading scenario (with leverage math)
- `POST /api/simulations/:id/answer` — submit answer

### AI Chat
- `GET/POST /api/openai/conversations` — list / create conversations (with title)
- `GET /api/openai/conversations/:id` — conversation with messages
- `POST /api/openai/conversations/:id/messages` — send message (SSE stream)
- `POST /api/openai/conversations/:id/voice-messages` — voice message

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string (auto-provisioned)
- `AI_INTEGRATIONS_OPENAI_BASE_URL` — Replit AI Integrations proxy URL
- `AI_INTEGRATIONS_OPENAI_API_KEY` — Replit AI Integrations key
- `SESSION_SECRET` — required for express-session cookie signing
- `GMAIL_USER` + `GMAIL_APP_PASSWORD` — optional; if absent, devCode returned in register response for testing

## Question Types (50 per batch, per user)

- **scenario** (trading scenarios) — 10 beginner + 10 intermediate
- **market_decision** (real-time decisions) — 10 beginner
- **risk** (risk management) — 10 intermediate
- **chart** (chart/indicator reading) — 10 intermediate + advanced
- **profit_loss** (P&L calculations with leverage) — 10 advanced

All in Tunisian Arabic (Darija), structured easy → hard. Falls back to FALLBACK_QUESTIONS if AI quota exhausted.

## Admin Panel

- Route: `/admin` (requires `role = "admin"` in DB)
- 5-tab UI: **Support** (thread list + reply chat), **Users** (searchable table + ban/activate/email edit), **Keys** (generate + copy activation keys), **Offers** (discount offers CRUD), **Admins** (internal admin-to-admin chat)
- Admin routes: `GET /api/admin/users`, `GET/POST /api/admin/subscription-codes`, `PUT /api/admin/users/:id/role`, `PUT /api/admin/users/:id/ban`, `PUT /api/admin/users/:id/email`, `POST /api/admin/users/:id/activate-subscription`, `GET /api/admin/users/:id/activity`
- Offers CRUD: `GET/POST /api/admin/offers`, `PUT/DELETE /api/admin/offers/:id`, `GET /api/admin/offers/active`
- Admin chat: `GET/POST /api/admin/chat` (uses `admin_messages` table)
- Promote to admin: `POST /api/admin/make-admin` with `x-admin-secret: <ADMIN_SECRET>` header

## Exam System Persistence

- `examPending` and `examSkipsLeft` are now persisted to localStorage (`velora_exam_pending`, `velora_exam_skips`)
- Exam state survives page refresh — skips count is preserved across sessions

## Arabic RTL Fix

- Chat conversation rows fixed: delete button always stays on the right regardless of language direction
- Achieved via `dir="ltr"` on row container and `dir={isRTL ? "rtl" : "ltr"}` on text div

## AI Status

OpenAI free-tier quota is EXHAUSTED (`FREE_TIER_BUDGET_EXCEEDED`). All AI features use local fallback content:
- `FALLBACK_QUESTIONS` in `artifacts/api-server/src/fallback-questions.ts` — 50 pre-written questions
- `AI_CONTEXTUAL` in `artifacts/velora/src/pages/questions.tsx` — contextual responses per topic type
- `LESSON_CONTENT` in `artifacts/velora/src/pages/questions.tsx` — 5 full lessons with exercises embedded in frontend

## Workflows

- **API Server**: `PORT=8080 pnpm --filter @workspace/api-server run dev` (port 8080, console)
- **Velora**: `PORT=19013 BASE_PATH=/ pnpm --filter @workspace/velora run dev` (port 19013, webview)
