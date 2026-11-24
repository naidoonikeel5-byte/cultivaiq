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
- Device Management registration for simulated and setup-required physical device records, scoped to the selected organisation.
- Live Sensor freshness checks distinguish fresh, stale (>15 minutes), suspect, missing, malformed and future timestamps. Freshness is not device connectivity or crop diagnosis.
- Command Centre counts for demo zones and investigations derive from the current records; unsupported crop, water-efficiency and business-exposure scores are not shown as calculated metrics.
- FarmDNA includes organisation-scoped tomato profile drafts for variety, growth stage, growing environment, optional threshold ranges and source provenance.
- Vitest coverage for the demo rules and decision transition guards.

## Not implemented / not connected
- Farm and greenhouse management records beyond the current organisation, simulated readings and RootTrace snapshots; production database deployment.
- Real-time devices, weather, external datasets, image analysis and AI provider.
- External agricultural knowledge sources, qualified review, active crop-specific thresholds and image analysis.
- Physical equipment control, finance/order integration, verified suppliers and billing.
- Browser workflow automation and CI.
- Real incident observation, scenario-specific agronomic consequence models and verified business exposure. Scenario runner stores hypothetical RootTrace cases; Command Centre fixtures remain illustrative.

All demo records are illustrative. The app must not be used to make crop treatment, safety or investment decisions.

## Identity API milestone

The local FastAPI service supports registration, organisation onboarding, sign-in, sign-out and membership-scoped organisation access. The React preview defaults to browser-local simulation. When configured with an API origin, users can register, sign in, select an organisation and use server-saved DecisionPassports, Farm Memory, simulated readings and investigation snapshots. Passport lifecycle events are append only and include the acting account ID. Farm Memory filters the organisation event stream by search text and outcome assessment. Demo records remain in local storage. Farm records, PostgreSQL migrations, email verification, password reset, hardened browser session storage and production rate limiting remain pending.

The local API now applies additive schema migrations through version 4, adding organisation-scoped sensor readings, investigation snapshots, a device registry and source-cited tomato crop profile drafts. Profile sources are user entered and are not independently verified; status `review_requested` does not contact a reviewer. Draft ranges do not influence alerts or diagnoses. The Device Management area registers demo devices or records physical devices as setup required; it does not connect to MQTT, HTTPS, REST, Modbus or physical hardware. The simulator offers twelve hypothetical incident choices and can save each as a RootTrace scenario with an illustrative reading where relevant. These records are explicitly marked as assumptions, not observed conditions or predictions. Passport state changes use SQLite transactions and accept idempotent event retries. This remains a single-machine development service. It is not configured as an online preview API or a production multi-instance datastore.

Phase 2 groundwork: the Live Sensor view computes timestamp freshness in the browser using a 15-minute limit and flags suspect, missing, invalid and future timestamps separately. Sensor severity and freshness are distinct. FarmDNA now captures source-cited tomato context and range drafts, but no external knowledge source, qualified review workflow, crop-specific rule or weather integration is active.
