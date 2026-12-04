# Deployment guide — Supabase + Render + Vercel (free tier)

This is the Stage 8 deploy configuration for the existing demo build. It deploys a
**test environment with sample data only**. Demo mode stays on so OTP and consent
codes appear on screen — there is no SMS/email sender wired up, so without demo
mode nobody can log in.

```
Browser
  |  https://<project>.vercel.app      (Vercel, Next.js production build)
  |  /api/* rewrite
  +----> https://<service>.onrender.com  (Render, FastAPI image)
             |
             +----> Supabase Postgres (SSL, asyncpg for app / psycopg for Alembic)
```

Nothing has been pushed to these accounts yet. The configs below are ready; you
supply the Supabase connection string and a GitHub repo, then follow the steps.

---

## 0. Before you start

- A GitHub (or GitLab) repository containing this project. This workspace is not
  currently a git repo, so initialize and push it first (step 2).
- Free accounts: Supabase, Render, Vercel.
- Decide the final frontend hostname up front (Vercel gives
  `https://<project>.vercel.app` by default). Render needs it for the origin guard.

**Safety rule:** `DEMO_MODE=true` and `SEED_ON_START=true` are for test data only.
Never load real patient records into this configuration. Turn both off before any
real-data use, and only after a real OTP sender exists.

---

## 1. Supabase (database)

1. Create a project. Note the database password and region.
2. In **Project Settings → Database → Connection string**, choose **Session pooler**
   (port `5432`, host `aws-0-<region>.pooler.supabase.com`). Direct connection
   (`db.<ref>.supabase.co:5432`) also works; avoid the transaction pooler on
   `6543` for now because migrations/session semantics need a session-level connection.
3. Convert the displayed URL to the app's driver and force SSL:

   ```
   postgresql+asyncpg://postgres.<ref>:<URL-ENCODED-PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres?ssl=require
   ```

   - Keep the `+asyncpg` driver.
   - URL-encode special characters in the password (Supabase's displayed string
     is already encoded).
   - Keep `?ssl=require`. The app passes `ssl=require` to asyncpg; Alembic's
     `sync_database_url` property translates it to `sslmode=require` for psycopg,
     so **one** connection string serves both.
4. Save this as `DATABASE_URL`. You'll paste it into Render in step 3.

To verify the connection locally before deploying:

```bash
cd backend
DATABASE_URL='postgresql+asyncpg://...?ssl=require' uv run alembic upgrade head
DATABASE_URL='postgresql+asyncpg://...?ssl=require' uv run python -m app.seed
```

Both commands hit Supabase directly. They are safe to re-run.

---

## 2. Push the code

```bash
cd "E:\Projects\medical Record Keeper"
git init
git add .
git commit -m "Add cloud deploy configs and demo sample data"
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

`.gitignore` already excludes `.env`, `.env.local`, `.venv`, `node_modules`,
`.next`, caches, and test output — none of those secrets or build artifacts get
committed. Key deploy files are `render.yaml` at the repo root, `backend/Dockerfile`,
`frontend/Dockerfile`, and `frontend/vercel.json`.

---

## 3. Render (FastAPI backend)

1. **New → Blueprint**, connect the repo. Render detects root `render.yaml`.
2. Fill the two secrets when prompted:
   - `DATABASE_URL` — the Supabase URL from step 1.
   - `FRONTEND_URLS` — comma-separated frontend origins, e.g.
     `https://<project>.vercel.app,http://localhost:3000`.
3. `SESSION_SECRET` and `OTP_HMAC_SECRET` are generated automatically. The other
   values (`DEMO_MODE=true`, `SEED_ON_START=true`, `COOKIE_SECURE=true`, etc.) come
   from `render.yaml`.
4. Create the service. On every start the container runs, in order:
   `alembic upgrade head` → `python -m app.seed` → `uvicorn ...` on `$PORT`.

   That means the schema and sample data are ready before the service goes healthy.

5. Note the service URL (`https://medrec-api.onrender.com` if you keep the name).
6. Check logs for `Applying database migrations...` and `Demo data ready`. Then:

   ```
   https://<service>.onrender.com/health
   https://<service>.onrender.com/api/v1/health/db
   ```

   Both should return JSON with `"status": "ok"`.

Render's free plan sleeps idle instances; the first request after inactivity can
take several seconds. That is expected.

---

## 4. Vercel (Next.js frontend)

1. **Add New → Project**, import the same repo.
2. Set **Root Directory** to `frontend` (important — the Next.js app is not at the
   repo root). Framework should auto-detect as Next.js.
3. Add one environment variable:

   ```
   API_BASE_URL = https://<service>.onrender.com
   ```

   No trailing `/api`. `next.config.ts` bakes this into the `/api/:path*`
   rewrite at **build time**, so it must exist before you click Deploy.
4. Deploy. The URL becomes `https://<project>.vercel.app` (or your custom domain).
5. Go back to Render → `medrec-api` → **Environment**, set `FRONTEND_URLS` to the
   real Vercel URL (or a comma-separated list of frontend URLs), and redeploy. This is required because the API's origin guard
   and CORS allow-list use `FRONTEND_URLS`.

