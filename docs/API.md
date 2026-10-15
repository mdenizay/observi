# Observi API

All endpoints are JSON under `/api`. Auth is a session cookie `observi_session`
(HttpOnly, SameSite=Lax) set by login. Unauthenticated → `401`, forbidden → `403`.
Errors: `{ "error": "English message", "code": "machine_code" }` — clients should localise by `code`
(e.g. `invalid_credentials`, `password_too_short`, `username_taken`, `url_scheme`, `forbidden`, `not_found`). Timestamps are unix **milliseconds**.

Roles: `superadmin` (manages everything) and `user` (read-only, sees only
monitors assigned to them).

Status codes used in heartbeats (`s`): `0` = down, `1` = up, `2` = pending, `3` = paused.
Monitor `status` string: `"up" | "down" | "pending" | "paused" | "unknown"`.

## Auth
- `POST /api/auth/login` `{username, password}` → `User`, or `{needs_2fa: true, challenge, username}` when the user has two-factor
  authentication (no cookie yet): finish with `POST /api/auth/login/2fa` `{challenge, code}` (a 6-digit code or a recovery code).
  A challenge allows 5 attempts and lasts 5 minutes.
- `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/password` `{current, new}` (signs out the other devices),
  `PUT /api/auth/profile` `{name}`
- API tokens: send `Authorization: Bearer obs_…` instead of the cookie (see "API tokens").

`User = {id, username, name, role: "superadmin"|"user"}`

## Monitors
- `GET /api/monitors` → `MonitorSummary[]` (user sees only assigned)
- `GET /api/monitors/:id` → `Monitor` (config + summary fields)
- `POST /api/monitors` (superadmin) `MonitorInput` → `Monitor`
- `PUT /api/monitors/:id` (superadmin) `MonitorInput` → `Monitor`
- `DELETE /api/monitors/:id` (superadmin) → `{}`
- `POST /api/monitors/:id/pause` / `POST /api/monitors/:id/resume` (superadmin) → `{}`
- `GET /api/monitors/:id/stats` → `{uptime_24h, uptime_7d, uptime_30d, avg_latency_24h}` (numbers or null; uptime in percent 0–100, latency ms)
- `GET /api/monitors/:id/heartbeats?hours=24` → `Beat[]` oldest→newest (hours 1..720; server downsamples to ≤ 500 points)
- `GET /api/monitors/:id/events?limit=50` → `{t, s, m}[]` status changes, newest first

```ts
type Beat = { t: number; s: 0|1|2|3; l: number|null; m?: string }

type MonitorSummary = {
  id: number; name: string; type: "http"|"keyword"|"tcp";
  url: string|null; hostname: string|null; port: number|null;
  interval: number; active: boolean;
  status: "up"|"down"|"pending"|"paused"|"unknown";
  latency_ms: number|null; last_check: number|null; message: string|null;
  uptime_24h: number|null;
  group_id: number|null; group_name: string|null;
  beats: Beat[];          // last 50, oldest→newest
}

type MonitorInput = {
  name: string; type: "http"|"keyword"|"tcp";
  url?: string; method?: string;            // http/keyword (default GET)
  keyword?: string; invert_keyword?: boolean; // keyword
  hostname?: string; port?: number;         // tcp
  interval: number;        // seconds, min 20
  retry_interval: number;  // seconds
  max_retries: number;     // failures before DOWN (0 = immediately)
  timeout: number;         // seconds
  accepted_status: string; // e.g. "200-299" or "200-299,301"
  ignore_tls: boolean; upside_down: boolean; max_redirects: number;
  headers?: string|null;   // JSON object string
  body?: string|null;
  description?: string|null;
  group_id?: number|null;  // monitor group (one per monitor)
  notification_ids: number[];
}

type Monitor = MonitorSummary & MonitorInput

// HTTPS monitors also carry the TLS certificate state (null for other types / before the first probe):
type Cert = {
  expires_at: number;   // ms
  days_left: number;    // integer, negative once expired
  status: "ok" | "expiring" | "expired";   // expiring = 14 days or less
  issuer: string | null; checked_at: number;
}
// MonitorSummary.cert: Cert | null
// MonitorSummary.ssl_problem: string | null — set when the last check saw a certificate validation failure
// ("certificate expired" | "untrusted certificate" | "certificate does not match the domain" | "invalid certificate").
// A site that fails validation but still responds is reported as UP, with the message
// "SSL certificate problem (site is reachable): <reason>".
```

