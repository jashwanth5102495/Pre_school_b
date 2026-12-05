# Deployment & Operations Guide

## 1. Prerequisites

- Node.js >= 20.x or 22.x
- PostgreSQL >= 15.x (or Docker container)
- npm or pnpm

---

## 2. Local Development Setup

### Option A: Using Docker Compose (Recommended for Full Stack)

1. Clone the repository and copy environment files:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
2. Start the database and services:
   ```bash
   docker-compose up -d postgres
   ```
3. Run migrations and seeds:
   ```bash
   npm run prisma:generate --workspace=backend
   npm run prisma:push --workspace=backend
   npm run prisma:seed --workspace=backend
   ```
4. Start development servers:
   ```bash
   npm run dev
   ```

### Option B: Local Without Docker (Embedded Postgres Support)

1. The backend automatically boots an embedded PostgreSQL instance if `USE_EMBEDDED_POSTGRES=true` in `backend/.env`.
2. Generate Prisma Client and run push/seed:
   ```bash
   npm run prisma:generate
   npm run dev
   ```

---

## 3. Production Deployment

### Backend (Node.js / Express)
- Build command: `npm run build:backend`
- Start command: `node dist/server.js`
- Set `NODE_ENV=production`
- Configure CORS origins to point strictly to the frontend production domain.

### Frontend (SPA Vite)
- Build command: `npm run build:frontend`
- Output directory: `frontend/dist`
- Deploy to Vercel, Cloudflare Pages, or AWS S3 + CloudFront with SPA fallback (`/* -> index.html`).
