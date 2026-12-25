# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Jetsum (formerly TripTrack; app id `com.jetsum.app`) is an offline-first travel expense tracker built with Expo SDK 54, React Native 0.81 (New Architecture), React 19, expo-router and Zustand. All data stays on the device and there is no backend.

- `my-app/` contains the app. Run every command below from this directory.
- `Design/icon/` holds the app icon's source. `node Design/icon/build-icons.js` (from the repo root, needs Edge on Windows) rewrites the SVGs and renders `icon.png`, the Android adaptive foreground and monochrome layers, `splash-icon.png`, `favicon.png` and the 512 px Play Store icon. Icons are native config: a changed icon needs a new build.
- `website/` is the app's public site: a home page and the privacy policy that the Play listing links to. It is published to GitHub Pages (https://joeljohny.github.io/jetsum/) from the separate repo `JoelJohny/jetsum`: commit here, then run `git subtree push --prefix website site main` from the repo root (remote `site`).
- `Design/play-store/` holds the Play listing text, screenshots and feature graphic. `source/capture.js` explains how to remake the images from the web build with demo data (Edge on Windows).
- `Design/` holds `triptrack-app-visual-guide.md` (navigation map, data model, screen-to-store table) and an SVG mockup.
- `error/qa_report.md` is an older QA pass. Many of the bugs it lists, such as the orphan `modal.tsx` and the dummy activity data, are already fixed. Verify an item before acting on it.

## Commands

```bash
npm start                 # Metro dev server (expo start)
npm run android           # native build + run (expo run:android); also: npm run ios
npm run lint              # expo lint (ESLint flat config, eslint-config-expo)
npx tsc --noEmit          # type-check (strict); there is no separate build step
npm test                  # Jest (jest-expo preset)
npx jest utils/__tests__/date.test.ts    # one file
npx jest -t "keeps two identical"        # tests whose name matches
eas build --profile preview --platform android   # internal APK; "development" profile = dev client
npm run update:preview -- --message "…"          # publish an over-the-air update to preview builds
npm run update:production -- --message "…"       # same for production builds
```

Tests live in `__tests__/` folders next to the code (`store/`, `utils/`), never under `app/`, because expo-router treats every file there as a route. They cover the pure logic: dates, decimal input, CSV/JSON transfer, migration and merge, settlements, trip status and elapsed days, and the store actions (with AsyncStorage mocked). Date code must pass in any timezone. Jest uses the machine's timezone, and Git Bash drops `TZ`, so to test another zone preload a script that sets `process.env.TZ` and run `node -r <script> node_modules/jest/bin/jest.js --runInBand`.

`react-native-pdf` and `react-native-blob-util` are native modules that Expo Go doesn't include. `add-expense.tsx` and `trip/[id]/expense/[expenseId].tsx` import them unconditionally, so run the app in a development build, not Expo Go.

## Architecture

### Over-the-air updates

The app uses `expo-updates` with EAS Update.
- **Channels:** each build profile in `eas.json` has its own channel (`development`, `preview`, `production`), and `eas update --channel <name>` reaches only builds of that profile.
- **Publishing:** the `update:*` scripts run `scripts/eas-update.js`, which publishes Android and iOS one after the other. Plain `eas update` (platform `all`) also exports web, and the web bundle fails on `react-native-pdf`.
- **Runtime version:** `runtimeVersion` uses the `appVersion` policy, so the runtime is `version` in `app.json`. An update only reaches builds with the same runtime.
- **JS-only changes:** JavaScript, styles and images need no rebuild; publish them with `eas update`.
- **Native changes need a rebuild.** Adding, removing or upgrading a package with native code, changing native config in `app.json` (plugins, permissions, icons, splash, identifiers) and upgrading the Expo SDK all count. When you make one, bump `version` in `app.json` first. Otherwise the old builds keep receiving updates that call native code they don't have, and they crash.

