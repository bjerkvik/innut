# Innut — Personal Flexitime Clock — Design Spec

- **Date:** 2026-06-21
- **Status:** Approved (pending spec review)
- **App name:** Innut (styled `inn·ut`)
- **Repo/folder:** `innut` at `C:\Users\Trym\Documents\Projects\innut`

## 1. Overview

Innut is a tiny, personal web app that replaces the old **WinTid** clock-in/out tool.
The user clocks in and out at work via one big button on their phone, the app computes
net worked hours per day (subtracting a lunch break) as an exact 2-decimal number, and
the user types that number into **xledger** manually.

It is a **local-first** static web app — no framework, no build step, no dependencies —
installed to an Android phone's home screen, with all data mirrored to a **private GitHub
Gist** for durability and restore.

## 2. Goals

- One big toggle button: clock in / clock out, exactly like WinTid.
- Works on an Android phone (Chrome), installable to the home screen, works offline.
- Supports **multiple clock-in/out sessions per day** that sum into a daily total.
- Subtracts **one lunch break per day** (not per session) from the daily total.
- Outputs **net worked hours as exact 2-decimal hours** (e.g. `7.67`) with one-tap copy.
- Shows an informational **daily flex ±** against the 7.5h norm.
- Lets the user **review history and edit/correct** any day's times and lunch.
- Data is **durable** — survives clearing browser data — via GitHub Gist sync.

## 3. Non-goals (out of scope for v1)

- Direct integration with xledger (manual typing remains).
- Running/cumulative flex balance, carryover, or year-reset logic (xledger/MinTid owns this).
- A Norwegian public-holiday calendar (holidays handled manually via per-day lunch override).
- Cross-device sync is *supported* by the storage design but the primary device is one Android phone.
- Accounts / multi-user. This is single-user.

## 4. Context: employer flexitime rules (from fleksitidsreglement)

These rules informed the calculation defaults. The app does **not** enforce policy; it only
produces the net daily hours the user types into xledger.

- **Ordinary workday** is 07:40–15:30 = 7h50m clock time, **including 20 min lunch (spisetid)**.
  Net counted work for a full day is therefore **7.5 hours (7h30m)**.
- The **20-minute lunch is defined only as part of the ordinary weekday.** Weekends/holidays
  have no ordinary workday, so there is no mandated lunch deduction then.
- Flex window 06:00–21:00; core time 09:00–14:30. (Informational only — the app records real
  clock times and does not police these.)
- Plus/minus balance limits (max +45h / −20h, periodic carryover) are tracked by xledger/MinTid,
  not by this app.

## 5. Calculation logic (pure, unit-tested)

All in `calc.js` as pure functions.

- **Day grouping:** a "day" is the local calendar date of a session's `start` (`YYYY-MM-DD`).
- **Session duration:** `end − start` in minutes. Overnight sessions are not supported
  (the flex window ends 21:00); `end` must be ≥ `start` on the same date.
- **Day gross:** sum of all session durations for that date.
- **Lunch deduction (minutes):** `lunchOverride[date]` if present, else the default:
  - **Weekday (Mon–Fri): 20 min**
  - **Weekend (Sat–Sun): 0 min**
  - (Holidays are not auto-detected; user sets the override to 0 manually.)
- **Day net minutes:** `max(0, gross − lunch)` — clamped so a short day never goes negative.
- **Net hours (decimal):** `round(dayNetMinutes / 60, 2)`, half-up rounding, displayed with
  exactly 2 decimals (e.g. `7.67`, `7.50`).
- **Daily norm:** **7.5h on weekdays, 0h on weekends.**
- **Daily flex:** `netHours − norm` (so all weekend work shows as positive flex). Informational.

### Worked example
Sessions on a Tuesday: 07:40–12:00 and 12:30–15:30 → gross = 4h20m + 3h00m = 7h20m = 440 min.
Lunch default (weekday) = 20 min → net = 420 min = `7.00`. Flex = 7.00 − 7.50 = `−0.50`.

## 6. Data model

Stored in `localStorage` (working copy) and mirrored to the Gist (durable copy) as one JSON doc.

```json
{
  "version": 1,
  "updatedAt": "ISO-8601 timestamp",
  "sessions": [
    { "id": "uuid", "date": "YYYY-MM-DD", "start": "HH:MM", "end": "HH:MM|null", "updatedAt": "ISO" }
  ],
  "lunchOverrides": { "YYYY-MM-DD": { "minutes": 0, "updatedAt": "ISO" } },
  "deleted": { "sessionId": "ISO tombstone timestamp" }
}
```

- Times are **local wall-clock** strings (`HH:MM`) — immune to timezone/DST issues and trivial to edit.
- `end: null` means a currently-open (clocked-in) session. **Only one open session at a time.**
- Per-item `updatedAt` and the `deleted` tombstone map exist to support safe merge across devices.

## 7. Storage & sync architecture (local-first + GitHub Gist)

- **Working copy:** `localStorage`. Drives all UI. App is fully functional offline with no token.
- **Durable copy:** a **private GitHub Gist** containing one JSON file (the data model above).
- **Auth:** a GitHub **classic personal access token scoped to `gist` only**, pasted into the app
  once and stored in `localStorage`. The token is the restore key — the user is told to save it in
  a password manager, because clearing browser data erases the token (but not the Gist data).