## Bulk actions (superadmin)
- `POST /api/monitors/bulk` `{ids: number[] (max 500), action: "move"|"pause"|"resume"|"delete"|"notify_add"|"notify_remove",
  group_id?: number|null (move; null ungroups), notification_id?: number}` → `{affected}`.
  Errors: `no_selection`, `bulk_action_invalid`, `group_not_found`, `notification_not_found`.

## Activity feed
- `GET /api/activity?limit=30` → `{items: Activity[]}` newest first; regular users only see their monitors.
  `Activity = {id, t, kind: "down"|"up"|"ssl_expiring"|"ssl_expired"|"ssl_renewed", monitor_id, monitor_name,
  data: {message?, down_for_ms?, expires_at?, days_left?} | null}`. Kept for 90 days.

## Live updates
- `GET /api/events` — Server-Sent Events. Event name `beat`, data
  `{monitor_id, t, s, l, m, status}`. Filtered to monitors the user can see.
  Event `activity` carries one Activity object (same visibility filtering). Event `monitors` (no data) means the monitor list changed → refetch.

## Groups (superadmin)
A monitor belongs to at most one group. Granting a user a group gives access to
every monitor in it, including monitors added to the group later.
- `GET /api/groups` → `{id, name, monitor_ids: number[]}[]` (sorted by name)
- `POST /api/groups` `{name, monitor_ids?}` → `{id}` (listed monitors are moved into the group)
- `PUT /api/groups/:id` `{name?, monitor_ids?}` → `{}` (`monitor_ids` replaces membership)
- `DELETE /api/groups/:id` → `{}` (its monitors become ungrouped, not deleted)

## Users (superadmin)
A non-admin user sees `monitor_ids` ∪ all monitors of `group_ids`.
- `GET /api/users` → `{id, username, name, role, email, monitor_ids: number[], group_ids: number[], created_at}[]`
- `POST /api/users` `{username, name, password, role, monitor_ids, group_ids, email?, email_password?}`
- `PUT /api/users/:id` `{name?, role?, password?, email?, email_password?, monitor_ids?, group_ids?}`
- `GET /api/users/mail-status` → `{available}`: whether an SMTP notification channel exists.
- With `email_password: true` (and an `email` on the user, plus a new password on PUT) the username and password are mailed
  through the default SMTP channel. The response then carries `emailed: true`, or `emailed: false` with `email_error`
  (the user is saved either way). Errors: `email_invalid`, `email_required`, `smtp_not_configured`.
- `DELETE /api/users/:id`

## Notifications (superadmin)
- `GET /api/notifications` → `Notification[]`
- `POST /api/notifications` / `PUT /api/notifications/:id` `NotificationInput`
- `DELETE /api/notifications/:id`
- `POST /api/notifications/test` `NotificationInput` → `{}` or `{error}` (sends a test message)

```ts
type NotificationInput = {
  name: string; kind: "telegram"|"smtp"|"webhook";
  is_default: boolean;   // auto-attach to newly created monitors
  apply_existing?: boolean; // on save, attach to all existing monitors
  config: TelegramCfg | SmtpCfg | WebhookCfg;
}
type TelegramCfg = { bot_token: string; chat_id: string }
type SmtpCfg = { host: string; port: number; security: "starttls"|"tls"|"none";
                 username?: string; password?: string; from: string; to: string }
type WebhookCfg = { url: string; format: "json"|"discord"|"slack" }
type Notification = NotificationInput & { id: number }
```

## Branding (white-label)
The product name and logo are configurable. The server also injects them into `index.html`
(`<title>`, favicon and `window.__OBSERVI_BRAND__`) so there is no flash of the default brand.
- `GET /api/branding` (public) → `{name, logo}`; `logo` is a URL (with a `?v=` cache buster) or `null`
- `PUT /api/branding` (superadmin) `{name}` (1–40 chars) → `{name, logo}`
- `GET /api/branding/logo` (public) → the image
- `PUT /api/branding/logo` (superadmin) raw image body with its `Content-Type`
  (png, jpeg, webp, gif or svg+xml; max 512 KB) → `{name, logo}`
- `DELETE /api/branding/logo` (superadmin) → `{name, logo}`

## Updates
- `GET /api/version` (public) → `{version}`
- `GET /api/update` (superadmin) → `{current, latest, available, release_url, published_at, notes, checked_at,
  auto_update, mode: "systemd"|"docker"|"manual", can_apply, state: "idle"|"checking"|"updating"|"error",
  error, last_result: {ok, version, error, at}|null}`
- `POST /api/update/check` (superadmin) — check GitHub now
- `POST /api/update/apply` (superadmin) — install the latest release (systemd installs only;
  errors `update_not_supported`, `no_update`, `update_in_progress`)
