# Florendar

A calm life planner: habits that bloom in a garden, plus water, sleep, tasks, goals, journal, books, money, notes, a vision board and a weekly reset.
One codebase runs in browsers (installable, works offline) and as an Android app for phones and tablets.

Needs Node 24+. The Android build also needs JDK 21 and the Android SDK (platform 37).

| Command | What it does |
| --- | --- |
| `npm install` then `npm run dev` | Run it locally |
| `npm run build` | Browser version in `dist/`, ready for any static host |
| `npm run android:apk` | Test APK in `android/app/build/outputs/apk/debug/` |
| `npm test` | Date, streak, XP, quick add and merge rules |
| `npm run build && npm run test:e2e` | Walks the built app in Chromium |
| `node scripts/icons.mjs` | Redraws the PNG icons from `public/icon.svg` |

## Tasks

Type a task as you would say it: `Pay rent every month on the 1st 9am !high #bills /Home`. Dates, times, repeats, `by friday` deadlines, `!high`, `#tag` and `/bucket` are picked out as you type (`src/data/parse.ts`).

- Finishing a repeating task creates the next one (`src/data/repeat.ts`, `src/data/tasks.ts`).
- A task can count towards a goal and tick off a habit.
- Reminders (`src/data/notify.ts`): Android schedules them with the system. In a browser they only arrive while the planner is open, because there is no server to send them.

## Making it yours

- `src/data/tiles.ts` and `src/cards/Tiles.tsx`: order, size, color and visibility of the Today tiles, from the handle in each title bar and the corner that resizes. Sizes are kept separately for computers, tablets and phones.
- "Follow the time of day" sorts the tiles by a priority from 0 to 4 for each part of the day (`orderIn` and `placed` in `src/data/tiles.ts`). It never reorders while someone is using the page.
- `src/ui/theme.ts`: five picked colors become the whole scheme. Text is moved lighter or darker until it is readable. In `src/styles.css`, use the variables at the top rather than fixed greys.

## Moving between devices

`src/data/beam.ts` sends a compressed backup as a run of QR codes, and `src/cards/Transfer.tsx` shows and reads them. No network is involved. Codes can be missed: after the first round each one mixes several blocks. Photos are left out because they are too big, so they travel by sync or in a backup file.
Reading needs a camera and a secure page (`https` or `localhost`).

## Where data lives

Everything is saved on the device in IndexedDB. There is no planner server. Nothing leaves the device unless sync is turned on.

- `src/data/types.ts`: the records. Each has an id, `updatedAt` and a `deleted` mark.
- `src/data/backend.ts`: the only code that knows where records are stored.
- `src/data/store.ts`: in-memory state; merges changes record by record, newest wins.
- `src/data/stats.ts`: streaks, XP and progress, always computed from records and never stored.

## Sync through Google Drive

Optional, in Settings. Data sits in the app's hidden folder (`drive.appdata`) in the user's own Drive.

- `src/sync/exchange.ts`: one round. Each device writes only its own file, holding everything it knows, and merges the others' files record by record, newest wins. So no two devices write the same file. Photos are separate files named by their content.
- `src/sync/sync.ts`: when to run (on opening, 3 s after a change, every 30 s while visible, less often after errors) and the state shown in Settings.
- `src/sync/google.ts`: sign-in. Android uses Play services through `GoogleAuthPlugin.java` and renews quietly. Browsers use Google Identity Services, which gives tokens for an hour and only renews on a click. The token is kept in `localStorage` so that a new tab doesn't ask again; it only opens the planner's own folder.
- `src/sync/drive.ts`: the Drive calls.

Setup, in one Google Cloud project so that all versions share the folder:

1. Turn on the Google Drive API, fill in the Google Auth Platform branding, choose External, and publish the app. In testing mode Google drops the permission after 7 days.
2. Android client: package `io.github.revelationnow.florendar` and the SHA-1 of the signing key (shown by `cd android && ./gradlew signingReport`). A release key needs its own client.
3. Web client: add the site's address under Authorized JavaScript origins, and put the client ID in `.env` as `VITE_GOOGLE_CLIENT_ID`. It is not a secret.

`npm run build && npm run test:sync` runs two browsers against a stand-in for Google.

Known limits: two devices changing the same record before syncing keep only the later version, `updatedAt` trusts device clocks, nothing syncs while the app is closed, and data in Drive has Google's encryption but none of its own.

## Android widgets

The home screen can hold habits, to do, water, sleep, mood, goals, the vision board and breathe, any number of each and in any size. Settings > Home screen widgets puts one there; so does touching and holding the home screen. Water, sleep, mood, habits and tasks can be logged from the widget itself.

A widget can't read the app's storage, so `src/widgets/home.ts` hands Android a copy of the coming week (`src/data/widgets.ts`) and the pictures whenever something changes. Taps are kept by Android (`WidgetStore.java`) and shown at once. The app brings them in the next time it runs, dated to the moment of the tap, and only then can they sync. After a week without opening the app the widgets ask for it to be opened.

`cd android && ./gradlew testDebugUnitTest -PwidgetPictures=/tmp/widgets` tests the widgets without a phone and saves a picture of each in several sizes.

## Android releases

`.github/workflows/android.yml` runs on every push to `main` that changes the app. One job tests and builds an unsigned app, with no access to the key. A second one, which runs none of this repository's code, signs it and puts it on the [Releases page](https://github.com/revelationnow/florendar/releases). The newest is always at `https://github.com/revelationnow/florendar/releases/latest/download/florendar.apk`.

The repository secret `ANDROID_SIGNING_KEY` holds the key as `password:keystore in base64`. Until it is set, the app is built but not released.

## Web version

The built site is on the `gh-pages` branch, served by GitHub Pages. To update it: `npm run build`, then push the contents of `dist/` there.