At launch the app checks for an update and downloads it in the background. `useUpdateRestartPrompt` (`hooks/use-app-updates.ts`, mounted in the root layout) then offers to restart into it. Settings → App Updates shows what is running and can check manually. Updates are off in development (Metro, dev client) and on web.

### Routing (`app/`)

The app uses file-based expo-router with `typedRoutes` and the React Compiler turned on (see `experiments` in `app.json`). The root `_layout.tsx` is a header-less Stack that wraps:

- the `(tabs)` group: Home, Trips, Stats and Settings. Only the labels changed; the route files are still `index`, `trips`, `stats` and `profile`. Home shows one trip (the current one, else the next, else the latest; a trip switcher changes it for the session) by rendering `components/TripDashboard.tsx`, the same component as `trip/[id]/index`. Trips lists every trip by status and creates new ones.
- the modal routes `create-trip`, `add-expense`, `select-category` and `add-category`
- the nested `trip/[id]` stack (dashboard `index`, `activity`, `balances` for group balances and members, `expense/[expenseId]`)

Declare new root-level screens there to set their presentation. Two screens also act as edit screens, depending on their params:

- `create-trip` edits a trip when passed `tripId`.
- `add-expense` takes `tripId` and edits an expense when also passed `expenseId`.

### State (`store/`)

All app state lives in one Zustand store, `useTripStore`, persisted to AsyncStorage under the key `travel-tracker-storage`.

- `useTripStore.ts` builds the store from `slices/{trip,expense,category}Slice.ts`. It also holds:
  - the core state: `currency`, the transient `_selectedCategoryId` and `_hydrationStatus`
  - the JSON backup and restore actions: `buildDataTransferPayload`, and `importDataTransferPayload` with `merge` or `replace` mode

  The store type is `StoreState`.
- `types.ts` holds every domain type. Import types from here, not from `useTripStore`.
- `utils.ts` has the normalizers (`normalizeName`, `normalizeTags`, `toNormalizedIso`, `resolveForeignCurrencyFields`, `resolveExpenseGroupFields`, …). Slices, migration and import all share them.
- `migration.ts` contains:
  - `DEFAULT_CATEGORIES`, which is also the initial state of `categorySlice`. A fresh install has nothing to hydrate, so `migrate` never runs.
  - `migratePersistedState`, which normalizes and dedupes persisted data on a version bump
  - the import merge logic: `mergePersistableState` matches records by id or content key and remaps trip-member ids. Content-key dedupe only compares against records that existed before the import, so identical entries inside one backup are all kept.
  - import validation: `getImportPayloadError` and `previewImportPayload`, which the profile screen runs before asking how to apply a file
- `slices/expenseSlice.ts` exports `buildTripSettlementSummary(trip, expenses, settlements)` as a pure function. Screens memoize it on those inputs rather than calling the store getter during render.

Conventions that span several files:

- **Validation:** actions validate and normalize their own input. Invalid input leaves `state` unchanged. These actions report the outcome, and screens must check it and stay open on failure rather than `router.back()`:
  - `addTrip` (the trip or `null`)
  - `updateTrip`, `addExpense` and `updateExpense` (boolean)
  - `addTripMember`, `removeTripMember` and `addSettlement`
- **Partial updates:** in `updateExpense`/`updateTrip`, `undefined` means "keep the current value" and an empty array means "clear". Send `[]` when the user removes the last attachment or tag. `id` and `createdAt` can't be overwritten.
- **Dates:**
  - Trip `startDate`/`endDate` and expense `date` are calendar days stored as `'YYYY-MM-DD'` date keys (`utils/date.ts`). Compare them as strings; the trip end day is inclusive.
  - Never parse one with `new Date(key)`, which reads it as UTC midnight and gives the previous day west of UTC. Never produce one with `toISOString().slice(0, 10)`, which gives the UTC date and the wrong day east of UTC. Use `toDateKey`, `parseDateKey`, `formatDisplayDate`, `formatDateRange`, `differenceInDays` and `todayKey`.
  - Displayed dates use month names ("Dec 8, 2026", ranges "Dec 8 – 15, 2026"); `formatDateRange` falls back to two dates where `Intl` has no `formatRange` (Hermes).
  - Timestamps such as `createdAt`, `addedAt` and settlement `date` stay ISO strings.
  - Screens that depend on "today" use `useTodayKey()` (`hooks/use-today.ts`), so trip status advances past midnight.
