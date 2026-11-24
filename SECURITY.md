# Security policy

CultivaIQ is an early-stage demonstration, not production-ready for sensitive farm or personal data. Do not enter confidential, customer, financial or personal information.

Before production: harden server-side authentication and organisation-level authorization, add secure sessions and password recovery, rate limits, secure upload handling, encrypted transport, secrets management, backup/restore, data export/deletion and incident response. Review POPIA obligations with qualified counsel and prepare for applicable international requirements.

Never commit API keys, credentials, access tokens or private farm records. Report suspected vulnerabilities privately to the project owner.

## Local identity service

The API uses salted scrypt password hashes and revocable, eight-hour bearer sessions. Treat local database files and bearer tokens as private. Run the development API on loopback. Public deployment requires TLS, rate limits on identity endpoints, production secret handling and a reviewed browser session design.

CORS defaults to exact localhost development origins and must be configured with an exact-origin allowlist for deployment. The NASA POWER query is authenticated, organisation-scoped and sent in a POST body; the API does not persist the submitted coordinates or response. A user sees a disclosure before submitting location data. Production deployments should review proxy/body logging and external data-provider privacy notices.

## Organisation roles and review evidence

The development API enforces owner, manager, agronomist and member roles for team administration, device registration, crop profile changes, source review and DecisionPassport approvals. Owners can add already registered accounts; invitation emails and account-ownership confirmation are not implemented. Role changes are append-only audited. This role assignment is an organisation permission and does not establish professional accreditation.

Members can read basic crop profiles but cannot see private review and credential references. Those details are visible to organisation owners, managers and agronomists. Evidence fields accept private record identifiers only; the MVP does not upload files or contact licensing bodies, credential registries or other verification services. A second agronomist account can append an internal qualification-check attestation, which is not external accreditation. Crop thresholds remain inactive. Review all of these controls before production use.
