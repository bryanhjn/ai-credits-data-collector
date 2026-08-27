# Copilot Usage Collector (Local)

Collect GitHub Copilot AI credits usage from your logged-in browser session cookie and save snapshots locally as JSON Lines.

## What this does

- Calls: `https://github.com/github-copilot/chat/entitlement`
- Auth: Cookie header from your browser (manual copy for v1)
- Output: append-only JSONL file, one record per poll
- Mode:
  - one-shot: collect once and exit
  - daemon: collect every N minutes (default 15)

## Prerequisites

- Windows with Node.js installed (Node 18+ recommended; tested with Node 22)

## Setup

1. Create `.env` from `.env.example`.
2. Fill `COOKIE` with the full cookie header value from the request you already captured.
3. Keep `.env` local only (already ignored by `.gitignore`).

Example `.env`:

```env
COOKIE=logged_in=yes; user_session=...; __Host-user_session_same_site=...
POLL_INTERVAL_MINUTES=15
OUTPUT_PATH=./data/copilot-usage.jsonl
REQUEST_TIMEOUT_MS=10000
RETRY_COUNT=10
RETRY_DELAY_MS=1200
CLOUD_FUNCTION_URL=
CLOUD_FUNCTION_TOKEN=
```

## Run

One-shot:

```powershell
node src/index.js --once
```

One-click (double click on Windows):

- `run-once.cmd` -> collect once and exit
- `start-collector.cmd` -> start scheduled polling (default every 15 minutes)

Scheduled polling:

```powershell
node src/index.js
```

Stop daemon with `Ctrl + C`.

## Output schema (per line)

Each JSONL line is saved as a daily usage record:

- `_id`: date string (`YYYY-MM-DD`)
- `date`: same as `_id`
- `year`, `month`, `day`: numeric date parts in Asia/Shanghai
- `usedCredits`: current used premium credits
- `queriedAt`: query time in `YYYY-MM-DDTHH:mm:ss+08:00`

## CloudBase daily record upload

Set `CLOUD_FUNCTION_URL` to the deployed `copilot-usage-save-event` gateway URL. Each collection cycle sends only the current record, formatted as `{ _id, date, year, month, day, usedCredits, queriedAt }`. The event function uses `_id` (`YYYY-MM-DD`) with `doc(_id).set(...)`, so a later upload for the same date replaces the earlier document.

Before uploading to CloudBase, the collector compares the current `usedCredits` with the previous value from the local JSONL history. If unchanged, it skips the CloudBase upload and prints a skip log. Local JSONL is still appended on every cycle. This reduces unnecessary CloudBase writes without reading CloudBase database data.

`HTTP_PROXY` and `HTTPS_PROXY` apply only to the GitHub entitlement request. The CloudBase function request is always made without a proxy. Set the same non-empty `CLOUD_FUNCTION_TOKEN` locally and as the cloud function environment variable before allowing public HTTP access.

## Troubleshooting

- `Missing COOKIE`:
  - Add valid `COOKIE` in `.env`.
- `HTTP 401/403`:
  - Cookie expired or incomplete. Re-copy from browser request headers.
- `HTTP 429` or `5xx`:
  - Collector retries automatically (up to 10 total attempts by default).
  - Every failed attempt is printed in the terminal with attempt index and retry delay.
- `304 Not Modified`:
  - This script does not send `If-None-Match`; if still seen, clear proxy/cache behavior.

## Security notes

- Cookie grants account access. Keep `.env` private.
- Do not commit `.env` or output files containing sensitive metadata.

## Next phase (optional)

- Upgrade auth from manual Cookie to browser session reuse (Playwright persistent context) to reduce manual refresh.
