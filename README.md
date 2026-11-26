# Medical Record Keeper

Local-first medical record system with two interfaces:

- Patient portal
- Provider portal for clinics, hospitals, and diagnostic centers

## Stack

- Frontend: Next.js + TypeScript + Tailwind
- Backend: FastAPI + SQLAlchemy 2.0 async
- Database: PostgreSQL (Docker locally)

## Quick start

```bash
docker compose up -d db

cd backend
uv sync
cp .env.example .env
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. API docs at http://localhost:8000/docs.

## Deployment

Free-tier cloud deploy (Supabase Postgres + Render API + Vercel frontend) and a
local production-shaped Docker stack are documented in **[DEPLOY.md](DEPLOY.md)**.
The cloud configs live in `render.yaml`, `backend/Dockerfile`, and
`frontend/Dockerfile`. To check the production build locally:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

## Demo walkthrough

Seed local demo data (safe to run more than once). It also creates one sample
visit and issued prescription (verification code `DEMO1234`) so records are ready
to view and print:

```bash
cd backend
uv run python -m app.seed
```

Demo phones:

- Patient: `919900000021`
- Clinic: owner `919900000001`, doctor `919900000011`
- Hospital: owner `919900000002`, doctor `919900000012`
- Diagnostic center: owner `919900000003`, lab tech `919900000013`

Flow:

1. Open the patient portal and log in with the patient phone. The OTP appears on screen.
2. Open the provider portal and log in with a doctor phone. The OTP appears on screen.
3. In the provider dashboard, request access using the patient phone and a duration allowed for that organization type. A demo consent code appears.
4. Approve the request with the demo code: either in the patient portal under **Consent and access**, or click **Enter code** on the provider request card. Approval opens the patient record in a new tab titled with the patient's name.
5. Back in the provider dashboard, refresh and open the patient from an active grant. Add a visit, then issue a prescription with JSON content.
6. In the patient portal, open **Visits and prescriptions** and print the prescription.
7. Revoking a grant in the patient portal immediately blocks further provider access.

Demo mode shows OTP and consent codes on screen. Never use real patient data in demo mode.

## Tests

```bash
cd backend
uv run pytest              # integration + unit tests

cd ../frontend
npm test                   # Vitest unit tests
npm run test:e2e           # Playwright E2E (needs DB, backend :8000, frontend :3000 running)
```

E2E uses `localhost:3000` and requires a running local stack. The local demo raises the per-IP OTP request limit to 500 for automated runs.

See `PLAN.md` for architecture, stages, and current progress.


// prompt

