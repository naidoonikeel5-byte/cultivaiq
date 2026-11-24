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
Begin with source-backed tomato variety and growth-stage profiles, reviewed greenhouse thresholds and deterministic sensor anomaly rules. The Live Sensor page now calculates timestamp freshness (15-minute window) and flags suspect, missing, invalid and future timestamps; it does not yet diagnose crop conditions. Evaluate authoritative weather and crop knowledge sources only after verifying licensing, suitability and commercial use. Add image analysis only with clear limitations and suitable evaluation data.

## Phase 3 — Hardware integration
Add device gateway, MQTT/HTTPS adapters, calibration workflows, offline buffering and hardware-in-the-loop safety review. Start with read-only devices.

## Phase 4 — Business intelligence
Add harvest/order linkage, procurement, supplier verification, inventory, equipment maintenance and ZAR-based farm finance using farmer supplied records.

## Phase 5 — Advanced intelligence
Add verified FarmDNA outcome learning, CropLab, validated simulations and opt-in anonymised network intelligence.

## Phase 6 — Commercialisation
Add feature entitlements, subscription-ready controls, production operations, data export/deletion and regional compliance review. No payment processing is active in the MVP.
