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
- FarmDNA supports authenticated, tenant-scoped append-only source review events with account identity, outcome, notes, private evidence-record reference and self-reported qualification claim. The app does not upload documents, contact credential registries or provide external accreditation. A second organisation account can append a check event, but crop rules cannot be activated from this workflow.
- Vitest coverage for the demo rules and decision transition guards.

## Not implemented / not connected
- Farm and greenhouse management records beyond the current organisation, simulated readings and RootTrace snapshots; production database deployment.
- Real-time hardware ingestion, Open-Meteo forecasts, external plant datasets, image analysis and AI provider.
- External agricultural knowledge ingestion, qualified review workflow, active crop-specific thresholds and image analysis. Candidate ARC, FAO and Wageningen references have been reviewed for relevance, but no material is cleared for commercial ingestion; see `docs/agricultural-knowledge.md`.
- Physical equipment control, finance/order integration, verified suppliers and billing.
- Browser workflow automation and CI.
- Real incident observation, scenario-specific agronomic consequence models and verified business exposure. Scenario runner stores hypothetical RootTrace cases; Command Centre fixtures remain illustrative.

All demo records are illustrative. The app must not be used to make crop treatment, safety or investment decisions.

## Identity API milestone

The local FastAPI service supports registration, organisation onboarding, sign-in, sign-out and membership-scoped organisation access. The React preview defaults to browser-local simulation. When configured with an API origin, users can register, sign in, select an organisation and use server-saved DecisionPassports, Farm Memory, simulated readings and investigation snapshots. Passport lifecycle events are append only and include the acting account ID. Farm Memory filters the organisation event stream by search text and outcome assessment. Demo records remain in local storage. Farm records, PostgreSQL migrations, email verification, password reset, hardened browser session storage and production rate limiting remain pending.

The local API now applies additive schema migrations through version 9, adding organisation-scoped sensor readings, investigation snapshots, a device registry, source-cited tomato crop profile drafts, append-only source review events, private evidence references/self-reported qualification fields and a second-person internal qualification check. Membership roles are owner, manager, agronomist and member; owners can add existing accounts and assign roles, with no invitation email. Server checks restrict team administration, device registration, crop profile edits, qualification claims, credential checks and passport approvals by role. Role assignment is not proof of professional accreditation. Role changes have append-only audit events; members receive basic crop profiles without private review and credential records. A membership-scoped NASA POWER daily API proxy fetches temperature, precipitation and humidity records for explicit user-entered coordinates and a maximum 31-day period. The coordinates are sent in a POST body; the query and response are not stored. Profile sources are user entered and are not independently verified; status `review_requested` does not contact a reviewer. A source review is attributed to the signed-in organisation account, but the system does not verify qualifications or permission claims, or store uploaded permission evidence. Draft ranges do not influence alerts or diagnoses. The Device Management area registers demo devices or records physical devices as setup required; it does not connect to MQTT, HTTPS, REST, Modbus or physical hardware. The simulator offers twelve hypothetical incident choices and can save each as a RootTrace scenario with an illustrative reading where relevant. These records are explicitly marked as assumptions, not observed conditions or predictions. Passport state changes use SQLite transactions and accept idempotent event retries. This remains a single-machine development service. It is not configured as an online preview API or a production multi-instance datastore.

Phase 2 groundwork: the Live Sensor view computes timestamp freshness in the browser using a 15-minute limit and flags suspect, missing, invalid and future timestamps separately. Sensor severity and freshness are distinct. FarmDNA captures source-cited tomato context and range drafts, but no external crop knowledge source, qualified review workflow or crop-specific rule is active. NASA POWER provides retrospective daily gridded weather context; it is not an on-farm observation or forecast. Open-Meteo is not integrated because its free API is non-commercial and no paid subscription was approved.
