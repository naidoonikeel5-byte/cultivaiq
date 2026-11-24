# Development guide

## Prerequisites
Node.js 24 and npm. Historical NASA POWER requests need no API key, but require the local API and a user-entered location. No provider credentials are included.

## Commands

```bash
npm ci
npm test
npx --no-install tsc --noEmit
npm run dev
npm run build
npm run preview
```

## Structure

- `src/ui.tsx` — MVP screens and interaction flows.
- `src/lib/engine.ts` — demo data and deterministic domain helpers.
- `src/lib/decision.ts` — guards for simulated approvals, inspections and follow-up assessments.
- `src/lib/api.ts` — typed client for organisation DecisionPassports and lifecycle events.
- `src/decision-workspace.tsx` — follow-up forms and Farm Memory.
- `src/style.css` — responsive visual system.

Keep demo/simulation boundaries visible. Do not add external paid services, send sensor data to an LLM, or connect physical actuators without owner approval and a safety design review. Do not commit secrets or real farm data. Weather requests send user-entered coordinates and dates through the configured API to NASA POWER only after the user clicks Retrieve; queries and responses are not persisted.

## Backend status
The current FastAPI API uses typed Pydantic contracts, SQLite additive migrations and organisation-scoped authorization. PostgreSQL, SQLAlchemy and Alembic remain future deployment work. Keep scientific formulas in versioned deterministic modules and record source and unit metadata.

## Identity API

Install Python 3.12 dependencies in an isolated environment and start the local API from the repository root.

```bash
python -m pip install -r backend/requirements-dev.txt
python -m unittest backend.test_app
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/docs` for the API explorer. Register with an email, a password of 12 to 128 characters and an organisation name. Use the returned bearer token for organisation reads and logout. Passport records, readings, investigations, device registrations and crop profile drafts are scoped to the selected organisation. NASA POWER daily queries are membership scoped, validated, and sent only to a fixed upstream endpoint. Set `VITE_API_BASE_URL` in `.env.local` to show account controls and synchronize records from the frontend. Browser demo records stay local. The server creates the account and first owner membership in one transaction. SQLite stores data under the ignored `.cultivaiq/` directory by default. Set `CULTIVAIQ_DATABASE` in the server environment to override the path. Configure exact browser origins with `CULTIVAIQ_CORS_ORIGINS` before using a hosted frontend.

Open-Meteo's free service is limited to non-commercial use; CultivaIQ is being prepared as a commercial product, and no paid API plan has been authorized. Therefore the Open-Meteo free endpoint is not used. NASA POWER supplies retrospective daily context only, not forecasts or crop diagnoses.
