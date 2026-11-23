# Automation safety

The MVP is observer-only and contains no physical actuator integration. Future modes: Observer, Farmer Approval and Supervised Automation. The system must fail closed on stale/contradictory readings, expired commands, missing acknowledgements or unavailable safety checks. Enforce role permissions, operating limits, command deduplication, logs, manual override, emergency stop, offline-safe state and independent hardware interlocks. Chemical treatment decisions always require qualified human oversight.
