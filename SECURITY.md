# Security policy

CultivaIQ is an early-stage demonstration, not production-ready for sensitive farm or personal data. Do not enter confidential, customer, financial or personal information.

Before production: implement server-side authentication, organisation-level authorization on every request, least-privilege roles, secure sessions, input validation, rate limits, secure upload handling, audit logs, encrypted transport, secrets management, backup/restore, data export/deletion and incident response. Review POPIA obligations with qualified counsel and prepare for applicable international requirements.

Never commit API keys, credentials, access tokens or private farm records. Report suspected vulnerabilities privately to the project owner.

## Local identity service

The API uses salted scrypt password hashes and revocable, eight-hour bearer sessions. Treat local database files and bearer tokens as private. Run the development API on loopback. Public deployment requires TLS, rate limits on identity endpoints, production secret handling and a reviewed browser session design.

CORS defaults to exact localhost development origins and must be configured with an exact-origin allowlist for deployment. The NASA POWER query is authenticated, organisation-scoped and sent in a POST body; the API does not persist the submitted coordinates or response. A user sees a disclosure before submitting location data. Production deployments should review proxy/body logging and external data-provider privacy notices.
