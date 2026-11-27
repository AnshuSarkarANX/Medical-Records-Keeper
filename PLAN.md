# Medical Record Keeper — Build Plan and Progress Log

Last updated: 2026-11-24
Current stage: Stage 8 configs complete — cloud deploy pending credentials (Supabase URL, GitHub repo)

This file is the source of truth for project state. If a session ends or context is lost:
1. Read **Current status** and the newest **Progress log** entry.
2. Check the stage checklist.
3. Run the commands in **Local setup**.
4. Continue with the first unchecked task.

Never delete old progress entries. Append new ones.

---

## Product summary

Two interfaces:

- **Patient portal** — phone OTP login, profile, medical history, consent management, visits, prescriptions, attachments.
- **Provider portal** — clinics, hospitals, diagnostic centers. Request patient consent, view records within an active grant, create visits and prescriptions, print prescriptions.

Core flow:

1. Patient registers with phone OTP (demo shows code on screen).
2. Patient completes onboarding: name, DOB, sex, blood group, optional email, optional self-reported history.
3. Provider requests consent by patient phone, chooses channels and access duration.
4. Patient approves via code (demo: provider screen; production: SMS/email).
5. Provider gets a time-limited access grant, scoped read/write.
6. Provider records a visit and issues a prescription.
7. Prescription is stored digitally and printable.
8. Patient can view everything and revoke access at any time.

Demo-only behavior must stay behind `DEMO_MODE=true` and a visible banner.

---

## Locked decisions

- **Frontend:** Next.js App Router + TypeScript + Tailwind. Basic functional UI now, design polish later.
- **Backend:** FastAPI, Python 3.12+, managed with `uv`.
- **Database:** PostgreSQL locally via Docker Compose. Supabase later for cloud demo.
- **ORM/migrations:** SQLAlchemy 2.0 async + asyncpg; Alembic migrations with psycopg.
- **Auth:** phone OTP + opaque session tokens stored in DB, httpOnly cookies. No JWT.
- **API contract:** FastAPI OpenAPI, generated TypeScript client in a later stage.
- **Storage:** local disk adapter first, Supabase Storage later.
- **Run mode:** local first. Frontend `:3000`, API `:8000`, Postgres `:5432`.
- **Deploy target:** Vercel (frontend) + Render (backend) + Supabase (Postgres), all free tier. Configs built; cloud deploy pending user credentials.

### Naming and scope rules

- Clinical visits are `visits`, not encounters.
- No `prescription_items` yet. Prescription content is flexible JSON.
- No `test_orders` / `test_results` yet. Tests are free text inside prescription content.
- Audit logs are append-only.
- All authorization checks happen server-side.

---

## Architecture

```
Browser
  |
Next.js frontend        localhost:3000
  |  /api/* rewrite, same origin
FastAPI backend         localhost:8000
  |
PostgreSQL              localhost:5432 (Docker)
```

Next.js rewrites `/api/:path*` to FastAPI. Cookies stay first-party. No CORS dependency for normal flows.

Backend module pattern:

```
backend/app/modules/<module>/
  router.py      HTTP layer only
  service.py     business rules
  schemas.py     Pydantic request/response models
```

Models live in `backend/app/models/`. Rules never live in routers.

---

## Data model (12 tables)

| Table | Purpose | Key fields |
|---|---|---|
| `patients` | Patient identity and self-reported profile | phone unique, email optional, name, DOB, sex, blood group, medical_history JSONB, profile_completed_at |
| `organizations` | Clinic / hospital / diagnostic center | name, type, owner_phone, is_verified |
| `staff` | Provider users | organization_id, phone unique, full_name, role, is_active |
| `otp_codes` | Login OTPs | purpose, destination, code_hash, expires_at, attempts, consumed_at |
| `sessions` | Login sessions | token_hash, actor_type, patient_id/staff_id, expires_at, revoked_at |
| `consent_requests` | Provider asks for access | patient_id, organization_id, requested_by_staff_id, channels, duration_minutes, code_hash, status |
| `access_grants` | Approved access window | patient_id, organization_id, consent_request_id unique, scopes, starts_at, expires_at, revoked_at |
| `visits` | Clinical visit | patient_id, organization_id, doctor_staff_id, visited_at, chief_complaint, vitals JSONB, diagnosis, notes |
| `prescriptions` | Prescription | patient_id, visit_id, organization_id, doctor_staff_id, content JSONB, status, verification_code, issued_at |
| `audit_logs` | Append-only activity log | actor_type, actor_id, organization_id, action, entity_type, entity_id, metadata JSONB, created_at |
| `notifications` | In-app alerts | recipient_type, patient_id/staff_id, type, title, body, read_at |
| `attachments` | Uploaded files | patient_id, organization_id, visit_id, prescription_id, storage_key, filename, size, checksum |

### Prescription content shape (flexible for now)

```json
{
  "medications": [
    {
      "name": "Paracetamol",
      "dose": "500 mg",
      "frequency": "3 times daily",
      "duration": "5 days",
      "instructions": "After food"
    }
  ],
  "tests": ["CBC", "Blood sugar fasting"],
  "advice": "Rest, drink water",
  "follow_up": "Review after 5 days"
}
```

