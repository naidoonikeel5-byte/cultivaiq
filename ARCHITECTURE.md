# CultivaIQ architecture

## MVP boundary

The current demonstration is a browser-only React application. Demo readings and records are persisted in local storage for convenience and are not a production datastore. The simulation does not control physical equipment or claim agronomic validation.

## Simulated decision lifecycle

```mermaid
flowchart LR
  Case[RootTrace case] --> Pending[Pending approval]
  Pending --> Rejected[Rejected]
  Pending --> Approved[Approved inspection]
  Approved --> Recorded[Recorded inspection]
  Recorded --> Assessment[Follow-up assessment]
  Assessment --> Memory[Farm Memory]
```

New DecisionPassports store a copy of the case evidence, zone, hypothesis and inspection ruleset. The decision itself holds each dated transition, so the timeline and Farm Memory read the same browser-local record. The inspection allowlist is enforced when creating and approving a simulated task. Legacy browser records retain their existing fields and can accept follow-up for allowed inspections. Browser storage provides no authenticated actor identity or tamper-resistant audit trail.

## DecisionPassport persistence

The local SQLite service stores passports by organisation and appends each creation, approval, inspection and outcome as an event with the acting account ID. Read and update routes first verify the account's organisation membership, then constrain record queries by both organisation ID and Passport ID. SQLite transaction boundaries keep the current state and its event in the same write. SQLite applies additive schema migrations, serializes Passport transitions in immediate transactions and rejects duplicate event keys. This local store is a development step toward PostgreSQL migrations and a production audit design.

## Target modular architecture

```mermaid
flowchart LR
  UI[Web and PWA] --> API[FastAPI application]
  API --> DB[(PostgreSQL and time-series data)]
  API --> Brain[FarmBrain coordinator]
  Brain --> Root[RootTrace evidence cases]
  Brain --> Guard[FarmGuardian checks]
  Brain --> Future[FutureSight scenarios]
  Brain --> Passport[DecisionPassport audit]
  Gateway[Device gateway] --> API
  Knowledge[Approved knowledge retrieval] --> Brain
```

FarmBrain coordinates deterministic rules and specialist services. Sensor arithmetic and safety checks remain deterministic. Language models may help explain evidence, but cannot make unverified diagnoses, invent supplier details, or bypass safety checks.

## Planned service boundaries

- Identity and organisation tenancy.
- Farm, greenhouse, growing zone, crop batch and crop-profile management.
- Device registry, calibration and timestamped readings.
- Agricultural rules and anomaly detection.
- RootTrace investigation lifecycle and evidence.
- ChainReaction dependency graph.
- FutureSight scenario assumptions and model outputs.
- FarmGuardian independent validation and approval policy.
- DecisionPassport and outcome follow-up.
- Procurement, harvest and finance services in later phases.
- Knowledge source registry with licence and provenance metadata.

## Data principles

Every reading has source, device, zone, unit, timestamp and quality state. Recommendations retain evidence references, ruleset/model version, assumptions, uncertainty, approval actor and eventual outcome. All organisation-owned rows will be scoped by `organisation_id`; authorization must be enforced server-side, not only in the UI.

## MVP safety

The UI uses simulated devices only. No actuator commands are transmitted. Any future hardware gateway must enforce device authentication, command expiration, deduplication, freshness checks, hard limits, manual override, offline-safe behavior and independent physical safety interlocks.