- **IDs:** the store generates ids with a type prefix (`trip-`, `exp-`, `cat-`, `member-`, `stl-`). Callers pass data without an `id`.
- **Money:**
  - A refund is an `Expense` with a negative `amount`.
  - `amount` is always in the app-wide `currency`. `localCurrency`, `localAmount` and `exchangeRate` record the original foreign amount, and they are kept all together or dropped all together.
  - Changing `currency` relabels amounts and doesn't convert them, since there are no exchange rates offline. The Settings screen (`profile.tsx`) warns before switching.
  - Settlement math runs in integer minor units (`toMinorUnits` / `fromMinorUnits`).
  - Foreign amounts can no longer be entered (removed from `add-expense`). Older expenses keep theirs while their amount is unchanged, and Expense Details still shows it.
  - Amount text fields go through `sanitizeDecimalInput` (`utils/decimalInput.ts`). It accepts `,` as the decimal separator, because iOS decimal pads in many regions only offer a comma.
- **Deletes:**
  - `deleteTrip` also deletes that trip's expenses and settlements.
  - `removeTripMember` refuses while any expense payer, split share or settlement references the member, and `updateTrip({ members })` refuses to drop such a member.
  - Settlements are recorded after a confirmation and can be removed with `deleteSettlement`.
- **Subscriptions:** components subscribe with one selector per field, e.g. `useTripStore((s) => s.trips)`.
- **Category picker:** `add-expense` opens `select-category` with its current category as the `selectedId` param. One tap writes `_selectedCategoryId` into the store and goes back; `add-expense` reads it and then clears it. It is not persisted.
- **Double taps:** save handlers guard with a `useRef` flag. A state flag can't stop a second tap that arrives before the next render.

**Hydration.** `guardedStorage` in `useTripStore.ts` refuses writes until a read has returned parseable data, or nothing on a fresh install. If the saved data can't be read, `_hydrationStatus` becomes `'failed'`, the user is warned, and nothing is written that session, so the unreadable data is never overwritten. The root layout keeps the splash screen up until hydration and the theme preference have both finished.

**Changing the persisted shape.** The persisted collections are trips, expenses, settlements, categories and currency. They are listed separately in each of these places:

- `partialize`
- `buildDataTransferPayload`
- `importDataTransferPayload`
- `PersistableStateSlice`
- `toPersistableStateSlice` / `migratePersistedState`

To add or change a persisted field:

1. Update every place in the list above.
2. Bump `STORAGE_VERSION` (currently 7). Also bump `EXPORT_FORMAT_VERSION` if the export file changes.
3. Add normalization for the field in `migration.ts`.
4. If it should appear in CSV exports, update the separate column list (`CSV_HEADERS`) in `utils/dataTransfer.ts`.

**Import and export.**
- Backup files keep the marker `app: 'triptrack'` from the app's old name. Don't change it: the importer rejects files without it, so every older backup would stop importing.
- JSON is the full backup. CSV is a spreadsheet export: it has no columns for members, splits, settlements or cover images, so a CSV file can only be merged in, never used to replace data.
- Replace needs a confirmation and writes a safety backup to `documentDirectory/backups/` first.
- Merge warns when the file's currency differs from the app's.
- CSV output starts with a UTF-8 BOM and neutralizes formula-like text (`utils/csv.ts`). The importer strips both.

### Files