Normalize into separate tables later without breaking print/view.

### Consent duration rules

| Organization type | Allowed durations |
|---|---|
| clinic | 30 min, 1 hour, 2 hours |
| hospital | 1 week, 2 weeks, 1 month |
| diagnostic_center | 3 days, 5 days, 7 days |

Server validates the chosen duration. Never trust the client.

---

## Security rules

- OTP: 6 digits, HMAC-SHA256 hashed with server secret, 5-minute expiry, max 5 attempts, single use, resend cooldown.
- Session token: 32 random bytes, only SHA-256 hash stored. httpOnly, Secure in production, SameSite=Lax.
- CSRF: SameSite=Lax plus Origin/Referer check on state-changing requests.
- Rate limit OTP requests by phone and IP.
- Never log OTP codes, session tokens, or full medical record payloads.
- Audit every record view, consent event, grant change, prescription issue/print.
- Demo mode: `DEMO_MODE=true` returns OTP codes in API responses and shows consent codes to providers. Never enable with real patient data.
- Provider access requires an active, non-revoked grant, except records authored by that same organization.

### Deferred — later, not needed for the demo

The current priority is a working end-to-end demo. These are recorded here but are **not** being built now:

- OTP resend cooldown / IP hourly limit tuning (basic version already exists from Stage 2; leave as-is).
- Consent code attempt-cap hardening beyond the current simple counter.
- Additional rate limiting, CAPTCHA, or abuse monitoring.
- Real SMS/email provider integrations (the sender interface fails closed outside demo mode).
- UI polish, design system, and non-essential screens.

---

## Stages

### Stage 1 — Foundation (done)

- [x] Root repo files: `PLAN.md`, `.gitignore`, `docker-compose.yml`, `README.md`
- [x] Backend uv project with FastAPI, settings, async DB session
- [x] SQLAlchemy models for all 12 tables
- [x] Alembic initial migration applied to local Postgres
- [x] Health endpoints: `/health`, `/api/v1/health`
- [x] Backend smoke tests
- [x] Next.js frontend scaffold with Tailwind
- [x] `/api/*` rewrite to FastAPI
- [x] Minimal landing page showing API health
- [x] Verification: DB up, migration applied, API and frontend run

**Acceptance met:** DB container healthy, migration `573564fdb20e` applied, 12 app tables present, API tests pass, frontend build passes, and `/api/v1/health` works through the Next.js proxy.

**Actual local state:**
- Postgres container: `medrec-db` on `localhost:5432`
- Migration revision: `573564fdb20e` (`initial schema`)
- Backend: FastAPI at `http://127.0.0.1:8000`
- Frontend: Next.js at `http://127.0.0.1:3000`
- Proxy: `http://127.0.0.1:3000/api/v1/health` returns API health
- DB health: `/api/v1/health/db` returns `{"status":"ok","database":"ok"}`
- Tests: `3 passed`
- Lint/format: Ruff clean
- Frontend build: successful (Next.js 16.4.6)

### Stage 2 — Auth (done)

- [x] OTP request/verify endpoints for patients and staff
- [x] HMAC hashing, expiry, attempts, resend cooldown
- [x] Demo code returned in response only when `DEMO_MODE`
- [x] Session creation, cookie set/clear, `/auth/me`, logout
- [x] Guards: current patient, current staff, role check
- [x] Tests: happy path, wrong code, expired code, attempt cap, rate limit

**Actual state:**
- Endpoints: `POST /api/v1/auth/otp/request`, `POST /api/v1/auth/otp/verify`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
- Cookie: `medrec_session`, httpOnly, SameSite=Lax, 30-day patient session, 12-hour staff session
- Demo OTP returned as `demo_code`; sender abstraction in `app/services/otp_sender.py`
- Origin guard on unsafe methods; `AppError` JSON handler
- Test database `medrec_test` created automatically; 13 tests pass

### Stage 3 — Patient onboarding and profile (done)

- [x] Onboarding API: name, DOB, sex, blood group, optional email, history
- [x] Profile get/update
- [x] Basic patient pages: login, onboarding, profile
- [x] Session persistence
- [x] Tests

**Actual state:**
- Endpoints: `GET /api/v1/patients/me`, `PUT /api/v1/patients/me`
- `PUT` completes onboarding once and preserves the original `profile_completed_at` on later edits
- Email normalized to lowercase; duplicates rejected with `email_in_use`
- DOB validated against future dates and age over 120
- Medical history stored as JSONB with allergy/condition/lifelong-disease lists and free-text notes
- Pages: `/patient/login`, `/patient/onboarding`, `/patient`
- Tests: 19 pass; frontend build and ESLint pass
- End-to-end verified through the Next proxy: OTP → verify → onboarding → profile → logout

### Stage 4 — Organizations and staff (done)

- [x] Minimal org signup: name, type, owner phone
- [x] Owner staff account with `org_admin` role
- [x] Staff login, role guard
- [x] Minimal provider dashboard
- [x] Tests