- `PUT /api/update/settings` (superadmin) `{auto_update}`

## Maintenance and mute windows
A `maintenance` window marks monitors as under maintenance (status `"maintenance"`, heartbeat `s = 4`, no down/up alerts,
excluded from uptime). A `mute` window keeps status and uptime but holds back down/up notifications.
Monitor summaries carry `maintenance: {id, kind, name, until} | null`.
- `GET /api/maintenance` (superadmin) → `{items: Window[]}`;
  `Window = {id, name, kind, start_at, end_at, recur: {days: 0..6[], start_min, duration_min, tz_offset_min} | null, all, monitor_ids, group_ids, active, next_start, created_by}`
- `POST /api/maintenance`, `PUT /api/maintenance/:id` `{name, kind?, start_at?, end_at?, recur?, all?, monitor_ids?, group_ids?}`;
  `DELETE /api/maintenance/:id`; `POST /api/maintenance/:id/end` (end the current occurrence / cancel a scheduled one-off).
  Errors: `name_required`, `maintenance_time_invalid`, `maintenance_scope_required`.
- Quick actions: `POST /api/monitors/bulk` with action `maintenance` / `mute` (+ `duration_min`) or `end_maintenance`.

## Tags
- Monitors carry `tags: string[]` (send it with `POST`/`PUT /api/monitors`; max 20 per monitor, 30 characters each).
- `GET /api/tags` → `{items: [{name, count}]}`; bulk actions `tag_add` / `tag_remove` with `tag`.

## Audit log (superadmin)
- `GET /api/audit?limit=50&before=<id>&action=<prefix>&user=<text>` → `{items: Entry[], next_before}`;
  `Entry = {id, t, user_id, username, action, target_type, target_id, target_name, ip, details}`.
  Actions: `auth.login|login_failed|login_blocked|logout|password_changed|profile_updated`, `user.*`, `monitor.create|update|delete|pause|resume|bulk`,
  `group.*`, `notification.*`, `maintenance.create|update|delete|end`, `settings.branding`, `update.apply|auto`, `telegram.mute|maintenance`.
  Kept for one year.

## Telegram
Down alerts sent to a Telegram channel carry buttons (mute 1 h / 24 h, maintenance 1 h). The chats configured as channels also
answer `/status`, `/down`, `/ssl` and `/help` for the monitors attached to them. Observi long-polls the Bot API, so nothing needs
to be exposed publicly.

## Domain expiry
Registration expiry of each monitored domain is looked up server-side (RDAP, falling back to WHOIS; some extensions such as
`.eu` do not publish it) and checked every 12–24 h. Monitor summaries carry
`domain: {name, expires_at, days_left, status: "ok"|"expiring"|"expired"|"unknown", registrar, checked_at, error} | null`
(`expiring` = 30 days or less). Warnings go out at 60, 30, 14, 7 and 1 days, on expiry and on renewal.
- `GET /api/domains` → `{items: [{name, expires_at, days_left, status, registrar, checked_at, error, monitor_ids}]}`
- `POST /api/domains/check` (superadmin) — force a fresh lookup of all domains.

## Reports
- `GET /api/reports/summary?days=7` (1–365) → `{from, to, uptime, incidents, downtime_ms, avg_latency, monitors: [{id, name, group_name, uptime, incidents, downtime_ms, avg_latency}]}`
  (maintenance and paused time is excluded; regular users only see their monitors).
- `GET|PUT /api/reports/settings` (superadmin) `{weekly: {enabled, day: 0..6}, monthly: {enabled, day: 1..28}, hour: 0..23, tz_offset_min}`
  — scheduled digests sent to the notification channels that opted in (`digest: true`), covering the monitors attached to each channel.
- `POST /api/reports/send` (superadmin) `{period: "weekly"|"monthly"}` → `{sent}` — send now.

## Security
- `GET /api/auth/security` → `{two_factor: {enabled, recovery_remaining}, passkeys, tokens, sessions}`
- **Sessions:** `GET /api/auth/sessions` → `{items: [{id, current, created_at, last_seen_at, ip, device, method}]}`;
  `DELETE /api/auth/sessions/:id`; `POST /api/auth/sessions/revoke-others` → `{revoked}`
- **Two-factor (TOTP):** `POST /api/auth/2fa/setup` → `{secret, otpauth_url, qr_svg}`; `POST /api/auth/2fa/enable` `{code}` →
  `{recovery_codes: string[10]}` (shown once); `POST /api/auth/2fa/disable` `{password, code}`;
  `POST /api/auth/2fa/recovery-codes` `{password, code}` → new codes. Errors: `invalid_code`, `current_password_wrong`,
  `two_factor_not_setup`, `two_factor_already_enabled`, `two_factor_not_enabled`, `challenge_expired`.
