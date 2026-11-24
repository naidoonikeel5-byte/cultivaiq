# Development guide

## Prerequisites
Node.js 24 and npm. The current UI needs no external credentials.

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

Keep demo/simulation boundaries visible. Do not add external paid services, send sensor data to an LLM, or connect physical actuators without owner approval and a safety design review. Do not commit secrets or real farm data.

## Planned backend
Create a separate FastAPI service with typed Pydantic contracts, SQLAlchemy models, Alembic migrations and organisation-scoped authorization. Keep scientific formulas in versioned deterministic modules and record source and unit metadata.

## Identity API

Install Python 3.12 dependencies in an isolated environment and start the local API from the repository root.

```bash
python -m pip install -r backend/requirements-dev.txt
python -m unittest backend.test_app
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/docs` for the API explorer. Register with an email, a password of 12 to 128 characters and an organisation name. Use the returned bearer token for organisation reads and logout. DecisionPassport data and lifecycle events are scoped to the selected organisation. Set `VITE_API_BASE_URL` in `.env.local` to show account controls and synchronize records from the frontend. Browser demo records stay local. The server creates the account and first owner membership in one transaction. SQLite stores data under the ignored `.cultivaiq/` directory by default. Set `CULTIVAIQ_DATABASE` in the server environment to override the path.
