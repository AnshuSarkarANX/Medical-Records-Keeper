# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Patients** — people managing their own medical records on their own device. They register with phone OTP, complete a profile, review and grant time-limited access to providers, read their visits and prescriptions, and print prescriptions.
- **Provider staff** — owners, doctors, receptionists, and lab techs at clinics, hospitals, and diagnostic centers. On a separate device they sign in with staff OTP, manage staff, request patient consent, record visits, and issue prescriptions.

## Product Purpose

A local-first medical record system that lets patients share their records with providers through explicit, time-limited grants. The current build is a working demo: it proves the full flow end to end without real patient data.

## Positioning

Access is patient-controlled and time-limited: a provider requests a grant by patient phone, the patient approves with a code, and the provider can only read or write inside that active window. Demo mode shows OTP and consent codes on screen with a visible warning, which makes the mechanism legible without a real SMS/email provider.

## Operating Context

- Local demo stack: Postgres on `:5432`, FastAPI on `:8000`, Next.js on `:3000`.
- Patient and provider roles are used on separate devices or browser profiles; one browser holds one session cookie.
- `uv run python -m app.seed` creates repeatable demo organizations, staff, and a patient.
- Demo mode is a flag, never a production mode with real patient data.

## Capabilities and Constraints

- Two portals: patient and provider, sharing one visual world.
- Phone OTP login, onboarding, profile with DOB (not age), medical history.
- Consent requests with organization-type duration rules; patient approval; provider-side demo code entry.
- Access grants with scopes, expiry, and revocation from either side.
- Visits and prescriptions for consented patients; prescription content is flexible JSON.
- Printable prescription page with clinic, prescriber, patient, and medication details.
- Audit log on access and record events; append-only.
- Roles: `org_admin`, `doctor`, `reception`, `lab_tech`; only doctors write visits and prescriptions.
- Naming: visits, not encounters. No `prescription_items`, `test_orders`, or `test_results` tables yet.
- Backend behavior, routes, roles, demo rules, and tests stay unchanged. UI steps may be simplified where that improves clarity.
- Local demo uses a higher per-IP OTP request limit for automated E2E runs.

## Brand Commitments

- Product name: **Medical Record Keeper**.
- Volunteered binding direction: the redesign must look good, be simple, easy to use, intuitive, and minimal.
- Explicit failure modes to avoid: generic SaaS dashboard look, healthcare clichés, and dense or complex screens.

## Evidence on Hand

- `PLAN.md` — locked decisions, 12-table schema, stage log, and verification record.
- `README.md` — setup and demo walkthrough.
- Backend: 68 passing pytest cases; frontend: 16 Vitest unit tests and 10 Playwright E2E tests.
- Current implementation is functional but visually unrefined: Tailwind utility styling, basic cards, plain forms, and demo banners.
