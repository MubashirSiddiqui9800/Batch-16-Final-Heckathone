# Helplytics AI (Batch 16 — MERN)

Community support platform per the **Grand Coding Night — April 2026** brief: multi-page product, help requests, AI-assisted categorization/tags/urgency/rewrites, messaging, notifications, trust score, leaderboard, badges, AI center, optional admin panel.

## Prerequisites

- Node.js 18+
- MongoDB running locally (or set `MONGODB_URI`)

## Setup

```bash
cp server/.env.example server/.env
# edit server/.env if needed (JWT_SECRET, MONGODB_URI, ADMIN_EMAIL, CLIENT_ORIGIN)

cd server && npm install
cd ../client && npm install
```

## Seed demo data (optional)

```bash
cd server && npm run seed
```

Creates users (password `password123`):

- Admin: `ADMIN_EMAIL` from `.env` (default `admin@helplytics.local`)
- `demo@helplytics.local`
- `helper@helplytics.local`

## Run

Two terminals:

```bash
cd server && npm run dev
```

```bash
cd client && npm run dev
```

- UI: `http://localhost:5173`
- API: `http://localhost:5000/api/health`

## Stack

- **MongoDB + Mongoose**, **Express**, **JWT auth**, heuristic **AI** utilities (no paid API required)
- **React (Vite)** SPA with card-based UI and dashboard-style layouts
