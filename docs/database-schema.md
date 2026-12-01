# Database schema direction

Initial relational entities: organisations, users, roles, farms, greenhouses, zones, crop profiles, crop batches, devices, calibrations, readings, observations, alerts, investigations, hypotheses, evidence, scenarios, recommendations, approvals, decision passports, commands, outcomes, tasks, knowledge sources and audit events.

Later business entities: harvest forecasts, customers, orders, inventory, suppliers, procurement requests, equipment, maintenance, financial transactions, subscription entitlements and AI usage events.

Every tenant-owned record must have an organisation scope. Use foreign keys, UTC timestamps, units, source/provenance references, immutable audit events for consequential decisions, data retention policy and indexes suitable for time-series access. Consider TimescaleDB only after workload and operations justify it; use pgvector only when retrieval needs are established.

## Local identity storage

The Phase 1 API uses SQLite for organisations, accounts, memberships and sessions. Membership has a composite organisation and account key. Organisation queries join membership using the authenticated account obtained from a server-issued token. Account records store salted scrypt hashes. Session records store token digests and expiry times. PostgreSQL and Alembic remain the target for shared deployments.

## Decision records and event history

Passports store an organisation ID, investigation snapshot, allowed inspection action, approval state and creation time. Events store the organisation ID, passport ID, authenticated actor ID, event type, validated payload and event time. The API appends events and does not provide update or delete routes for event history. Tenant access checks scope both collection and individual record queries.

## Local database migration and writes

The API stores a SQLite user version. Its first additive migration adds an idempotency key to existing event rows without deleting their Passport history. Passport lifecycle writes use an immediate SQLite transaction and a unique tenant, record and idempotency key constraint. Repeating a request with the same key returns the saved record. This protects local service retries and concurrent transitions. Shared production deployment still requires a managed relational database and reviewed migration tooling.

The Farm Memory endpoint joins only inspection and outcome events for the selected organisation. Search text and assessment filters are applied in the query, with bounded limit and offset pagination. Each result retains its originating Passport ID and account actor identifier.

## Sensor and investigation records

Schema version 2 adds organisation-scoped simulated sensor readings and investigation snapshots. Readings retain physical units, source, quality, observed timestamp and submitting account. Inputs are bounded to plausible generic sensor ranges, and timestamps require timezone information. These are validation guardrails, not crop-specific agronomic thresholds.

Investigation snapshots retain zone, signal title, severity, status, observed evidence, unconfirmed hypothesis, confidence label and ruleset identifier. A unique organisation, zone and title key updates the current snapshot without exposing it to other organisations. Evidence remains explicitly demo-derived until verified data sources and reviewed knowledge profiles are connected.

Schema version 3 adds an organisation-scoped device registry with a unique external identifier per organisation, device type, protocol, zone, status, creation time and registering account. Device credentials and connection strings are intentionally not stored. Physical protocol registrations remain `setup_required` until a secure gateway integration is built and verified.

Schema version 4 adds versioned, organisation-scoped tomato crop profile drafts. Each record captures variety, growth stage, growing environment, optional temperature/humidity/substrate-moisture/EC ranges, source provenance, review owner and draft/review-requested state. A review-requested state does not send a notification or establish qualified approval. Draft thresholds are not connected to rule evaluation.

Schema version 5 adds organisation- and profile-scoped append-only source review events. Each records an outcome, reviewer account/email resolved from the authenticated session, notes and timestamp. Database triggers reject update/delete. The outcomes represent an internal account's record only: account identity does not verify agronomy qualifications or source permissions. Even a permission claim is explicitly unverified. Events are source/provenance review records and do not approve agronomic thresholds or activate rules.

Schema version 6 adds a private organisation evidence-record reference and self-reported qualification claim to each review event. Permission-claim events require a non-public-URL reference. These values are not an uploaded or independently validated document or credential. They remain visible only through the membership-scoped profile API and are protected by the same append-only triggers.

Schema version 7 adds qualification evidence references and append-only second-person verification events. A different authenticated account in the same organisation must record the check; self-verification is rejected. The verification record captures the target reviewer account, verifier account, outcome, private check reference, notes and timestamp. This is an organisation member's attestation only, not independent accreditation or a connection to credential registries. Document uploads are not supported. Crop rules remain inactive regardless of verification outcome.

Weather queries are not stored in the database. The NASA POWER proxy requires organisation membership, validates coordinates and limits date ranges to 31 past days. It accepts the requested coordinates and dates in a POST body, sends them only to NASA POWER, returns provider metadata and normalizes provider fill values to `null`.

Schema version 8 broadens organisation membership roles to owner, manager, agronomist and member, preserving existing owners during migration. Owners can add already registered accounts and assign roles; the app does not send invitations. Role checks restrict membership administration to owners, device registration to owners/managers, crop profile changes to owner/manager/agronomist, qualification claims to agronomists, and qualification checks to a distinct agronomist account. These roles are organisation permissions, not proof of professional credentials. Managers may record source reviews but cannot make qualification claims. Members can view and contribute manual readings/investigations but cannot manage devices, profiles or approval decisions.

Schema version 9 adds append-only organisation role-change events recording the account affected, previous/new role, actor account and timestamp. The same API transaction updates the membership role and writes its audit event. Private FarmDNA review/credential details are returned only to owner, manager and agronomist roles; members receive basic crop profiles without review events.

Schema version 10 adds `crop_evidence_files` metadata, organisation/profile ownership, private local storage keys, SHA-256, PDF type, uploader and timestamps. Optional file IDs link permission and qualification evidence to source reviews and verification evidence to the second-person check. Uploads are limited to 5 MiB and use random filenames outside the static web root. Tenant-scoped downloads require owner, manager or agronomist role. Attached documents are retained with their immutable audit record; only unlinked files can be deleted. Local filesystem storage is for development, not horizontal or production deployment.