**Actual state:**
- Endpoints: `POST /api/v1/organizations/signup`, `GET /api/v1/organizations/me`, `GET/POST /api/v1/organizations/me/staff`
- Org signup verifies an `org_signup` OTP, creates the organization and owner `org_admin` staff account, and sets the session cookie
- Roles: `org_admin`, `doctor`, `reception`, `lab_tech`; only `org_admin` can add staff
- Staff added by an admin log in with their own phone OTP (`staff_login`)
- Pages: `/provider/register`, `/provider/login`, `/provider`
- Migration `5251692ff987` allows the `org_signup` OTP purpose
- Tests: 26 pass; frontend build and ESLint pass
- End-to-end verified through the Next proxy: org signup → add doctor → doctor login → role guard → provider pages

### Stage 5 — Consent and audit (done)

Split into smaller parts so each can be completed and ticked independently.

- [x] 5a — Config, model, migration: consent code TTL/attempts (`837dd6c05de2`)
- [x] 5b — Shared services: `record_audit`, patient/staff notifications, `ConsentSender` abstraction
- [x] 5c — Consent module: duration rules, request/approve/revoke service, API router
- [x] 5d — Backend tests: duration matrix, code expiry/attempts, approval, revocation, grant isolation, audit rows
- [x] 5e — Frontend types + patient consent UI: pending requests, approve with code, grant list, revoke
- [x] 5f — Frontend provider consent UI: options, request form with demo code, grants, guarded patient view page
- [x] 5g — Verification: Ruff, pytest, frontend lint/build, live end-to-end through Next proxy
- [x] 5h — Stage 5 completion entry in progress log

**Actual state:**
- Provider endpoints: `GET /consent/options`, `POST /consent/requests`, `GET /consent/requests`, `GET /consent/grants`, `GET /consent/patients/{id}`
- Patient endpoints: `GET /consent/my/requests`, `POST /consent/my/requests/{id}/approve`, `GET /consent/my/grants`, `POST /consent/my/grants/{id}/revoke`
- Duration matrix enforced server-side by org type; demo consent code returned only from the create response
- Approval creates a read/write `access_grant` in one transaction with audit log and notifications
- Provider patient view requires an active, non-revoked, unexpired grant; every view is audited
- Pages: patient consent section, provider consent section, `/provider/patients/[id]`
- Migrations applied: `5251692ff987` (org_signup OTP purpose), `837dd6c05de2` (consent code attempts)
- Tests: 46 pass; frontend lint and build pass
- Live flow verified: patient profile → org signup → consent request → patient approval → provider grant view → patient revoke → provider access denied

**Duplication audit (2026-11-23):** checked definitions and route decorators before continuing.
- No duplicate helpers: `to_profile_out` lives only in `patients/service.py`; audit, notification, and consent senders live only in `services/`.
- No duplicate route paths: `/me` is reused only under different module prefixes; consent routes are unique.
- `OtpSender` and `ConsentSender` are intentionally separate: different payloads and delivery contexts.
- Shared `client_ip` (`core/http.py`) and session cookies (`auth/cookies.py`) are reused by all routers.

### Stage 6 — Visits and prescriptions (done)

Split into smaller parts; demo-essential only.

- [x] 6a — Duplication audit and shared grant-access helper (extract `find_active_grant`)
- [x] 6b — Visits API: create/list for a consented patient, doctor-only writes, audit
- [x] 6c — Prescriptions API: issue with flexible JSON content, verification code, audit
- [x] 6d — Patient records API: own visits and prescriptions
- [x] 6e — Backend tests: grant guard, role guard, JSON content, verification code
- [x] 6f — Frontend: provider visit/prescription forms and lists; patient records and printable page
- [x] 6g — Verification and plan update

**Actual state:**
- Provider endpoints: `POST /clinical/visits`, `POST /clinical/prescriptions`, `GET /clinical/patients/{id}/visits`, `GET /clinical/patients/{id}/prescriptions`
- Patient endpoints: `GET /clinical/my/visits`, `GET /clinical/my/prescriptions`
- Shared endpoint: `GET /clinical/prescriptions/{id}` for either patient or provider; audited as `prescription.viewed`
- Only `doctor` staff can create visits/prescriptions; `reception` and other roles get `role_required`
- New records require an active grant; providers can still list records their own organization authored after a grant expires
- Prescription content is free-form JSON; issuing generates an 8-character verification code
- Pages: provider clinical section on the guarded patient view, patient records section, `/prescriptions/[id]/print`
- Tests: 52 pass; frontend lint and build pass
- Live flow verified: org signup → add doctor → consent approval → doctor visit → prescription issue → patient records → print page

**Duplication audit (2026-11-23):**
- No existing visit/prescription endpoints or components; only placeholder text on dashboards.
- Reuse `consent.service.find_active_grant` for grant checks instead of writing new queries.
- Reuse `require_roles("doctor")` for write checks and `to_profile_out` for patient data.
- Reuse shared `record_audit`; no new audit helper.

### Stage 7 — Demo flow and seed data (done)

Demo-essential only. Split into small parts.

- [x] 7a — Duplication audit and seed design (no existing seed script)
- [x] 7b — Seed script: clinic, hospital, diagnostic center, staff, patient
- [x] 7c — Demo walkthrough in `README.md`
- [x] 7d — Final smoke verification: Ruff, pytest, lint, build, live demo flow
- [x] 7e — Stage 7 completion and plan update

