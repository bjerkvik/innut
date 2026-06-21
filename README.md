# Innut — personal flexitime clock

A tiny, local-first web app that replaces the old **WinTid** clock. One big **inn·ut**
button: tap to clock in, tap to clock out. It sums multiple sessions per day, subtracts a
lunch break, and shows your **net hours as an exact 2-decimal number** to type into xledger —
plus a daily **flex ±** against the 7.5 h norm.

No framework, no build step, no dependencies. Data lives in the browser (`localStorage`) and
auto-mirrors to a **private GitHub Gist** so it survives clearing browser data.

## Daily rules baked in

- A full normal weekday nets to **7.50 h** (07:40–15:30 minus the 20-min spisetid).
- **Lunch default:** 20 min on weekdays (Mon–Fri), 0 min on weekends — **editable per day**
  (set a public holiday to 0 manually).
- **Daily norm:** 7.5 h weekdays, 0 h weekends, so all weekend work shows as positive flex.
- Net hours = total worked − lunch, clamped at 0, rounded to 2 decimals.

## Run the tests

```bash
npm test          # node --test — covers calc, merge, state, and sync
```

## Local development

ES modules need to be served over HTTP (not opened as `file://`):

```bash
python -m http.server 8000
# then open http://localhost:8000
```

(Re)generate the PWA icons after changing `tools/make-icons.js`:

```bash
node tools/make-icons.js   # writes icon-192.png and icon-512.png
```

## Deploy to GitHub Pages

1. Create a GitHub repo named `innut` and push this folder to it.
2. Repo **Settings → Pages → Build and deployment → Source: Deploy from a branch**, select
   your branch and **/ (root)**, save.
3. Wait for the published URL (e.g. `https://<you>.github.io/innut/`).

## Set up durable sync (one-time)

1. GitHub → **Settings → Developer settings → Personal access tokens → Tokens (classic) →
   Generate new token**. Give it the **`gist`** scope only. Copy the token.
2. Open the app, paste the token into the **Backup & Sync** field, tap **Save**. The app
   creates a private gist named `innut-data.json` and pushes your data to it.
3. **Save the token in a password manager.** It is your restore key: if you ever clear browser
   data or switch phones, paste the token and tap **Restore from GitHub** to get everything back.

## Install on your Android phone

Open the Pages URL in **Chrome → ⋮ → Add to Home screen**. It launches full-screen like a
native app and works offline.

## Backup safety net

Besides gist sync, **Export** downloads a full `innut-backup.json`, and **Import** merges a
backup file back in (safe to import on top of existing data — entries merge by id).

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | UI + styling + app wiring (the only browser entry point) |
| `calc.js` | pure calculations (durations, lunch default, net, flex, rounding) |
| `merge.js` | pure sync-merge / conflict resolution |
| `state.js` | pure state transitions (clock in/out, edit, delete, lunch override) |
| `sync.js` | GitHub Gist read/push |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | PWA install + offline shell |
| `*.test.js` | Node test-runner unit tests (no dependencies) |
| `tools/make-icons.js` | dependency-free PNG icon generator |