Attachments and trip cover images are copied into `documentDirectory` (`expense-attachments/`, `trip-images/`) with `copyIntoAppStorage` from `utils/files.ts`, never kept as picker cache URIs.
- **Absolute URIs:** stored URIs are absolute, and iOS moves the app container on updates. Always pass a stored URI through `resolveStoredFileUri` before displaying or opening it.
- **No eager deletes:** nothing deletes files when a record is removed. The root layout runs `deleteUnreferencedFiles` once per launch, after hydration succeeds.
- **Backups:** backups hold paths, not file contents.

### Store reviews

`utils/review.ts` asks for a Google Play review (`expo-store-review`, a native module) only after a success moment: a trip's 25th expense, or a recorded settlement that leaves the group settled up. It waits at least 120 days between asks. Play policy: never trigger it from a button or after a "do you like it?" question. Settings has a "Rate Jetsum" row that opens the Play listing instead.

`app.json` blocks the CAMERA, RECORD_AUDIO and SYSTEM_ALERT_WINDOW permissions that libraries pull in. The privacy policy (`website/privacy.html`) and the Play Data safety form say the app doesn't use them, so change all three together.

### Theming

`hooks/use-color-scheme.tsx` provides a custom `ThemeProvider` with light, dark and system modes, persisted under `travel-tracker-theme-mode`. It is used on every platform; there is deliberately no `.web.ts` variant, because a web variant without `ThemeProvider` crashed the web build. Use its `useColorScheme()`, not React Native's. Read colors through `Colors[colorScheme]` from `constants/theme.ts`. The same file exports the `Sizing`, `Border` and `Shadows` tokens.

Foreground colors have their own tokens, for contrast: `primaryText` for text and icons on a `primaryLight` background, `successText`/`dangerText` for small green/red text, and `successSolid` behind white text. Keep `success`, `danger` and `primary` for bars, dots, borders and tinted backgrounds. Keep every token 6-digit hex, because screens append alpha (`${color}20`).

The tab bar floats above the bottom edge. Use `useFloatingTabBar()` for its position, or for the offset that clears it, rather than hard-coding offsets: with Android edge-to-edge the system navigation bar sits inside the window.

On web, `utils/webAlert.ts` maps `Alert.alert` onto `window.alert`/`confirm`, because react-native-web's version does nothing. The import/export screens still rely on `expo-file-system/legacy`, which has no web implementation.

### Utilities (`utils/`)

- `currency.ts`: the supported currency list, `normalizeCurrency`, and Intl-based `formatCurrencyValue` / `getCurrencySymbol`. `formatCurrencyValue` treats codes outside the list as USD, so an expense's `localCurrency` goes through `formatForeignAmount`.
- `tripStatus.ts`: `getTripStatus` (Active/Upcoming/Past) and `sortTripsByDate` (current and upcoming by start date, then past newest first). Home, Trips and Stats share them. `getElapsedTripDays` feeds the per-day average on the trip dashboard; spending dated before the trip starts is left out of that average.
- `categoryIcons.ts`: a category stores a lucide icon *name* as a string. Render it with `getCategoryIconByName`. To offer a new icon, add it to `CATEGORY_ICON_MAP`. Unknown names fall back to `Coffee`. The lookup only matches the map's own keys, so an imported name like `"constructor"` can't return a non-component.
- `dataTransfer.ts`: JSON and CSV serialize/parse for backup, restore and spreadsheet export.
- `date.ts`, `decimalInput.ts`, `files.ts`, `csv.ts`, `webAlert.ts`: see the conventions above.

File I/O imports `expo-file-system/legacy`. Keep that import, because the SDK 54 default export is a different API.

### Components and imports

- `components/Button.tsx`, `Card.tsx` and `Input.tsx` are the app's UI primitives.
- `components/expense/*` are sections split out of the large `add-expense.tsx` screen.
- These are leftovers from the Expo template and the app doesn't use them: `themed-text`, `themed-view`, `parallax-scroll-view`, `hello-wave`, `external-link`, `haptic-tab`, `ui/*` and `hooks/use-theme-color.ts`.
- App code uses relative imports (`../store/...`). The `@/*` path alias is configured, but only the template leftovers use it.