**Actual state:**
- Seed command: `cd backend && uv run python -m app.seed` (idempotent)
- Seeds 3 organizations, 6 staff accounts, and 1 completed patient profile
- `README.md` contains the demo phones and full click-through flow
- Final checks: Ruff clean, 52 backend tests pass, frontend lint/build pass
- Seeded logins verified through the Next proxy: patient, clinic doctor, diagnostic lab tech
- Typed API client generation deferred; not needed for the local demo

**Deferred from Stage 7:** typed API client generation from OpenAPI. Not needed for the working demo; add later if needed.

**Duplication audit (2026-11-23):**
- No seed module or script exists.
- Test data helpers live only in `tests/helpers.py`; the seed script will create rows directly with models.
- Reuse model constants (`ORGANIZATION_TYPE_VALUES`, `STAFF_ROLE_VALUES`, `SEX_VALUES`, `BLOOD_GROUP_VALUES`) instead of redefining choices.

### Stage 8 — Deploy configs (done)

- [x] Backend Dockerfile (pinned uv, migrate → seed → uvicorn entrypoint)
- [x] Frontend production build config (`Dockerfile`, `vercel.json`)
- [x] Render Blueprint (`render.yaml`) + Supabase/Vercel env docs (`DEPLOY.md`)
- [x] Local production-shaped stack with a disposable test DB (`docker-compose.prod.yml`)
- [x] One Supabase URL for app and migrations (`ssl=require` → `sslmode=require`)
- [x] Richer idempotent sample data: 1 visit + 1 issued prescription (`DEMO1234`)
- [ ] Cloud deployment performed (needs Supabase URL and a GitHub repo)

**Actual state:** Configs and docs are ready. `DEPLOY.md` is the runbook.
`DEMO_MODE=true` and `SEED_ON_START=true` are for the test environment only.

---

## Progress log

### 2026-11-23 — Planning complete

- **Change:** Stack and product plan locked.
- **How:** Discussion; decisions recorded above.
- **Done:** FastAPI + Next.js, local-first, 12-table schema, consent duration rules, demo mode rules.
- **Next:** Stage 1 foundation.

### 2026-11-23 — Stage 1 started

- **Change:** Build plan file created.
- **How:** Wrote `PLAN.md` as persistent state for cross-session continuation.
- **Done:** This document.
- **Next:** Scaffold backend, database, and frontend.

### 2026-11-23 — Stage 1 complete

- **Change:** Foundation built and verified.
- **How:**
  - Root: `.gitignore`, `docker-compose.yml` (Postgres 17), `README.md`.
  - Backend: uv project, FastAPI app, settings, async SQLAlchemy engine, 12 models, Alembic setup, initial migration, health routes, pytest smoke tests.
  - Frontend: Next.js 16.4.6 + TypeScript + Tailwind scaffold, `/api/:path*` rewrite to FastAPI, landing page with live API status, placeholder patient/provider pages.
  - Fixed Ruff config to exclude `.venv` and generated Alembic versions; used `Annotated` for FastAPI dependencies.
- **Done:** All Stage 1 checklist items. `uv run pytest` 3 passed. `npm run build` passed. Direct API, Next proxy, and DB health all return OK.
- **Next:** Stage 2 — OTP auth and sessions.
  - Build `app/modules/auth`: schemas, service, router.
  - Add `core/security.py` for HMAC code hashing and session token hashing.
  - Endpoints: request OTP, verify OTP, logout, current session.
  - Cookie helpers and auth guards for patient/staff.
  - Tests for OTP happy path, wrong code, expiry, attempt cap, and sessions.

### 2026-11-23 — Stage 2 complete

- **Change:** OTP authentication, DB sessions, and auth guards built.
- **How:**
  - Added `core/security.py` (HMAC OTP hashing, SHA-256 session hashing), `core/errors.py`, and a demo-ready `OtpSender` abstraction.
  - Added `modules/auth` with service, schemas, router, and dependencies.
  - Added `POST /auth/otp/request`, `POST /auth/otp/verify`, `GET /auth/me`, `POST /auth/logout`.
  - Patient login creates the patient row on first successful verify. Staff login requires an existing active staff row.
  - Cookie `medrec_session`; demo code returned only with `DEMO_MODE=true`.
  - Added Origin guard and JSON error handler.
  - Added test database bootstrap and auth tests.
- **Done:** 13 tests pass, including wrong code, expiry, attempt cap, resend cooldown, staff login, logout, invalid phone, and disallowed origin.
- **Next:** Stage 3 — patient onboarding, profile API, login/onboarding UI.

### 2026-11-23 — Stage 3 complete

- **Change:** Patient onboarding, profile API, and patient UI built.
- **How:**
  - Added `modules/patients` with profile schemas, service, and router.
  - Added `GET /api/v1/patients/me` and `PUT /api/v1/patients/me`.
  - Added email normalization and uniqueness checks, DOB validation, JSONB medical history.
  - Added `/patient/login`, `/patient/onboarding`, and `/patient` pages with session-aware redirects.
  - Added shared API client and frontend types.
- **Done:** 19 tests passed; frontend build and ESLint passed. Full patient flow verified through the Next proxy.
- **Next:** Stage 4 — organizations, staff, and provider dashboard.

