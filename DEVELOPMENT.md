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
- `src/decision-workspace.tsx` — follow-up forms and Farm Memory.
- `src/style.css` — responsive visual system.

Keep demo/simulation boundaries visible. Do not add external paid services, send sensor data to an LLM, or connect physical actuators without owner approval and a safety design review. Do not commit secrets or real farm data.

## Planned backend
Create a separate FastAPI service with typed Pydantic contracts, SQLAlchemy models, Alembic migrations and organisation-scoped authorization. Keep scientific formulas in versioned deterministic modules and record source and unit metadata.