- **Gist provisioning:** on first push, if no gist id is stored the app **creates a private gist**
  automatically and saves its `gistId` in `localStorage` (app config, alongside the token). On a new
  device, the app discovers the existing gist by listing the token's gists and matching the data
  filename, so restore needs only the token.
- **Sync flow:**
  - *On app open:* if a token exists and online → fetch Gist, **merge** with local, render.
    Offline or no token → use local only.
  - *On every change (and immediately on clock in/out):* write local, then **debounced push**
    (~2s) to the Gist.
  - *After a browser wipe / new device:* paste token → app fetches Gist → data restored.
- **Sync status indicator:** small text state — `Synced` / `Syncing…` / `Offline` / `Error`.
  Failed pushes set a dirty flag and retry on the next change or app open.
- **Conflict resolution (pure, unit-tested, in `merge.js`):** merge two data docs by:
  - Sessions/overrides: union by `id`/`date`; on collision keep the item with the later `updatedAt`.
  - Deletions: an id in `deleted` removes that session unless a newer `updatedAt` resurrects it.
  - Result `updatedAt` = max of inputs. This prevents one device silently clobbering another.

## 8. UI / screens (single scrolling page)

- **Top — Today**
  - Large status: `Clocked OUT`, or `Clocked IN since HH:MM` with a live running timer.
  - One large toggle **button**: "Clock In" when out, "Clock Out" when in.
  - Today's session list (each `HH:MM–HH:MM`, open session shows `HH:MM–…`).
  - Today's lunch (shows default, editable).
  - **Net hours** displayed large, with a **Copy** button (copies e.g. `7.67`).
  - **Daily flex ±**.
  - Sync status line.
- **Middle — History**
  - List of past days: date, weekday, net hours, flex.
  - Tap a day to expand and **edit**: change any clock-in/out time, add a missing session,
    delete a session, override that day's lunch. (This is how a forgotten clock-out or mis-tap
    is corrected.)
- **Bottom — Backup & Setup**
  - GitHub token field + "Restore from GitHub" action.
  - **Export** (download full JSON) and **Import** (restore from file) as an offline safety net.

## 9. PWA / offline

- `manifest.webmanifest` (name, icons, standalone display) for Add-to-Home-Screen install on Chrome/Android.
- `sw.js` minimal service worker caching the app shell so it launches and works offline.
- `localStorage` provides offline data; Gist sync resumes when back online.

## 10. File structure (served from GitHub Pages repo root)

```
index.html             UI + CSS + app wiring (inline)
calc.js                pure calculation functions
merge.js               pure sync-merge / conflict resolution
sync.js                GitHub Gist read/push (uses token)
sw.js                  minimal service worker (offline shell)
manifest.webmanifest   PWA manifest
icon-192.png           home-screen icon
icon-512.png           home-screen / splash icon
calc.test.js           node --test, no npm deps
merge.test.js          node --test, no npm deps
README.md              setup: create repo, enable Pages, create gist token, install on phone
```

- HTML/CSS/app-glue inline in `index.html` keeps it "self-contained" in spirit (no framework, no build).
- Pure logic (`calc.js`, `merge.js`) is separated specifically so it can be unit-tested.

## 11. Testing strategy

- **Unit tests (`node --test`, zero dependencies):**
  - `calc.test.js`: session durations, multi-session day totals, weekday-vs-weekend lunch default,
    per-day override, negative clamping, 2-decimal half-up rounding, daily flex (incl. weekend norm 0).
  - `merge.test.js`: union by id, latest-`updatedAt`-wins, tombstone deletes, resurrection,
    result timestamp.
- **Manual verification on the phone:** install flow, big-button clock in/out, live timer,
  copy-to-clipboard, history editing, token setup, sync status, restore-after-wipe, offline launch.

## 12. Edge cases

- Clock out earlier than clock in → reject / require `end ≥ start` (no overnight sessions).
- Lunch greater than gross (very short day) → net clamped to 0.
- Forgot to clock out (open session left overnight) → user edits that day's `end` in History.
- Push fails / offline → dirty flag, retry later; UI shows `Offline`/`Error`, never loses local data.
- Token missing or invalid → app still works locally; sync section shows a clear prompt/error.
- Browser data cleared → Gist data intact; re-paste token to restore.

## 13. Setup prerequisites (one-time, guided)

1. Create a (free) GitHub account if needed.
2. Create the `innut` repo, push the app, enable **GitHub Pages** (serve from root).
3. Create a **classic PAT scoped to `gist`**; create the private gist (or let the app create it on first sync).
4. Open the Pages URL on the Android phone in Chrome → **Add to Home Screen**.
5. Paste the token into the app; save the token in a password manager.

## 14. Future / upgrade path

- Direct xledger integration.
- Running flex balance with carryover and year reset.
- Norwegian public-holiday calendar to auto-zero holiday lunch and set holiday norm.
- Cross-device use is already supported by the merge layer if desired.