### 2026-11-23 — Stage 4 complete

- **Change:** Provider organization signup, staff management, and provider dashboard built.
- **How:**
  - Added `modules/organizations` with signup, organization, and staff endpoints.
  - Added `org_signup` OTP purpose; signup verifies the code before creating the org and owner.
  - Owner becomes `org_admin`; admins can add doctors, reception, lab techs, and other admins.
  - Extracted shared cookie helpers (`modules/auth/cookies.py`), client IP helper (`core/http.py`), and reusable OTP consume/session issue helpers.
  - Added provider register/login/dashboard pages with staff list and add-staff form.
  - Added migration `5251692ff987` for the new OTP purpose.
- **Done:** 26 tests pass, including OTP-gated org signup, duplicate phone, role guard, and cross-org staff isolation. Frontend build and ESLint pass. Provider flow verified end-to-end through the Next proxy.
- **Next:** Stage 5 — consent requests, grants, provider patient view, and audit logs.

### 2026-11-23 — Stage 5 complete

- **Change:** Demo-essential consent flow built and verified.
- **How:**
  - Added duration rules per org type and server-side validation.
  - Added `ConsentSender` abstraction that fails closed outside demo mode; demo code returned to the provider screen.
  - Added one-transaction approval: consent status, access grant, audit log, and notifications.
  - Added patient pending-request approval, grant list, and revoke.
  - Added provider request/grant lists and a patient view guarded by an active grant.
  - Added shared audit and notification helpers; reused existing cookie/IP/profile helpers (no duplicate code).
  - Split the stage into 5a–5h sub-tasks and ticked each as completed.
  - Deferred cooldown/attempt hardening and real delivery providers per the demo-first decision.
- **Done:** 46 tests pass. Frontend lint and build pass. Live end-to-end flow verified through the Next proxy.
- **Next:** Stage 6 — visits and prescriptions with flexible JSON content and printable prescription page.

### 2026-11-23 — Stage 6 complete

- **Change:** Visits, prescriptions, patient records, and printable prescription built.
- **How:**
  - Added `modules/clinical` with visit/prescription schemas, service, and router.
  - Extracted `find_active_grant` from consent service so clinical code reuses the grant check.
  - Reused `require_roles("doctor")`, `record_audit`, and the existing cookie/IP helpers.
  - Added flexible JSON prescription content and 8-character verification code generation.
  - Added provider clinical section on the guarded patient view and patient records section.
  - Added printable prescription page behind a Suspense boundary (Next 16 cacheComponents).
  - Split the stage into 6a–6g sub-tasks and ticked each as completed.
- **Done:** 52 tests pass. Frontend lint and build pass. Live end-to-end flow verified through the Next proxy.
- **Next:** Stage 7 — seed data, end-to-end demo check, final smoke tests. No deployment yet.

### 2026-11-23 — Stage 7 complete / local demo ready

- **Change:** Demo seed data and walkthrough added; final smoke checks passed.
- **How:**
  - Added `app/seed.py` with idempotent seed for 3 organizations, 6 staff accounts, and 1 patient.
  - Added demo phone list and click-through instructions to `README.md`.
  - Reused model constants and existing helpers; no duplicate seed logic.
  - Split stage into 7a–7e and ticked each.
  - Deferred typed API client generation and deploy configs per demo-first decision.
- **Done:** Seed runs twice without duplicates. Ruff clean, 52 tests pass, frontend lint/build pass. Seeded patient, doctor, and lab-tech logins verified through the Next proxy.
- **Next:** Stage 8 (deploy configs) only when deployment is actually needed. Local demo is complete.

### 2026-11-24 — Provider code entry and new-tab navigation

- **Change:** Portal links open new tabs; provider request cards can verify the consent code directly and open the patient record in a new tab.
- **How:**
  - Home page portal cards now use `target="_blank"` with `rel="noopener noreferrer"`.
  - Added `code_sent_at` to consent request API responses; cards show "Code sent" only after the API confirms it.
  - Added `POST /api/v1/consent/requests/{id}/verify` for staff, reusing the existing approval logic via `approve_request` (no duplicate service).
  - Provider request cards now have an "Enter code" action that opens a single modal at a time.
  - On successful verification, the modal opens `/provider/patients/{id}` in a new tab; the patient page sets `document.title` to the patient's name.
- **Done:** Ruff clean, 54 backend tests pass, frontend lint/build pass. Live flow verified: staff login → request → provider code verify → patient view.
- **Next:** No further demo work planned. Deploy configs remain deferred.

### 2026-11-24 — Navigation cleanup

- **Change:** Removed redundant navigation links and made the grant's "View patient" link open in a new tab.
- **How:** `View patient` now uses `target="_blank"`; removed the `Home` link from the provider dashboard, the `Back to provider dashboard` link from the patient record page, and the top `Back` links from patient login, provider login, and provider registration. Added shared `formatTime` so all timestamps show only hour and minute.
- **Done:** Frontend lint and build pass.
- **Next:** None. Visit/prescription writes remain restricted to the `doctor` role by design.

### 2026-11-24 — Prescription print page detail

