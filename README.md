# ReachInbox - Email Job Scheduler

A full-stack email scheduling service built with TypeScript. Schedule and send emails at specific times using BullMQ delayed jobs, with rate limiting, concurrency control, and persistence across server restarts.

## Tech Stack

**Backend**: TypeScript, Express.js, BullMQ, PostgreSQL (Prisma ORM), Redis, Nodemailer (Ethereal Email)  
**Frontend**: React, TypeScript, Tailwind CSS, Vite  
**Infrastructure**: Docker Compose (PostgreSQL + Redis)

## Architecture

```
                    ┌─────────────┐
                    │   Frontend  │
                    │  (React)    │
                    └──────┬──────┘
                           │ HTTP
                    ┌──────▼──────┐
                    │   Express   │
                    │   Server    │
                    └──┬───────┬──┘
                       │       │
              ┌────────▼──┐ ┌──▼────────┐
              │ PostgreSQL │ │   Redis    │
              │  (State)   │ │  (Queue)   │
              └────────────┘ └──────┬────┘
                                    │
                             ┌──────▼──────┐
                             │  BullMQ     │
                             │  Worker     │
                             └──────┬──────┘
                                    │ SMTP
                             ┌──────▼──────┐
                             │  Ethereal   │
                             │  Email      │
                             └─────────────┘
```

## Setup

### Prerequisites

- Node.js 18+
- Docker and Docker Compose
- Google Cloud OAuth 2.0 credentials

### 1. Start infrastructure

```bash
docker-compose up -d
```

This starts PostgreSQL (port 5432) and Redis (port 6379).

### 2. Backend setup

```bash
cd backend
cp .env.example .env
# Edit .env with your Google OAuth credentials
npm install
npx prisma db push
npm run dev
```

### 3. Frontend setup

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on http://localhost:5173 and proxies API requests to the backend on port 3000.

### 4. Google OAuth setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Navigate to APIs & Services > Credentials
4. Create OAuth 2.0 Client ID (Web application)
5. Add `http://localhost:3000/api/auth/google/callback` as an authorized redirect URI
6. Copy the Client ID and Client Secret into your `.env` file

## Scheduling Design

### How scheduling works

When a user submits a batch of emails:

1. Each email is stored in PostgreSQL with a `PENDING` status
2. A BullMQ delayed job is created for each email, with the `delay` calculated from the requested `scheduledAt` time
3. The job status is updated to `QUEUED`
4. When the delay expires, the BullMQ worker picks up the job and sends the email via Ethereal SMTP
5. The status is updated to `SENT` or `FAILED`

No cron jobs are used anywhere. All scheduling is done through BullMQ's built-in delay mechanism, which is backed by Redis sorted sets.

### Rate Limiting

Rate limiting is implemented using Redis counters keyed by `ratelimit:{senderEmail}:{hourWindow}`. Each counter has a 1-hour TTL.

- **Global limit**: Configured via `MAX_EMAILS_PER_HOUR` env var (default: 200)
- **Enforcement**: Before sending, the worker checks the counter for the current hour window
- **When limit is hit**: The job is NOT dropped or failed. Instead, it is re-queued with a delay calculated to land in the next hour window. This preserves the job and maintains ordering as much as possible.
- **Multi-worker safety**: Since counters are stored in Redis (not in-memory), they are safe across multiple worker instances

### Delay Between Emails

A minimum delay of `MIN_DELAY_BETWEEN_EMAILS_MS` (default: 2000ms, i.e. 2 seconds) is enforced between consecutive email sends. This is applied during scheduling by spacing out the BullMQ job delays. This mimics real email provider throttling behavior.

### Worker Concurrency

The BullMQ worker concurrency is configurable via `WORKER_CONCURRENCY` env var (default: 5). This means up to 5 email jobs can be processed in parallel. The rate limit checks are atomic via Redis INCR, so parallel processing is safe.

### Behavior Under Load (1000+ emails)

When 1000+ emails are scheduled for roughly the same time:

1. Jobs are spread out based on `delayBetweenMs` (e.g., with 2s delay, 1000 emails span ~33 minutes)
2. The hourly rate limit kicks in if the calculated throughput exceeds `MAX_EMAILS_PER_HOUR`
3. Excess jobs are automatically pushed to the next hour window
4. Example: with a 200/hour limit and 1000 emails, they would be spread across 5 hours

### Server Restart Persistence

On startup, the server runs a recovery routine that:

1. Queries PostgreSQL for all jobs with `PENDING` or `QUEUED` status that have a future `scheduledAt` time
2. Checks if a corresponding BullMQ job still exists in Redis
3. If the BullMQ job is missing (lost during crash), re-creates it with the correct delay
4. Jobs that were already `SENT` are never re-processed (idempotency check in worker)

BullMQ jobs themselves are also persisted in Redis, so most jobs survive a clean restart without needing the recovery routine.

### Idempotency

Before sending any email, the worker checks the job's status in PostgreSQL. If it's already `SENT`, the job is skipped. The job ID in BullMQ matches the PostgreSQL record ID, preventing duplicates.

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | - | PostgreSQL connection string |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `SESSION_SECRET` | - | Express session secret |
| `GOOGLE_CLIENT_ID` | - | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | - | Google OAuth client secret |
| `GOOGLE_CALLBACK_URL` | `http://localhost:3000/api/auth/google/callback` | OAuth callback URL |
| `FRONTEND_URL` | `http://localhost:5173` | Frontend URL for CORS and redirects |
| `MAX_EMAILS_PER_HOUR` | `200` | Maximum emails per hour per sender |
| `MIN_DELAY_BETWEEN_EMAILS_MS` | `2000` | Minimum delay between individual sends |
| `WORKER_CONCURRENCY` | `5` | Number of parallel worker processes |
| `PORT` | `3000` | Backend server port |

## API Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/auth/google` | No | Initiates Google OAuth |
| `GET` | `/api/auth/google/callback` | No | OAuth callback |
| `GET` | `/api/auth/me` | Yes | Get current user |
| `POST` | `/api/auth/logout` | Yes | Logout |
| `POST` | `/api/emails/schedule` | Yes | Schedule a batch of emails |
| `GET` | `/api/emails/scheduled` | Yes | List scheduled/queued emails |
| `GET` | `/api/emails/sent` | Yes | List sent/failed emails |
| `GET` | `/api/health` | No | Health check |

## Project Structure

```
backend/
  prisma/schema.prisma      - Database schema
  src/
    config/                  - DB, Redis, Queue, Email setup
    middleware/auth.ts       - Session auth guard
    routes/auth.ts           - Google OAuth routes
    routes/emails.ts         - Email scheduling API
    services/scheduler.ts    - Core scheduling + rate limiting logic
    workers/emailWorker.ts   - BullMQ job processor
    index.ts                 - Express entry point

frontend/
  src/
    components/              - Button, Input, Modal, Tabs, EmailTable, etc.
    context/AuthContext.tsx   - Auth state management
    pages/Login.tsx           - Google login page
    pages/Dashboard.tsx       - Main dashboard with tabs
    services/api.ts          - Axios API client
    types/index.ts           - TypeScript interfaces
```
