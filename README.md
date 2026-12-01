# Training Tracker

A fast, offline, mobile-first app for tracking gym sessions, jump and speed tests, and basketball shooting.
Built with React, TypeScript, Vite and Tailwind. Data lives only on your phone (IndexedDB via Dexie); no accounts, no backend.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Open the address it prints (for example `http://localhost:5173`). To try it on your phone over Wi‑Fi, run `npm run dev -- --host` and open the "Network" address on your phone.

## Build

```bash
npm run build     # type-checks, then builds into dist/
npm run preview   # serves the built app locally
```

## Deploy free on GitHub Pages

One-time setup:

1. Create a new repository on GitHub (for example `training-tracker`).
2. In this folder:
   ```bash
   git init
   git add .
   git commit -m "Training Tracker"
   git branch -M main
   git remote add origin https://github.com/<your-username>/training-tracker.git
   git push -u origin main
   ```
3. On GitHub, open the repo's **Settings → Pages** and set **Source** to **GitHub Actions**.

The workflow in `.github/workflows/deploy.yml` builds and publishes the app every time you push to `main`.
After a minute or two it's live at `https://<your-username>.github.io/training-tracker/`.

**Updating:** change the code, then `git commit -am "what changed"` and `git push`. The app on your phone picks up the new version the next time you open it.

## Install on your iPhone

Open the Pages address in Safari, tap **Share → Add to Home Screen**. It then opens full screen and works with no signal.

## Your data

- Everything is stored on the phone in the browser's IndexedDB. Nothing is sent anywhere.
- **Back up** from Settings → Backup → Export. Save the file to Files or iCloud Drive. The app nudges you once a week.
- **Restore** with Settings → Backup → Import. It replaces what's on the phone, and you can undo right after.
- If you delete the home-screen app or clear Safari's website data, the data on the phone goes with it, so keep a recent backup.

## Project layout

```
src/
  types.ts           data models (sessions, hoops, tests, plan, settings)
  db.ts              Dexie database + hooks; seeds the weekly plan on first run
  seed.ts            default weekly plan, athletic tests and elite targets
  lib/               pure logic: dates, units, calculations (e1RM, %s, streaks), backup, theme
  components/        small reusable UI pieces (sheets, rings, charts, long-press rows, rest timer, splash)
  screens/           Today, Log, Progress, Hoops, Settings
```

Units are stored canonically (lbs, inches, seconds, minutes) and converted only for display, so switching units never changes your data.