- **Change:** Individual prescription page now looks like a real prescription and uses a browser back button.
- **How:**
  - Added doctor, clinic, and patient details to `GET /clinical/prescriptions/{id}` (age computed from DOB).
  - Print page shows clinic name/address/phone/license, prescriber name/role/phone, patient name/age/sex/DOB/blood group/phone, diagnosis, ℞ medications, tests, advice, follow-up, notes, verification code, and signature line.
  - Replaced the portal link with a `Back` button using router history.
  - Seed data now includes clinic address and license number so the demo page is populated.
- **Done:** Ruff clean, 54 tests pass, frontend lint/build pass. Live API verified to return doctor (`Dr Clinic`), clinic (`Demo Clinic`), and patient (`Demo Patient`, age 36, sex male).
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Access removal, latest-card dedupe, print button

- **Change:** Providers can remove patient access; consent/grant lists show one latest card per patient; print button restored.
- **How:**
  - Added `POST /api/v1/consent/grants/{id}/revoke` for staff, reusing `revoke_grant` with actor-aware scoping.
  - Added a `Remove` action on provider access-grant cards.
  - Deduplicated provider request and grant lists by patient id, keeping the newest from the API's descending order.
  - Restored `Print prescription` button on the individual prescription page.
- **Done:** Ruff clean, 55 tests pass, frontend lint/build pass. Live flow verified: staff login → request → verify → provider remove → grant inactive; print page returns 200.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Unit and E2E test suites

- **Change:** Added backend pure-function unit tests, frontend unit tests, and Playwright E2E coverage.
- **How:**
  - Backend: `tests/test_unit.py` covers OTP/session hashing, phone normalization, AppError, consent status helpers, age calculation, and verification codes. Skipped duration matrix (already in `test_consent.py`).
  - Frontend: added Vitest + React Testing Library + jsdom with `vitest.config.ts`; tests for `formatTime`, `apiFetch`, consent modals/dedupe/remove, patient approval/revoke, prescription print details/actions, and page title.
  - E2E: added Playwright with Chromium and 9 tests across patient onboarding/approval, provider signup/staff/code flow/access removal/dedupe, and clinical visit/prescription/print plus role guard.
  - Playwright uses `localhost` (not `127.0.0.1`) to avoid Next dev cross-origin HMR blocking. Local demo OTP IP limit raised to 500 for automated runs.
- **Done:** Backend Ruff clean and **68 tests pass**. Frontend ESLint clean, **16 unit tests pass**, production build passes, and **9 Playwright E2E tests pass**.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Same-browser role notice

- **Change:** Patient portal now explains what to do when the active session belongs to a staff member.
- **How:**
  - Added shared `PatientRoleNotice` component with a clear message and a "Log out and sign in as patient" action.
  - `/patient` and `/patient/onboarding` detect `403 patient_required` and render the notice instead of the generic error.
  - Authorization guard was **not** changed; the single-cookie role conflict is a testing artifact, not a production issue.
  - Added a 10th Playwright E2E test covering staff session → patient portal → notice → logout → patient login.
- **Done:** Frontend lint/unit/build pass; **10/10 Playwright E2E tests pass**.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Ledger redesign (visual world)

- **Change:** Both portals now share a single “Ledger” visual system, replacing the plain card-based Tailwind UI.
- **How:**
  - `PRODUCT.md` created from the product-truth interview; seed key `7a30db3c`; direction chosen by the user from four options.
  - Global design system in `globals.css`: warm paper ground, ink text, 1px ruled lines, tabular mono metadata, oxide-red status, hairline panels, no rounded cards or gradients.
  - Direction contract recorded in `layout.tsx`; E2E selectors preserved with `aria-label`/`data-testid`.
  - Home, both logins, registration, patient dashboard/onboarding/consent/records, provider dashboard/consent/patient view/clinical forms, and print page rewritten in the Ledger grammar.
  - Captured desktop, provider, patient-view, print, and mobile screenshots under `.impeccable/review/`.
  - Mechanical design detector returned no findings. Frontend lint, 16 unit tests, build, and 10 E2E tests pass.
- **Done:** Visual redesign implemented and functionally verified.
- **Next:** Finish review, DESIGN.md, and final sign-off.

### 2026-11-24 — Ledger finish review fixes

- **Change:** Applied the finish reviewer's five material fixes in one batch.
- **How:**
  - Summary strips now report Active access / Pending requests / Next expiry; identity and organization facts moved into detail ledgers.
  - Primary action moved top-right on both dashboards; Log out demoted to a quiet link; in-panel trigger renamed to Send request.
  - Added self-hosted Archivo + DM Mono via `next/font/google`; removed system font stacks.
  - Unified dates to ISO `YYYY-MM-DD` and times to fixed 24h `HH:mm`.
  - Darkened ochre to `#7d5723` for contrast.
  - Recaptured all six screenshots with the Next dev badge removed.
- **Done:** Lint, 16 unit tests, build, 10 functional E2E tests pass; detector clean.
- **Next:** Verdict pass and DESIGN.md.

### 2026-11-24 — Design sign-off

