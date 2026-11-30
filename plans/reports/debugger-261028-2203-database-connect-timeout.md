# Database connection failure

Observed: 2026-10-28, 22:03–22:07 Asia/Ho_Chi_Minh.
Status: resolved after user-approved Colima restart at 22:31–22:34.

The reported Drizzle SELECT on `user` wraps `CONNECT_TIMEOUT localhost:5434`.
The same runtime fails `SELECT 1`; GET /api/health returns HTTP 503 after about
10 seconds. An independent PostgreSQL connection reproduces CONNECT_TIMEOUT.
This establishes a connection failure before user lookup or Google Ads calls,
not evidence of a missing local-user record or invalid Google credentials.

The configured database is on local port 5434, forwarded by Colima's SSH
control process. That listener remains present, but Colima's guest agent log
first records `The virtual machine is no longer live` at 21:55:19 +07:00.
Docker ps, Colima status and a guest true command do not respond. The latter
two were bounded at eight seconds. The hung diagnostic docker process and its
shell were terminated; application PID 29265 and shared Colima processes were
left untouched.

Recovery: restart the existing Colima profile, start only Keyword Pro's
PostgreSQL/Redis compose services without deleting volumes, then verify the
local-user query, database health and saved reports. Do not reseed, recreate or
switch databases as a response to this connection timeout.

The shared Colima profile also owns other forwarded services. Confirmation was
requested under the user-provided AGENTS process rule before stopping/restarting
it. No application code, credentials or database contents changed during diagnosis.

## Recovery verified

User authorized restarting shared Colima. `colima stop` exited cleanly, then
`colima start` reused the existing instance and restored Docker. Both existing
Keyword Pro containers automatically restarted and reported healthy; no recreate,
volume deletion, migration, reseed or credential change was needed.

- Original local-user SELECT succeeded; the row exists.
- Four saved reports remain; encrypted credential record remains.
- Application GET /api/health: HTTP 200, database ok (58 ms first recovery check).
- PostgreSQL pg_isready: accepting connections. Redis PING: PONG.
- Live browser test: Google Ads ideas for digital marketing, Vietnam/Vietnamese,
  limit 5, returned five metric rows out of 158 ideas with charts and no error.
  Preview was not saved, so this recovery test did not add a report.
- Existing app PID 29265 reused; no duplicate server. Restored Colima/database
  services remain running for the user. Diagnostic browser closed after testing.

Unresolved: the underlying reason the macOS VM exited is not established by the
available failure log. The application outage and reported query error are resolved.
