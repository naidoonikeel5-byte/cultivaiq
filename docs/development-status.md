# Development status — 2026-11-24

## Working in the local MVP
- Responsive React/TypeScript command centre and navigation.
- Demo sensor readings persisted in browser local storage.
- Simulated refresh flow and qualitative RootTrace case generation.
- Investigation evidence, hypothesis confidence label, inspection request, competing causes and timeline.
- Qualitative consequence chain and FutureSight alternatives.
- DecisionPassport records approvals, rejections, completed simulated inspections and follow-up assessments. New passports snapshot their RootTrace evidence and appear on the linked incident timeline.
- Searchable Farm Memory stores successful, unsuccessful and inconclusive demo assessments in the browser. Existing passports remain readable and eligible for follow-up.
- Interactive 2D greenhouse map.
- Vitest coverage for the demo rules and decision transition guards.

## Not implemented / not connected
- Browser authentication and server-side persistence for farm and decision records.
- Real-time devices, weather, external datasets, image analysis and AI provider.
- Validated agronomic models or crop-specific thresholds.
- Physical equipment control, finance/order integration, verified suppliers and billing.
- Browser workflow automation and CI.
- Scenario-specific simulations, verified business exposure and server-side audit records. Some existing demo displays use illustrative fixtures.

All demo records are illustrative. The app must not be used to make crop treatment, safety or investment decisions.

## Identity API milestone

The local FastAPI service supports registration, organisation onboarding, sign-in, sign-out and membership-scoped organisation access. The React preview continues to run as a browser-local simulation. The frontend can register, sign in, select an organisation and create or update server saved DecisionPassports when configured with the API origin. Passport lifecycle events are append only and include the acting account ID. Demo records remain in local storage. Farm records, PostgreSQL migrations, email verification, password reset, hardened browser session storage and production rate limiting remain pending.

The local API now applies schema version 1 additively to earlier SQLite files, records migration version, serializes state changes in SQLite write transactions and accepts idempotent event retries. This remains a single-machine development service. It is not configured as an online preview API or a production multi-instance datastore.