- **Change:** Ledger redesign reviewed and closed.
- **How:**
  - Finish reviewer returned `fix`; all five material fixes were applied in one batch and rescored as resolved.
  - Verdict pass returned **ship** with one non-blocking capture-timing note about the mobile patient screenshot; desktop captures show the same data in agreement.
  - `DESIGN.md` written at the project root from the built world, with tokens in frontmatter and the official eight-section structure.
  - Mechanical detector re-run after final fixes: clean.
- **Done:** Visual redesign shipped. Frontend lint, 16 unit tests, build, 10 E2E tests, and detector all pass. No raster assets were generated, so no provenance sidecar is required.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Access ledger and centered entries

- **Change:** Patient access home section merged and limited; new full-access page; login and home entries vertically centered; home gained a features/benefits ledger.
- **How:**
  - `PatientConsent` now renders one merged ledger of requests and grants, shows only the 5 latest entries on the dashboard, and links to `/patient/access` via View all.
  - `/patient/access` reuses the same component with no limit for the complete record.
  - Added `.page--center` to patient login, provider login, and provider registration so the credential box sits mid-screen.
  - Added `.hero-center` to the home page and a `What the ledger keeps` feature/benefit ledger on the same page.
- **Done:** Lint, 16 unit tests, build, 10 E2E tests, and detector pass.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Portfolio front page and patient nav

- **Change:** Home became a portfolio-style front page; patient dashboard gained a section nav and right-side logout.
- **How:**
  - Front page now leads with a large title, authored inline SVG ledger figure, how-it-works steps, features/benefits, design demands, and portal links at the bottom only.
  - No image generation or external assets; internet search quota was unavailable, but the ledger's original "kept in one place, openly accessible" meaning informed the public front-page layout.
  - Patient header now places Log out at the right; Review Access removed.
  - Added `PatientNav` with Latest visit / Access / Prescriptions / Test results / Reception.
  - Dashboard leads with a Latest visit panel plus tests from the latest prescription; Test results page lists those tests; Reception page states honestly that it is provider-side in this demo.
  - Added routes `/patient/access`, `/patient/test-results`, `/patient/reception`.
- **Done:** Lint, 16 unit tests, build, 10 E2E tests, and detector pass. Screenshots captured for front and patient desktop/mobile.
- **Next:** Finish review and final documentation.

### 2026-11-24 — Portfolio front sign-off

- **Change:** Portfolio front page and lean patient front reviewed and closed.
- **How:**
  - Finish reviewer returned `fix` with three findings: decorative oxide use, tests coupled to visits, and a patient dashboard that still carried full panels.
  - Fixes applied in one batch: oxide reserved for status only (nav underline ink, SVG seal moss, page number muted), tests rendered from latest prescription with own empty states, and patient dashboard reduced to Latest visit + tests and compact Record details with consent/prescriptions behind nav destinations.
  - Added `/patient/prescriptions` route; Prescriptions nav points there; E2E updated to use `/patient/access` and `/patient/prescriptions`.
  - Verdict pass scored all three fixes resolved and returned **ship** with no new material findings.
- **Done:** Lint, 16 unit tests, build, 10 E2E tests, and detector pass. `DESIGN.md` updated for the Persuade front page, patient nav, and lean patient front.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Login layout fix

- **Change:** Login pages stacked and centered correctly on desktop and mobile.
- **How:** `.page--center` was a flex row, so the title, demo banner, and form sat side-by-side. Changed it to a centered grid column with full-width children.
- **Done:** Recaptured patient/provider login and registration screenshots at desktop and mobile; all stack correctly. Lint, 16 unit tests, build, 10 E2E tests, and detector pass.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Patient nav responsive menu

- **Change:** Patient section nav collapses into a hamburger menu on narrow screens and keeps only patient-contextual links.
- **How:**
  - `PatientNav` now has a Menu button with `aria-expanded` / `aria-controls`; links are in a toggleable wrapper and close the menu on navigation.
  - CSS keeps inline tabs above 720px and stacks a hidden menu below 720px.
  - Removed Reception from the nav and deleted its placeholder page because it is provider-side, not contextual for patients.
  - Added an E2E test that checks the mobile Menu button toggles the Access link into view.
- **Done:** Lint, 16 unit tests, build, 11 E2E tests, and detector pass.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Interactive four-section front page

- **Change:** Portfolio front implemented as four full-screen sections with subtle, purposeful motion.
- **How:**
  - Section 1: opening plate with the existing precision SVG and one ink-settle draw animation.
  - Section 2: scroll-driven "ledger ruling" path with three registration stops for Request / Approve / Record; path rail hidden on mobile.
  - Section 3: feature rail slider with Previous / Next, arrow keys, mono counter, progress rule, and the existing design-demands ledger beneath it.
  - Section 4: two centered portal tiles with authored inline SVG marks and a masked hover-reveal circle (controlled opacity, softened edges).
  - Added E2E coverage for the feature rail.
- **Done:** Lint, 16 unit tests, build, 12 E2E tests, and detector pass. Captured desktop/mobile and hover screenshots. Production containers paused during verification and restarted afterward.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-27 — Front page simplifications

