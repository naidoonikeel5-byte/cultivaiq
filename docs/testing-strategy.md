# Testing strategy

Vitest covers demo risk rules, qualitative comparisons, allowed inspections, approval transitions, follow-up validation, duplicate event handling, scenario assumptions and sensor freshness states (fresh, stale, suspect, missing, invalid and future). Backend integration tests cover timestamp/source validation and organisation isolation. Before Phase 1 exit, add browser-level workflows for sign in, tenant switching, device registration, investigation, approval and outcome recording; add stale/conflicting API reading and unauthorized request cases.

Add API integration tests for unauthorized access and provider outages. Add frontend workflow tests for case review, approval/rejection and clear simulation labels. Build and lint in CI after dependency versions are pinned and reviewed.