Order matters: Render needs the frontend URL; Vercel needs the backend URL. Use the
predicted Vercel domain in step 3, then correct it in step 5.

---

## 5. Verify the deployed demo

1. Open the Vercel URL. The front page should load with API status healthy.
2. Patient portal → log in with `919900000021`. The OTP appears on screen (demo mode).
3. You should immediately see the seeded **Latest visit** and a **Prescription** you
   can open and print (verification code `DEMO1234`).
4. Provider portal → log in with a doctor phone, e.g. `919900000011`. Request access
   to `919900000021`, approve with the code shown to the provider, then add a visit
   and issue a prescription.
5. Revoke access from the patient portal and confirm the provider is blocked.

If a state-changing action returns `403 origin_not_allowed`, `FRONTEND_URLS` on
Render does not match the exact browser origin — fix it and redeploy.

---

## 6. Sample data

`python -m app.seed` is idempotent and runs on backend startup when
`SEED_ON_START=true`. It creates:

| Kind | Count | Demo logins / notes |
|---|---|---|
| Organizations | 3 | clinic, hospital, diagnostic center |
| Staff | 6 | owners `...000001/2/3`, doctor `...000011/12`, lab tech `...000013` |
| Patient | 1 | `919900000021`, completed profile |
| Visit + prescription | 1 each | code `DEMO1234`, ready to view/print |

It deliberately creates **no access grant**, so the consent flow can be tested from
a clean state. Re-running the seed never duplicates rows and never overwrites
records you created in the UI.

---

## 7. Change the database later (same schema)

Because Alembic owns the schema, the database is swappable:

1. Create the new Postgres database (another Supabase project, or a managed DB).
2. Build its URL with `postgresql+asyncpg://...?ssl=require` (omit `?ssl=require`
   for a local/non-SSL Postgres).
3. Set `DATABASE_URL` to the new URL on Render and redeploy (or restart).
4. Startup applies all migrations, then seeds the demo data. Same schema, fresh data.

This does **not** copy existing records. If you need to keep them, use
`pg_dump`/`pg_restore` between the two databases before switching.

---

## 8. Change the schema later

Migrations are append-only and run automatically at backend startup:

```bash
cd backend
uv run alembic revision -m "describe the change"
# edit the generated file in alembic/versions/
uv run alembic upgrade head
uv run pytest
```

Commit the new revision. Render's next deploy runs `alembic upgrade head` against
Supabase before the API starts. Keep migrations forward-only; for destructive
changes use a staged deploy (add first, migrate data, remove later) so the old API
keeps working during rollout.

---

## 9. Local production check (before pushing)

The repo includes a production-shaped Compose stack that builds the same images and
uses a dedicated disposable test DB volume. It does not touch the dev `medrec` DB.

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

- Frontend: `http://localhost:3000`
- API: `http://localhost:8000/health`, `/api/v1/health/db`
- DB: container `medrec-test-db`, database `medrec_test`

Reset it with `docker compose -f docker-compose.prod.yml down -v`.

---

## 10. Environment variables

| Variable | Dev default | Cloud test value | Purpose |
|---|---|---|---|
| `ENVIRONMENT` | `development` | `staging` | Label only |
| `DEMO_MODE` | `true` | `true` | Show OTP/consent codes on screen |
| `DATABASE_URL` | local Postgres | Supabase `+asyncpg` URL + `?ssl=require` | App + Alembic connection |
| `SESSION_SECRET` | dev placeholder | generated secret | Session token hashing |
| `OTP_HMAC_SECRET` | dev placeholder | generated secret | OTP code hashing |
| `FRONTEND_URLS` | `http://localhost:3000` | Comma-separated frontend URLs | CORS + origin guard |
| `COOKIE_SECURE` | `false` | `true` | HTTPS-only cookies |
| `SEED_ON_START` | `false` | `true` | Idempotent demo seed at startup |
| `OTP_IP_HOURLY_LIMIT` | `500` | `100` | OTP abuse limit |
| `API_BASE_URL` (Vercel) | `http://127.0.0.1:8000` | Render URL | Build-time `/api` rewrite target |

---

## 11. Troubleshooting

- **No OTP code on screen** — `DEMO_MODE` is not `true`, or you are in a real sender
  configuration. Demo mode is required for this build.
- **Login cookie not kept** — `COOKIE_SECURE=true` needs HTTPS. Vercel provides it;
  the local Compose stack uses `false` on purpose.
- **SSL / `sslmode` errors** — use `?ssl=require` in `DATABASE_URL` (not
  `sslmode=require`). The app needs `ssl`; Alembic translates it.
- **`403 origin_not_allowed`** — one of the comma-separated `FRONTEND_URLS` values
  must match the browser origin, including `https://` and no path.
- **`no_active_grant`** — expected after revocation or grant expiry; request and
  approve access again. The seeded visit/prescription are visible to the patient
  without a grant.
- **Migration conflict** — two deploys ran migrations at once. Keep one Render
  instance for this demo; re-run `alembic upgrade head` after the other finishes.