- **Passkeys (WebAuthn, ES256, user verification required):** `GET /api/auth/passkeys` → `{items: [{id, name, created_at, last_used_at}]}`,
  `DELETE /api/auth/passkeys/:id`; register: `POST /api/auth/passkeys/options` → `{challenge_id, publicKey}` (pass `publicKey` to
  `navigator.credentials.create` after decoding the base64url fields `challenge`, `user.id`, `excludeCredentials[].id`), then
  `POST /api/auth/passkeys/register` `{challenge_id, name?, credential: {id, rawId, response: {clientDataJSON, attestationObject}}}`
  (all binary fields base64url). Sign in: `POST /api/auth/passkey/options` `{username?}` (public) → `{challenge_id, publicKey}`, then
  `POST /api/auth/passkey/login` `{challenge_id, credential: {id, rawId, response: {clientDataJSON, authenticatorData, signature, userHandle}}}`
  → `User` + cookie. Errors: `passkey_invalid`, `passkey_unsupported`, `passkey_exists`, `challenge_expired`.
  Set `OBSERVI_PUBLIC_URL` (e.g. `https://status.example.com`) to pin the relying-party id and origin behind proxies.
- **Password reset (admin-issued links):** `POST /api/users/:id/reset-link` `{hours?}` → `{token, path, expires_at, username}`
  (superadmin); public `GET /api/auth/reset/:token` → `{valid, name}`; `POST /api/auth/reset` `{token, password}` (single use, signs the
  user out everywhere). Errors: `reset_link_invalid`, `password_too_short`.
- **Admin tools:** `POST /api/users/:id/sessions/revoke`, `POST /api/users/:id/security/reset` (removes two-factor, passkeys and
  sessions of a user who lost their device). `GET /api/users` items also carry `two_factor`, `passkeys` and `last_seen_at`.

## API tokens
Create tokens for scripts and integrations; they act with the permissions of the user who created them.
- `GET /api/tokens` → `{items: [{id, name, prefix, scope: "read"|"write", created_at, last_used_at, expires_at}]}`
- `POST /api/tokens` `{name, scope?: "read"|"write", expires_days?}` → `{token, item}` — the token (`obs_…`) is shown only once
- `DELETE /api/tokens/:id`
- Use it with `Authorization: Bearer obs_…`; read-only tokens are rejected for anything but GET/HEAD with `token_read_only`.

```bash
curl -H "Authorization: Bearer obs_…" https://status.example.com/api/monitors
```

## Group feeds
A feed token (`obsf_…`) is bound to one group and can only read that group, so another site can show its status without a login.
- `GET /api/feeds` (superadmin) → list of `{id, name, group_id, group_name, prefix, created_at, last_used_at}`
- `POST /api/feeds` `{name, group_id}` (superadmin) → `{id, token}` — the token is shown only once
- `DELETE /api/feeds/:id` (superadmin)
- CLI, without a login: `observi feed-add <group> <name>` prints a new token
- `GET /api/feed` with `Authorization: Bearer obsf_…` → `{group, generated_at, summary: {total, up, down, pending, paused, maintenance, avg_uptime_24h}, monitors: [...], incidents: [...]}`. Monitors carry status, latency, 24h uptime, certificate/domain expiry and recent beats; hostnames, ports and tags are left out.

## Dashboard overview
- `GET /api/overview/heatmap?range=24h|7d|30d` → `{range, from, to, bucket_ms, buckets, items: [{id, name, group_name, uptime, cells}]}`.
  `cells` has one character per time bucket (oldest first): `u` up, `w` partly down, `d` down (half or more of the checks failed),
  `m` maintenance, `p` pending, `x` paused, `-` no data. Buckets: 96 × 15 min, 84 × 2 h and 90 × 8 h. Regular users only get their monitors.
  Cached on the server for 60 seconds.
- `GET /api/auth/preferences` → `{preferences: object}`; `PUT /api/auth/preferences` `{preferences: object}` (max 16 KB) — free-form
  per-user settings, used for the dashboard layout.


## First-run setup (public, only while the database has no users)
- `GET /api/setup/status` → `{needed}`
- `POST /api/setup` `{code, username, name, password, app_name?}` — `code` is the one-time setup code printed in the server log
  (`Setup code: …`). Creates the superadmin, optionally sets the app name and signs in (session cookie).
  Errors: `setup_code_invalid`, `setup_done`, `username_invalid`, `name_required`, `password_too_short`.
