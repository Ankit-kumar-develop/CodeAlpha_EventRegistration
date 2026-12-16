# EventFlow

**Discover. Register. Connect.**

Campus event registration system by **Ankit Kumar** for the **CodeAlpha Backend Development Internship, Task 2**.

EventFlow lets students find campus activities, reserve seats and manage their registrations. Administrators maintain the schedule, see available capacity and review registrations. Both interfaces share the same Express server and SQLite database.

![EventFlow Explore page with the four optional campus events](docs/explore.png)

The screenshot shows an isolated demonstration run. A new database is empty until you create or seed events.

## Features

- **Explore** uses server-side search, category and status filters, pagination and live database counts at request time. Full, ended and cancelled events are marked.
- **Sign up and log in** include password visibility controls, signup confirmation and a return to the selected event. Login persists across reloads until the session expires or is revoked.
- **Event details and My registrations** show local event times, venue, remaining seats and personal registration history. Students can cancel with confirmation and register again if eligible.
- **Admin dashboard** shows event totals, current capacity, availability and registration counts. Administrators can create, edit or cancel events and view individual event rosters.
- **Responsive navigation** supports keyboards, light and dark themes, reduced motion, accessible dialogs and feedback for empty results or failed requests.

## Technology

| Layer | Implementation |
| --- | --- |
| Browser | HTML5, CSS3, vanilla JavaScript ES modules, Fetch API |
| Server | Node.js 24, CommonJS, Express 5, built-in crypto |
| Storage | Built-in `node:sqlite` DatabaseSync, strict tables and prepared statements |
| Testing | `node:test`, strict assertions and loopback HTTP servers |
| Assets | Original local SVG artwork and DM Sans under the [SIL Open Font License](public/assets/dm-sans-license.txt) |

Express is the only direct npm dependency. The browser requires no build process, CDN or external image service.

## Run on Windows

Use Node.js v24.21.0 with npm. No separate database service is required. From the repository root in PowerShell, run the following commands. Use `npm.cmd` in place of `npm` if PowerShell blocks npm.ps1.

```powershell
npm ci
Copy-Item .env.example .env
npm run create-admin
npm run seed
npm start
```

Copy the example only for a new setup. The file is optional and the defaults work without it. Node may print a notice when the file is absent. Both CLI steps are optional. Opening the database for the first time creates the directory, tables and indexes. Starting the server never inserts demonstration records.

