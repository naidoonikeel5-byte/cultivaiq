# Security policy

CultivaIQ is an early-stage demonstration, not production-ready for sensitive farm or personal data. Do not enter confidential, customer, financial or personal information.

Before production: harden server-side authentication and organisation-level authorization, add secure sessions and password recovery, rate limits, secure upload handling, encrypted transport, secrets management, backup/restore, data export/deletion and incident response. Review POPIA obligations with qualified counsel and prepare for applicable international requirements.

Never commit API keys, credentials, access tokens or private farm records. Report suspected vulnerabilities privately to the project owner.

## FarmBrain and browser speech

FarmBrain's public demo uses local deterministic rules only. The optional server-side language layer is off unless the API operator sets `CULTIVAIQ_AI_PROVIDER_BASE_URL`, `CULTIVAIQ_AI_MODEL` and `CULTIVAIQ_AI_API_KEY`. Keep the key server-side; never use a `VITE_*` variable for it. If enabled, each question and up to four latest readings are transmitted to the selected provider. Review the provider's privacy and retention terms before enabling it. Responses are advisory prose over deterministic checks and cannot authorize equipment. Browser speech recognition may send audio to the browser vendor for transcription; the interface discloses this and text input remains available.

## Local identity service

The API uses salted scrypt password hashes and revocable, eight-hour bearer sessions. Treat local database files and bearer tokens as private. Run the development API on loopback. Public deployment requires TLS, rate limits on identity endpoints, production secret handling and a reviewed browser session design.

CORS defaults to exact localhost development origins and must be configured with an exact-origin allowlist for deployment. The NASA POWER query is authenticated, organisation-scoped and sent in a POST body; the API does not persist the submitted coordinates or response. A user sees a disclosure before submitting location data. Production deployments should review proxy/body logging and external data-provider privacy notices.

## Organisation roles and review evidence

The development API enforces owner, manager, agronomist and member roles for team administration, device registration, crop profile changes, source review and DecisionPassport approvals. Owners can add already registered accounts; invitation emails and account-ownership confirmation are not implemented. Role changes are append-only audited. This role assignment is an organisation permission and does not establish professional accreditation.

Members can read basic crop profiles but cannot see private review and credential references. Those details are visible to organisation owners, managers and agronomists. Evidence documents are accepted as PDFs up to 5 MiB and stored outside the web root under random names with restrictive local file permissions. Metadata is scoped to organisation and profile; downloads require owner, manager or agronomist access. Documents attached to review records cannot be deleted through the API. The server checks the `%PDF-` prefix and a trailing `%%EOF` marker, but does not parse or virus scan files and does not verify their contents, licence terms or claims. Use a private local filesystem and do not expose its upload directory. Cloud/object storage, malware scanning, retention/deletion policy and production backup controls are not implemented. A second agronomist account can append an internal qualification-check attestation, which is not external accreditation. Crop thresholds remain inactive. Review all of these controls before production use.
