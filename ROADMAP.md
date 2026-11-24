# Roadmap

## Phase 1 — Decision workflow MVP
- [x] Branded frontend foundation and responsive command centre.
- [x] Clearly labelled demo farm readings and twelve hypothetical incident scenarios.
- [x] Evidence-led RootTrace investigation view.
- [x] Qualitative ChainReaction and FutureSight comparison.
- [x] DecisionPassport approval and rejection flow.
- [x] Simulated sensor stream, timestamp quality checks and 2D greenhouse map.
- [x] Local API authentication, organisation isolation and persistence for readings, investigations, device registrations and DecisionPassports.
- [x] Outcome tracking, append-only Passport events and Farm Memory queries in the local API.
- [x] Automated domain and API tests for decision transitions, tenancy, persistence and validation.
- [ ] Browser-level end-to-end tests and CI.
- [ ] Shared production datastore, deployment, account recovery and production security review.

Phase 1 is still in development until browser workflows and a production deployment are verified. The current API uses local SQLite and the UI keeps simulated data clearly labelled.

## Phase 2 — Agricultural intelligence
FarmDNA can store source-cited tomato variety/stage/environment profiles with optional threshold drafts, all tenant scoped. Drafts are not independently verified and cannot trigger rules. Authenticated organisation members can append internal source-review events with outcome, notes, account identity and timestamp. A different organisation account can record a second-person qualification evidence check, but this is an internal attestation rather than external credential accreditation; no crop rules activate. Live Sensor calculates timestamp freshness and flags suspect, missing, invalid and future timestamps; this does not diagnose crop conditions. A NASA POWER daily historical context query is implemented with source metadata, explicit coordinate entry and a bounded date range. It does not forecast weather or measure greenhouse conditions. Source review is documented in `docs/agricultural-knowledge.md`: ARC is relevant for local hydroponics but its public materials are copyrighted and no commercial reuse grant was verified; FAO and Wageningen items also require item-specific rights and agronomist review. No reviewed source is cleared for ingestion, and thresholds remain inactive. The source review form captures private record references for permission and qualification claims; a second authenticated organisation account can append a check event. No files are uploaded and credential registries are not contacted. Role-scoped team access is now in place for existing accounts; invitations and secure evidence-document storage remain future work. Role assignment is not accreditation. Next: build secure evidence storage and a vetted credential verification process, then obtain reuse permissions or build an independently sourced, reviewable guidance set before rule activation. Open-Meteo forecast access awaits commercial-plan approval.

## Phase 3 — Hardware integration
Add device gateway, MQTT/HTTPS adapters, calibration workflows, offline buffering and hardware-in-the-loop safety review. Start with read-only devices.

## Phase 4 — Business intelligence
Add harvest/order linkage, procurement, supplier verification, inventory, equipment maintenance and ZAR-based farm finance using farmer supplied records.

## Phase 5 — Advanced intelligence
Add verified FarmDNA outcome learning, CropLab, validated simulations and opt-in anonymised network intelligence.

## Phase 6 — Commercialisation
Add feature entitlements, subscription-ready controls, production operations, data export/deletion and regional compliance review. No payment processing is active in the MVP.
