# Changelog

## Unreleased

- Added private permission and qualification evidence references plus self-reported qualification claims to FarmDNA source reviews.
- Added a second-person, append-only credential evidence check requiring a distinct organisation account; it is an internal attestation and does not provide external accreditation.
- Added SQLite schema version 7 and tests for tenant isolation, self-review rejection and append-only review/verification events. Crop rules remain disabled.
- Added organisation roles (owner, manager, agronomist, member), owner-managed role assignment for existing accounts and role-gated team, device, crop profile and approval operations. Existing owners are preserved by schema migration 8. Migration 9 records immutable role-change events and limits private FarmDNA evidence details to owner, manager and agronomist roles.
- Added a membership-scoped NASA POWER daily historical climate query and Weather & Climate workspace with explicit location sharing, source labels and no local response storage.

- Added tenant-scoped FarmDNA tomato profile drafts with threshold range fields and source provenance; drafts are not validated or active in rules.
- Added Device Management with tenant-scoped device registration and setup-required state for physical protocols; no live connection or command path is enabled.
- Added all 12 planned demo incident choices and a hypothetical incident-to-RootTrace flow with explicit simulation labels.
- Added organisation-scoped sensor reading and investigation snapshot APIs with validated demo data.
- Connected configured clients to load and sync simulated readings and RootTrace investigations.

- Added tenant-scoped Farm Memory search and paginated outcome queries.

- Added tenant-scoped DecisionPassport storage, append-only lifecycle events and frontend API synchronization.
- Added additive SQLite schema migration, serialized Passport transitions and idempotent retry keys.
- Added a local FastAPI identity service with organisation onboarding and membership-scoped access.

- Added simulated inspection records, outcome evaluation, searchable Farm Memory and linked incident timeline events.
- Added DecisionPassport search, evidence snapshots and guarded lifecycle transitions.
- Added About CultivaIQ with the required ownership attribution.

## 0.1.0 — 2026-11-23
- Established private-proprietary project foundation and Nikeel Naidoo attribution.
- Added responsive demo Command Centre, sensor simulator, RootTrace investigations, FutureSight comparison, DecisionPassport approvals and 2D Farm Digital Twin.
- Marked unconnected and unvalidated features as in development or illustrative.
# Unreleased

- Added FarmBrain chat with deterministic evidence-based answers over simulated readings, optional authenticated API support and browser speech input/output.
- Added optional server-side OpenAI-compatible language phrasing with bounded context, token/time limits and rules-only fallback; provider credentials stay on the API server and the feature is disabled by default.
- Added a one-click browser demo link to README for investor and buyer viewing.
- Added tenant-scoped private PDF evidence uploads for FarmDNA reviews and internal qualification checks, with 5 MiB limit, random private filenames, SHA-256 metadata, protected downloads, and deletion only while unlinked.
- Documented local-only storage and lack of malware scanning/content validation; added API and UI coverage for evidence attachments.

## 2026-12-02 — FarmBrain zone selection
- Exact zone names now select matching evidence in both browser and API answers.
- Ambiguous or unknown greenhouse requests ask for clarification rather than selecting a different zone.
- Corrected API prioritisation so suspect readings receive verification attention first.