Open **[http://127.0.0.1:3001](http://127.0.0.1:3001)** in a modern browser. Use the Express URL so the frontend and API share the same origin. Opening `public/index.html` directly will not work.

In a second PowerShell terminal, verify the server.

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/health
Invoke-RestMethod 'http://127.0.0.1:3001/api/events?category=Workshop&limit=5'
```

| Command | Purpose |
| --- | --- |
| `npm start` | Start the HTTP API. Use Ctrl+C to stop it. |
| `npm run dev` | Restart on code changes with Node's watch mode. |
| `npm test` | Run the isolated test suite with `node --test`. |
| `npm run create-admin` | Create the first administrator interactively. |
| `npm run seed` | Insert missing demonstration events. |
| `npm audit` | Check installed dependency metadata against reported advisories. |

### Configuration

The server and both CLI commands use the same settings. Process environment values take precedence over the local `.env` file.

| Variable | Default | Meaning |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Bind address. Keep the loopback default for local use. |
| `PORT` | `3001` | TCP port from 1 to 65535. |
| `DATABASE_PATH` | `data/eventflow.sqlite` | File path, relative to the project root or absolute. |
| `SESSION_TTL_SECONDS` | `28800` | Absolute session lifetime in seconds, from 1 to 2592000. |
| `COOKIE_SECURE` | `false` | Set to `true` when a local HTTPS proxy terminates TLS and preserves the original Host header. The Node listener itself uses HTTP. |

### First administrator and sample events

Run `npm run create-admin` in an interactive terminal. Enter a name, unused email and a unique password of 12–128 characters. Password entry and confirmation are hidden. The script refuses to create a second admin or promote an existing account. Use the regular login route with the new credentials. Public signup always creates a participant.

Run `npm run seed` to add a hackathon, seminar, workshop and cultural event 7, 10, 14 and 21 days from the local run date. Each sample has a unique internal key. Repeating the command skips existing samples, preserving edits, dates and cancellations. It creates no users, registrations or analytics records. The samples can be added before creating an admin.

### Demonstration walkthrough

1. Open Explore and filter the seeded events. Open an event, select **Log in to register**, then **Sign up** with a new participant email.
2. Register and check the change in available seats. In **My registrations**, cancel the booking and open the event again to re-register.
3. Log out and log in with the administrator created in the terminal. Check the roster for that event and compare the dashboard counts.
4. Create a future event with one seat. Edit the venue. Use a private browser window to sign in as the participant and reserve the last seat.
5. Reload the dashboard, review participants and cancel the event. Refresh the participant view to see the cancellation history.

## HTTP API

Base URL is `http://127.0.0.1:3001/api`. Send JSON objects using `Content-Type: application/json` for requests with data. The body limit is 16 KiB. Omit the body on actions without fields. All IDs are positive integers. Unexpected input fields are rejected.

Login sets the `eventflow_session` cookie and returns `{ user, csrfToken }`. Keep the cookie in the client's cookie jar. Send the returned token in the `X-CSRF-Token` header for **every signed-in POST, PATCH and DELETE**. Retrieve the current token again with `GET /auth/me`. Logging in again replaces the presented session and changes the token. Signup and login are public JSON requests and do not require an existing token.

| Method | Path relative to /api | Access | Success |
| --- | --- | --- | --- |
| GET | `/health` | Public | 200, database check and `{ "status": "ok" }` |
| POST | `/auth/register` | Public | 201, `{ user }`. Log in separately. |
| POST | `/auth/login` | Public | 200, cookie, user and CSRF token |
| POST | `/auth/logout` | Signed in | 204, revoked session and cleared cookie |
| GET | `/auth/me` | Signed in | 200, user and CSRF token |
| GET | `/events` | Public | 200, `{ events, pagination, categories }` |
| GET | `/events/:id` | Public | 200, `{ event }` |
| POST | `/events/:id/register` | Participant | 201, `{ registration }` |
| GET | `/registrations/me` | Participant | 200, own registrations and event information |
| DELETE | `/registrations/:id` | Participant | 200, cancelled registration. Use the registration ID. |
| POST | `/admin/events` | Admin | 201, created event and Location header |
| PATCH | `/admin/events/:id` | Admin | 200, edited event |
| PATCH | `/admin/events/:id/cancel` | Admin | 200, cancelled event |
| GET | `/admin/events/:id/registrations` | Admin | 200, registrations with names and emails |
| GET | `/admin/stats` | Admin | 200, `{ stats, inventory }` with account, event, registration and seat counts |

### Request fields

- Signup takes `name` (1–100 characters), `email` (up to 254 characters) and `password` (12–128 characters, not blank). Email is trimmed and lowercased. Login takes `email` and `password`. Never put a password in a URL.
- Event listings accept optional `search` (literal text in title, description or venue), `category` (exact category), `status` (open, full, ended or cancelled), `page` (1–1000000, default 1) and `limit` (1–100, default 10). SQLite case folding here covers ASCII. Results include past and cancelled events by default, ordered by start time then ID. Pagination returns `page`, `limit` and the total number of matching events. The separate `categories` list covers the complete catalogue.
- `stats` returns `participants`, `total_events`, `cancelled_events`, `active_registrations` and `cancelled_registrations`. The `inventory` fields `active_events`, `capacity` and `available` cover scheduled events whose end time has not passed, including full events. Past and cancelled events contribute no available seats.
- For event creation provide all seven fields below. A PATCH accepts a nonempty subset. The API validates the resulting event, including unchanged fields. Text must be nonblank. Maximum lengths are 160 for title, 4000 for description, 60 for category and 200 for venue.
- Use ISO timestamps with a time zone, either `Z` or a numeric offset. The end must be after the start. Capacity must be a positive integer and cannot fall below active registrations. Only the cancellation route changes event status.

```json
{
  "title": "Student Open Source Workshop",
  "description": "Practice reviewing a pull request in pairs.",
  "category": "Workshop",
  "venue": "Computer Lab 2",
  "starts_at": "2030-09-15T10:00:00+05:30",
  "ends_at": "2030-09-15T12:00:00+05:30",
  "capacity": 30
}
```

### Try a participant session in PowerShell

Use a new email for signup. Choose a future scheduled event from the listing. Skip the signup line for an existing participant. The password prompt keeps the password out of command history. The HTTP request contains the password, so keep this example on loopback.

```powershell
$api = 'http://127.0.0.1:3001/api'
$email = Read-Host 'Email'
$secret = Read-Host 'Password' -AsSecureString
$login = [PSCredential]::new($email, $secret)
$body = @{email=$email; password=$login.GetNetworkCredential().Password}
$signup = $body + @{name='Campus Student'}
Invoke-RestMethod "$api/auth/register" -Method Post -ContentType application/json -Body ($signup | ConvertTo-Json)
$auth = Invoke-RestMethod "$api/auth/login" -Method Post -ContentType application/json -Body ($body | ConvertTo-Json) -SessionVariable jar
Remove-Variable body, signup, login, secret
$headers = @{'X-CSRF-Token'=$auth.csrfToken}
(Invoke-RestMethod "$api/events").events
$eventId = Read-Host 'Event ID'
$join = Invoke-RestMethod "$api/events/$eventId/register" -Method Post -WebSession $jar -Headers $headers
Invoke-RestMethod "$api/registrations/me" -WebSession $jar
$id = $join.registration.id
Invoke-RestMethod "$api/registrations/$id" -Method Delete -WebSession $jar -Headers $headers
Invoke-RestMethod "$api/auth/logout" -Method Post -WebSession $jar -Headers $headers
```

Errors have the form `{ "error": "message" }`. Expect 400 for invalid data, 401 for invalid credentials or an absent/expired session, 403 for role, origin or CSRF failures, 404 for missing or other users' registrations and 409 for conflicts such as duplicate bookings, full events or invalid state changes. Other responses include 413 for oversized bodies, 415 for unsupported content, 429 with `Retry-After` for throttling, 503 for a busy database and 500 for unexpected failures.

## Architecture

- `public/index.html` is the entry point. The browser uses hash routes, such as `/#events/1` and `/#admin`. `public/js/app.js` selects screens and restores sessions. `api.js` centralizes same-origin requests and CSRF handling. The remaining modules implement the catalogue, account screens, participant actions and dashboard. Shared styles and illustrations live in `public/css/` and `public/assets/`.
- `server.js` loads configuration, opens SQLite and owns the listener. `src/app.js` builds Express around an explicitly supplied connection, allowing independent test servers.
- `src/routes/api.js` associates each path with access checks and a controller. `src/middleware/` handles cookies, roles, CSRF, throttling, request checks and error responses.
- `src/controllers/` translates requests and results. `src/services/` holds SQL and business rules for accounts, sessions, events and registrations.
- `src/config/` contains settings, connection setup and the schema. `src/utils/` contains validation, password hashing and application errors. `scripts/` provides the local CLI tools.

### SQLite model

The schema in [schema.sql](src/config/schema.sql) uses strict tables and enables foreign keys on every connection. Event and registration dates are UTC ISO strings. All relationships use integer IDs except the session primary key.

| Table | Columns and relationships |
| --- | --- |
| `users` | `id`, `name`, unique `email`, `password_hash`, `role` (participant or admin), `created_at`. One user can have multiple sessions and registrations. |
| `events` | `id`, `title`, `description`, `category`, `venue`, `starts_at`, `ends_at`, `capacity`, `status` (scheduled or cancelled), `created_by` → users, `created_at`, `updated_at`, unique optional `seed_key`. Only samples can omit the creator. |
| `registrations` | `id`, `user_id` → users, `event_id` → events, `status` (active or cancelled), `registered_at`, `cancelled_at`. A unique user/event pair implements the many-to-many relationship. |
| `sessions` | `token_hash` primary key, `user_id` → users, `expires_at` in Unix milliseconds. Deleting a user cascades to their sessions. |

Registration and capacity edits use synchronous `BEGIN IMMEDIATE` transactions. Each writer takes the SQLite write lock before checking capacity. The API calculates `remaining_seats` as capacity minus active registrations. A positive count alone does not guarantee eligibility. Registration closes at `ends_at` or on cancellation. Events already in progress accept registrations until the end.

Participant cancellation frees a seat. Re-registration reuses the row and replaces its previous timestamps. Event cancellation closes the event, marks active registrations cancelled and retains all rows, including earlier cancellations. Cancelled events cannot be edited. Stats count current rows, so an active registration for a past event still counts. No attendance or historical activity totals are inferred.

## Security and scope

- Express serves static files only from `public/`. A same-origin Content Security Policy blocks inline scripts, embedding and untrusted sources. Responses also include no-sniff, referrer and permissions policies. Browser code renders data as text and keeps the CSRF token in memory. Only the theme preference goes into local storage.
- Passwords use asynchronous `crypto.scrypt` with a random 16-byte salt per password, a versioned encoding and timing-safe comparison. The work factors are N=32768, r=8 and p=3, following the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt).
- A random 32-byte session token travels in an HttpOnly, SameSite=Strict cookie. SQLite stores its SHA-256 digest. Authenticated requests check expiry and load the current user and role from SQLite. Logout deletes the session. Login removes expired sessions and rotates any supplied session.
- An HMAC derived from the session token supplies the CSRF token. Writes check the Origin header when provided and reject cross-site Fetch Metadata. Signed-in writes also require the session-bound header, following [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html). No cross-origin access is enabled.
- SQL values are bound in prepared statements. Validation rejects unknown fields. Errors omit stack traces and database details. Local environment files and database files are ignored by Git. Protect the database directory with local OS permissions.
### Known limitations

