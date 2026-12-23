# Innut

A small, local-first web app that replaces the old WinTid time clock. One big button: tap it to
clock in, tap it again to clock out. It adds up every session in a day, subtracts your lunch break,
and shows the net time as an exact two-decimal number.

<p align="center">
  <img src="docs/screenshot.jpg" width="320"
       alt="Innut on a phone: one big Clock In button, today's net hours and flex, and history grouped by week" />
</p>

No framework, no build step, no dependencies. Your data lives in the browser (`localStorage`) and
mirrors to a secret (unlisted) GitHub Gist, so it survives clearing browser data or switching devices.

## The daily rules it bakes in

- A full weekday is **7.5 h** of work plus a 20-minute lunch break.
- Lunch defaults to 20 minutes on weekdays and 0 on weekends, and you can change it per day.
- The daily norm is 7.5 h on weekdays and 0 on weekends, so any weekend work shows up as positive flex.
- Net hours = time worked minus lunch, never below 0, rounded to two decimals.

## Project hours and the Xledger table

Tap **Project hours** under the clock button, pick a day, and use **+** and **−** (or tap the number to
type something like `1,5`). Whatever you do not assign goes to TIME. **Show Xledger table** gives the
whole week in Xledger's layout, ready to type in.

Projects are added once and stored with your other data, never in this repository.

## Run the tests

```bash
npm test    # node --test, covers calc, merge, state, projects, and sync
```

## Local development

```bash
python -m http.server 8000
# then open http://localhost:8000
```

To regenerate the PWA icons after editing `tools/make-icons.js`:

```bash
node tools/make-icons.js    # writes icon-192.png and icon-512.png
```

## Set up sync (one time)

1. On GitHub, open **Settings → Developer settings → Personal access tokens → Tokens (classic) →
   Generate new token**. Give it the **`gist`** scope and nothing else, then copy the token.
2. Open the app, paste the token into the **Backup & Sync** field, and tap **Save**. The app creates
   a secret gist called `innut-data.json` and pushes your data to it.
3. Save the token in a password manager. It is your restore key: if you ever clear browser data or
   move to a new phone, paste the token and tap **Restore from GitHub** to get everything back.

## Install it on an Android phone

Open the [live app](https://bjerkvik.github.io/innut/) in Chrome, then tap **⋮ → Add to Home
screen**. It launches full-screen like a native app and works offline.

## Backups

Besides gist sync, **Export** downloads a full `innut-backup.json`, and **Import** merges a backup
back in. Importing on top of existing data is safe, since entries merge by id.

## Files

| File | What it does |
| --- | --- |
| `index.html` | UI, styling, and app wiring (the only browser entry point) |
| `calc.js` | pure calculations: durations, default lunch, net, flex, rounding |
| `merge.js` | pure sync-merge and conflict resolution |
| `state.js` | pure state transitions: clock in/out, edit, delete, lunch override |
| `projects.js` | pure logic for project hours and the Xledger week table |
| `sync.js` | the GitHub Gist and the fetch, merge, upload cycle |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | PWA install and offline shell |
| `*.test.js` | unit tests for the Node test runner (no dependencies) |
| `tools/make-icons.js` | dependency-free PNG icon generator |
