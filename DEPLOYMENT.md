# Deployment Guide — LoanAward Verify

## 1. Hosted PostgreSQL (Neon / Supabase / Render)
1. Provision a PostgreSQL database and copy its `DATABASE_URL` (with `?sslmode=require` if required by the provider).
2. Run migrations and initial seed once from `api/`:
   ```bash
   cd api
   DATABASE_URL="YOUR_PRODUCTION_DATABASE_URL" npx prisma migrate deploy
   DATABASE_URL="YOUR_PRODUCTION_DATABASE_URL" npx prisma db seed
   ```

## 2. Backend API (`api/`) on Render
- **Root Directory:** `api`
- **Build Command:** `npm install && npx prisma generate && npm run build`
- **Start Command:** `npx prisma migrate deploy && node dist/main`
- **Environment Variables:**
  - `DATABASE_URL` — hosted PostgreSQL URL
  - `JWT_SECRET` — strong random 32+ character secret
  - `CORS_ORIGIN` — deployed frontend URL (e.g., `https://your-app.vercel.app`)
  - `PORT` — `3000` (or platform default)
  - `UPLOAD_DIR` — `./uploads` (or mounted persistent disk path)

## 3. Frontend Client (`client/`) on Vercel
- **Root Directory:** `client`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Rewrite:** Included via `client/vercel.json` so refreshing deep routes like `/letters/1/final-validate` never returns a `404`.
- **Environment Variable:**
  - `VITE_API_URL` — `https://<your-api-service>.onrender.com` (no trailing slash)

## 4. Post-Deployment Verification
1. Confirm `CORS_ORIGIN` in Render matches your exact Vercel origin.
2. Log in as `superadmin@loanaward.dev` and create a test clerk and validator.
3. Capture Pass 1 as Clerk 1, run blind Pass 2 as Clerk 2 with a mismatch, and resolve as the 3rd Validator (`validator@loanaward.dev`).
