# RailHunter

Automatic train-ticket reservation on raja.ir.

Two processes:

| Part | Tech | Job |
|---|---|---|
| backend (this dir) | Go, Fiber, PostgreSQL | API, scheduler, workers, notifications |
| `browser/` | Node + TypeScript + Express + Playwright | all browser automation, HTTP API on `:3100` |

The backend never drives a browser itself; it calls the browser service
(`BROWSER_SERVICE_URL`, default `http://127.0.0.1:3100`).

## Run (local, visible browser)

```bash
# 1. browser service
cd browser
cp .env.example .env        # BROWSER_HEADLESS=false so you can solve the captcha
npm install
npx playwright install chromium
npm run build && npm start

# 2. backend (another terminal)
cp .env .env.local 2>/dev/null; go run ./cmd/server
```

Docker: `docker compose up --build` (browser runs headed on a virtual screen there; PostgreSQL data is
stored in the `postgres_data` volume).

Local runs need a PostgreSQL server; point `DATABASE_URL` at it, e.g.
`postgres://railhunter:secret@localhost:5432/railhunter?sslmode=disable`.
Existing SQLite data is not converted automatically.

## Concurrency and scheduled start

`WORKER_CONCURRENCY` (default 1) is how many targets are hunted at the same
time, whatever the number of Raja accounts. The active accounts are shared
equally: 1 account and `WORKER_CONCURRENCY=2` means two targets on that
account; 10 workers and 5 accounts means two targets per account. With fewer
workers than targets they take turns, the one that waited longest goes first;
no target is penalised or delayed. A target that reserved a ticket simply
leaves the list of hunting targets.

A target can be created with a start time ("شروع از"). It is then `SCHEDULED`
and becomes `ACTIVE` by itself when that moment comes (or at once with the
start button).

## Reservation flow

login → search → select train → passengers → green payment button →
**captcha (a person solves it in the web app)** → bank selection →
gateway link stored on the target (`PaymentURL`, status `RESERVED`).
The notification only says "reserved, please pay"; the link is on the target card.

The captcha is intentionally not automated. `OnCaptcha` in
`internal/service/execution_service` has a `TODO(sms)` marker where your SMS
system should be connected.

## Search window

Targets carry `search_from` / `search_to` (date **and** time, Tehran).
A train matches when its departure lies inside the window. Expired targets are
stopped automatically with a `TARGET_EXPIRED` notification.

## Browser service API

See the header of `browser/src/server.ts`. Optional auth via
`BROWSER_SERVICE_TOKEN` (header `X-Browser-Token`).

## Global shutdown timer

Two kinds, independent and combinable: a **one-off** shutdown time, and a
**daily window** (every day the bot is off from `daily_off_time` until
`daily_on_time`, Tehran time, may cross midnight, e.g. 23:00 → 06:00; it
switches itself on again). Admin-only (`/api/v1/bot`, page "تایمر خاموشی ربات" in the frontend). When the
time is reached the bot is off: nothing new is searched or reserved, a
`BOT_SHUTDOWN` notification is sent, and the state survives restarts. A
reservation already waiting for captcha/payment is not killed.

```bash
curl -X PUT :8080/api/v1/bot -H "Authorization: Bearer $TOKEN" -d '{"shutdown_in_minutes":120}'
curl -X PUT :8080/api/v1/bot -H "Authorization: Bearer $TOKEN" -d '{"clear":true}'
curl -X PUT :8080/api/v1/bot -H "Authorization: Bearer $TOKEN" -d '{"daily_off_time":"23:00","daily_on_time":"06:00"}'
curl -X PUT :8080/api/v1/bot -H "Authorization: Bearer $TOKEN" -d '{"clear_daily":true}'
```

## Tests

```bash
go test ./...
cd browser && npm test      # runs against mock Raja pages, no network
```


## Chrome payment handoff

The `browser/extension` directory contains the Manifest V3 extension for moving a specific reserved target's Raja session into the user's local Chrome. Configure the actual RailHunter web origin in both `manifest.json` allowlists before loading the unpacked extension. The extension does not choose a bank or submit payment.

Session state is kept in memory per browser session and then in a target-scoped, 15-minute in-memory handoff store. It is not written to `browser/tmp/raja-storage-state.json`; do not commit browser storage state, cookies, credentials, or `.env` files. The temporary handoff is removed after the extension confirms import. A backend restart clears pending handoffs.


## SMS (Melipayamak / ملی پیامک)

Set `MELIPAYAMAK_USERNAME` and `MELIPAYAMAK_PASSWORD` in `.env`; without them SMS stays off. The two texts are
sent as panel **patterns (الگو)**: create them in the Melipayamak panel and put their codes in
`MELIPAYAMAK_PATTERN_RESERVED` (`بلیت {0} به شهر {1} در تاریخ {2} ساعت {3} رزرو شد…`: origin, destination, Jalali date,
departure time) and `MELIPAYAMAK_PATTERN_CAPTCHA` (`برای مسیر {0} به شهر {1} بلیت پیدا شد و کپچا منتظر شماست…`: origin,
destination). An empty code means that text is not sent. `MELIPAYAMAK_FROM` is only needed for the admin test message.
The target owner's phone number (the user's login phone) receives a text when
a ticket is found and the **captcha is waiting** (at most one per 3 minutes per target) and when the ticket is **reserved** (pay within 10 minutes).
Admins can test the settings: `POST /api/v1/sms/test` with `{"to":"09…","text":"…"}`.

## Admin: all targets, deleting users

* `GET /api/v1/admin/targets[?user_id=]` lists every user's targets with the owner; in the web app:
  **تارگت‌های کاربران** (also a "تارگت‌ها" button per user). An admin can open, edit, pause/resume and delete any
  user's target and its passengers through the normal `/targets/:id…` routes. The payment hand-off stays owner-only.
* `DELETE /api/v1/users/:id` deletes a user with their targets, passengers and notifications. An admin
  cannot delete themselves or the last admin; a deleted user's token stops working immediately.

## Picture captcha in the web app

Raja's ArCaptcha picture challenge appears in the server's browser, where nobody can see it. The browser
service reads the instruction and the nine tiles and exposes them (`GET /sessions/:id/captcha`); the Go API
passes them to the web app (`GET /api/v1/captchas` lists targets that wait, `GET|POST /api/v1/targets/:id/captcha`
shows / answers one — owner or admin). The web app shows a dialog on any page; the person picks the tiles and
presses «تایید»; Playwright clicks the same tiles and Raja's confirm button. If Raja rejects the answer it shows
a new challenge, which is relayed again, until the captcha is accepted or `CaptchaWaitTimeout` (10 minutes) ends
(the target is then stopped with a notification). Works headless and headed; if a person solves it directly in a
visible browser window that is accepted as well.

The first admin is seeded from the constants in `internal/db/seeder/seed.go` (`adminPhone`, `adminPassword`)
only while there are no users; it can be deleted like any admin (another admin must exist) and is not
re-created on restart. Default stations come from Raja's station.json; `ExtraStations()` and `RefreshStations`
in `internal/db/seeder/stations.go` are the manual overrides.