- **Change:** Centered section headings, removed Design demands, replaced the path animation with a simple step-progress ledger, and rebuilt the feature slider.
- **How:**
  - All `portfolio-section` headings are centered.
  - Design demands block and its data removed from the front page.
  - `RecordPath` replaced by `RecordFlow`: three clickable step cells with hairline progress rules and Recorded / Pending states based on scroll position.
  - `FeatureRail` now has a six-item index list, active numbering, arrow controls with authored SVG arrows, mono counter, and progress rule.
  - Added `E2E_BASE_URL` override to Playwright config for clean-port verification.
- **Done:** Lint, 16 unit tests, build, front-page E2E, and detector pass; desktop/mobile/slider screenshots reviewed. Full API-driven E2E was blocked by a Microsoft tunnel intercepting localhost `/api` routes, not by app code.
- **Next:** Re-run full E2E when localhost `/api` routing is restored.

### 2026-11-24 — Clear OTP state and hard-navigate on logout

- **Change:** Login pages no longer restore an old demo OTP/code after logout.
- **How:**
  - Reproduced in both portals: after logout, the cached login page reappeared with `step="code"`, visible demo code, and the previous code filled in.
  - Cause: `router.replace()` uses the Next.js client-side router cache and reuses the login component's React state; `router.refresh()` does not reset client state.
  - After successful OTP verification, both login pages now clear `step`, `phone`, `code`, `demoCode`, `error`, and `busy` before redirecting.
  - Logout in both dashboards and in `PatientRoleNotice` now uses `window.location.replace()` for a hard navigation, bypassing the router cache.
  - Extended patient onboarding and provider doctor-login E2E tests to assert the login page returns with no demo code, no code input, and an empty phone field.
- **Done:** Frontend lint/unit/build pass; **10/10 Playwright E2E tests pass**.
- **Next:** None. Deploy configs remain deferred.

### 2026-11-24 — Stage 8 deploy configs

- **Change:** Cloud deploy configs built for Supabase + Render + Vercel, plus a
  local production-shaped Docker stack and richer demo sample data.
- **How:**
  - Added `backend/Dockerfile` (pinned uv image, non-root) and a startup entrypoint
    that runs `alembic upgrade head`, optional `python -m app.seed`, then uvicorn.
  - Added `frontend/Dockerfile` and `frontend/vercel.json` for the production
    Next.js build; rewrites still use build-time `API_BASE_URL`.
  - Added root `render.yaml` Blueprint (Docker web service, health check, external
    Supabase DB, generated secrets, `SEED_ON_START=true` for the test deploy).
  - Added `docker-compose.prod.yml` with a dedicated `medrec_test` DB volume so the
    production build can be verified without touching the dev DB.
  - Updated `config.py` so one Supabase `DATABASE_URL` works for both asyncpg
    (`ssl=require`) and Alembic/psycopg (`sslmode=require`).
  - Extended `app/seed.py` with an idempotent sample visit and issued prescription
    (code `DEMO1234`); no grant is seeded, so consent flow stays clean to test.
  - Wrote `DEPLOY.md` with the full Supabase → Render → Vercel runbook and linked
    it from `README.md`.
- **Done:** Configs, docs, and plan updated. Local production stack built and
  smoke-tested: migrations applied, seed idempotent across an API restart,
  `/health` + `/api/v1/health/db` OK through the Next rewrite, patient OTP login
  returned the seeded visit/prescription, and the print page returned 200.
  Backend: Ruff clean, 68 tests pass. Frontend: ESLint clean, Docker production
  build passes.
- **Next:** Cloud deployment still requires a Supabase connection string and a
  pushed GitHub repo; `DEPLOY.md` is the runbook.

---

## Local setup

### Prerequisites

- Node.js 24+
- Python 3.12+
- `uv`
- Docker Desktop

### Start database

```bash
docker compose up -d db
```

### Backend

```bash
cd backend
uv sync
cp .env.example .env
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

### Frontend

```bash
cd frontend
npm install
npm run dev
```

App: http://localhost:3000

### Tests

Backend (integration + unit):

```bash
cd backend
uv run pytest
```

Frontend unit tests (Vitest + React Testing Library):

```bash
cd frontend
npm test
npm run test:watch
```

Frontend E2E (Playwright — requires Docker DB, backend `:8000`, and frontend `:3000` running):

```bash
cd frontend
npm run test:e2e
```

Local demo uses `OTP_IP_HOURLY_LIMIT=500` in `backend/.env` so automated E2E runs do not hit the default per-IP cap. Production should use a lower value.

---

## Environment variables

`backend/.env.example`:

```
ENVIRONMENT=development
DEMO_MODE=true
DATABASE_URL=postgresql+asyncpg://medrec:medrec@localhost:5432/medrec
SESSION_SECRET=change-me
OTP_HMAC_SECRET=change-me
FRONTEND_URL=http://localhost:3000
COOKIE_SECURE=false
CONSENT_CODE_TTL_MINUTES=10
CONSENT_CODE_MAX_ATTEMPTS=5
```

`frontend/.env.local`:

```
API_BASE_URL=http://127.0.0.1:8000
```

---

## Resume checklist

1. Read current stage and newest progress log entry.
2. Start DB: `docker compose up -d db`.
3. Start API and frontend.
4. Run `uv run pytest`.
5. Open the first unchecked item in the current stage.
6. After each stage: append a progress entry with change, how, done, next, and tick checklist boxes.