- This project is intended for local use. Rate limits are per process and source IP, with 10 login attempts and 20 signups per 15 minutes, including successes. Restarting resets the limits. A proxy can cause clients to share one IP.
- Availability is refreshed on requests and after changes. Other users’ changes are visible on reload or navigation. The server checks capacity again on every registration.
- The editor uses the browser's time zone and minute-level inputs. Unchanged dates retain their original precision. For repeated local times during a daylight saving change, use the API with an explicit offset to select a specific occurrence.
- Synchronous SQLite can block the Node event loop. This release uses the original four-table schema and requires no migration. Automatic upgrades from unrelated schemas, public deployment, TLS termination, distributed rate limits and password recovery are outside scope.

## Testing

```powershell
npm test
npm audit
```

`npm test` uses Node's test runner, built-in fetch and actual loopback HTTP servers on ephemeral ports. Each test supplies its own in-memory database or a temporary SQLite file for restart testing. Tests do not import the server entry point or use the application database path. Coverage includes sessions, permissions, CSRF, validation, listing, simultaneous registrations, seat release, cancellation history, constraints, rollback and persistence.

The frontend integration tests check static resources, security headers, private file isolation, filters, dashboard counts and the browser cookie/CSRF contract. For browser QA, follow the demonstration walkthrough in both themes at desktop and mobile widths. Check keyboard focus, Escape in confirmation dialogs, empty search results and the full-event state. Browser automation is separate from `npm test`.
