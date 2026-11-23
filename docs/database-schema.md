# Database schema direction

Initial relational entities: organisations, users, roles, farms, greenhouses, zones, crop profiles, crop batches, devices, calibrations, readings, observations, alerts, investigations, hypotheses, evidence, scenarios, recommendations, approvals, decision passports, commands, outcomes, tasks, knowledge sources and audit events.

Later business entities: harvest forecasts, customers, orders, inventory, suppliers, procurement requests, equipment, maintenance, financial transactions, subscription entitlements and AI usage events.

Every tenant-owned record must have an organisation scope. Use foreign keys, UTC timestamps, units, source/provenance references, immutable audit events for consequential decisions, data retention policy and indexes suitable for time-series access. Consider TimescaleDB only after workload and operations justify it; use pgvector only when retrieval needs are established.
