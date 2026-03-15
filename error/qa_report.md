# QA Bug Report — Travel Tracker App

Full page-by-page and functionality review of the entire codebase.

---

## 🔴 Critical Issues (App will crash or major features broken)

### BUG-01: Orphan `modal.tsx` causes route conflict
- **File**: [modal.tsx](file:///d:/Program/React%20Native/Track/my-app/app/modal.tsx)
- **Issue**: Uses `@/components/themed-text` and `@/components/themed-view` with `@/` path alias. The project `tsconfig.json` may not have this alias configured for runtime. Also uses `ThemedView` which imports `useThemeColor` via `@/hooks/use-theme-color` — another alias-dependent import.
- **Impact**: Expo-router auto-registers every file in `/app` as a route. This file creates an unintended `/modal` route that will crash if navigated to.

### BUG-02: Orphan `profile.tsx` at app root conflicts with tab route
- **File**: [profile.tsx](file:///d:/Program/React%20Native/Track/my-app/app/profile.tsx)
- **Issue**: Duplicate of `(tabs)/profile.tsx`. Not declared in the root `_layout.tsx` Stack, but expo-router will still register it. It uses `Stack.Screen` for header configuration with `headerShown` defaulting to false at the root, creating inconsistent behavior.
- **Impact**: Route collision — navigating to `/profile` could render this file instead of the tabs profile.

### BUG-03: `trips.tsx` tab is a dead page — never shows real data
- **File**: [(tabs)/trips.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/trips.tsx)
- **Issue**: Does not import or use `useTripStore`. Always shows static "No trips yet" empty state even when trips exist in the store.
- **Impact**: The entire "Trips" tab is non-functional.

### BUG-04: `stats.tsx` tab is a dead page — never shows real data
- **File**: [(tabs)/stats.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/stats.tsx)
- **Issue**: Does not import or use `useTripStore`. Always shows static "No data available" empty state.
- **Impact**: The entire "Expenses/Statistics" tab is non-functional.

### BUG-05: `activity.tsx` uses hardcoded dummy data instead of store
- **File**: [activity.tsx](file:///d:/Program/React%20Native/Track/my-app/app/trip/[id]/activity.tsx)
- **Issue**: Has a hardcoded `ACTIVITY_DATA` array with fake transactions (Starbucks, Uber, etc.). Does not import `useTripStore` at all — real expenses are never shown.
- **Impact**: "View All" activity from the trip detail always shows fake data, not the user's real expenses.

---

## 🟠 Major Issues (Feature doesn't work correctly)

### BUG-06: Trip detail icon mapper is incomplete
- **File**: [trip/[id]/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/trip/[id]/index.tsx) — Lines 67-74
- **Issue**: The `getIcon()` switch only maps `Bus`, `Coffee`, `Bed`. Missing: `ShoppingBag`, `Plane`, and any custom category icons. The imports on line 4 also don't include `ShoppingBag` or `Plane`.
- **Impact**: Any expense with a `ShoppingBag` or `Plane` category will render the fallback `Coffee` icon. User-created categories will always show `Coffee`.

### BUG-07: Home screen segmented control (Active/Upcoming/Past) does nothing
- **File**: [(tabs)/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/index.tsx) — Lines 15, 21, 32-33
- **Issue**: The `activeTab` state is set but never used to filter trips. Regardless of which tab is selected, the same trips are shown. The logic for "activeTrip" just grabs the last trip, and "upcomingTrips" grabs all remaining — no date-based filtering.
- **Impact**: Active/Upcoming/Past tabs are purely visual, tapping them changes highlight but content doesn't change.

### BUG-08: Activity screen filter pills do nothing
- **File**: [activity.tsx](file:///d:/Program/React%20Native/Track/my-app/app/trip/[id]/activity.tsx) — Lines 12, 42, 85-110
- **Issue**: `activeFilter` state is set when pills are tapped but is never used to filter `ACTIVITY_DATA` (or any data). All items always show regardless of selected filter.
- **Impact**: Category filter pills are purely decorative.

### BUG-09: Activity screen search does nothing
- **File**: [activity.tsx](file:///d:/Program/React%20Native/Track/my-app/app/trip/[id]/activity.tsx) — Lines 43, 64-69
- **Issue**: `search` state is captured via `TextInput` but never used to filter the displayed data.
- **Impact**: Search bar is non-functional.

### BUG-10: `create-trip.tsx` date input is never used
- **File**: [create-trip.tsx](file:///d:/Program/React%20Native/Track/my-app/app/create-trip.tsx) — Lines 19, 26-29
- **Issue**: The `dates` state captures user input from the "Trip Dates" field, but `handleCreate()` ignores it entirely. Both `startDate` and `endDate` are hardcoded to `new Date().toISOString()` (current time).
- **Impact**: No matter what the user types in the dates field, the trip always gets today's date for both start and end.

### BUG-11: No way to delete a trip from the UI
- **File**: Store has `deleteTrip()` and `deleteExpense()` but no screen exposes delete functionality.
- **Impact**: Users can create trips and expenses but can never delete them (data accumulates forever).

### BUG-12: No way to edit a trip from the UI
- **File**: Store has `updateTrip()` but no screen provides "Edit Trip" functionality (name, dates, budget).
- **Impact**: Once created, trip details are locked.

---

## 🟡 Minor Issues (Visual bugs, warnings, suboptimal UX)

### BUG-13: `backdropFilter` CSS property in React Native
- **File**: [(tabs)/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/index.tsx) — Line 284
- **Issue**: `backdropFilter: 'blur(4px)'` is a web-only CSS property. React Native ignores it silently, but it's invalid and may generate TypeScript warnings.
- **Impact**: No visual effect, just dead code. Minor warning risk.

### BUG-14: Unused `CATEGORY_ICONS` constant in trip detail
- **File**: [trip/[id]/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/trip/[id]/index.tsx) — Lines 14-18
- **Issue**: `CATEGORY_ICONS` object is declared but never used. The actual icon mapping uses the separate `getIcon()` function below.
- **Impact**: Dead code.

### BUG-15: Unused `Filter` import in trip detail
- **File**: [trip/[id]/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/trip/[id]/index.tsx) — Line 4
- **Issue**: `Filter` is imported from lucide but never used.
- **Impact**: Unused import, minor bundle size impact.

### BUG-16: Unused imports in add-expense.tsx
- **File**: [add-expense.tsx](file:///d:/Program/React%20Native/Track/my-app/app/add-expense.tsx) — Line 4
- **Issue**: `Map`, `ChevronDown` imported but never used in the component.
- **Impact**: Unused imports.

### BUG-17: `Dimensions.get('window').width` captured but never used
- **File**: [(tabs)/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/index.tsx) — Line 13
- **Issue**: `const { width } = Dimensions.get('window')` is declared but `width` is never referenced.
- **Impact**: Dead code.

### BUG-18: `Button` imported but never used in home screen
- **File**: [(tabs)/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/index.tsx) — Line 11
- **Issue**: `Button` component is imported but never used in the JSX.
- **Impact**: Unused import.

### BUG-19: Logo circle has hardcoded background color
- **File**: [(tabs)/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/index.tsx) — Line 213
- **Issue**: `backgroundColor: '#EBF0FF'` is hardcoded light color. In dark mode, this light-blue circle will look out of place.
- **Impact**: Visual inconsistency in dark mode.

### BUG-20: Notification dot hardcoded `borderColor: '#fff'`
- **File**: [(tabs)/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/(tabs)/index.tsx) — Line 234
- **Issue**: The notification dot's border is hardcoded white. In dark mode, this won't contrast well against the dark background.
- **Impact**: Visual inconsistency in dark mode.

### BUG-21: Amount input allows multiple decimal points
- **File**: [add-expense.tsx](file:///d:/Program/React%20Native/Track/my-app/app/add-expense.tsx) — Lines 61-64
- **Issue**: `handleAmountChange` replaces non-digit/period chars but allows inputs like `12.34.56` (multiple dots). `parseFloat()` will parse up to the second dot and silently drop the rest.
- **Impact**: Confusing UX — user can type `12.34.56` but it saves as `12.34`.

### BUG-22: Date parsing in add-expense is fragile
- **File**: [add-expense.tsx](file:///d:/Program/React%20Native/Track/my-app/app/add-expense.tsx) — Lines 41-44, 69-75
- **Issue**: Dates are initialized with `toLocaleDateString()` (locale-dependent format like "3/15/2026") then parsed back with `new Date(date)`. Parsing locale-formatted date strings is unreliable across platforms and locales.
- **Impact**: Date may be parsed incorrectly or fallback to current date on some locales/devices.

### BUG-23: `minHeight: '100%'` string value in trip detail
- **File**: [trip/[id]/index.tsx](file:///d:/Program/React%20Native/Track/my-app/app/trip/[id]/index.tsx) — Line 246
- **Issue**: `minHeight: '100%'` is used in styles. While it works, percentage-based `minHeight` can be unreliable in React Native scroll views and may cause layout issues on some devices.
- **Impact**: Potential layout issues on some Android devices.

### BUG-24: `useColorScheme` hook has a subtle bug in fallback
- **File**: [use-color-scheme.tsx](file:///d:/Program/React%20Native/Track/my-app/hooks/use-color-scheme.tsx) — Lines 46-55
- **Issue**: The `useColorScheme()` function calls `useContext(ThemeContext)` but catches errors. However, `useContext` doesn't throw when used outside a provider — it simply returns `undefined`. The try-catch is unnecessary and the fallback logic works, but it's misleading code suggesting a misunderstanding of how context works.
- **Impact**: No runtime issue, but confusing code.

---

## 📋 Summary Table

| Severity | Count | Categories |
|----------|-------|------------|
| 🔴 Critical | 5 | Dead pages (3), Route conflicts (2) |
| 🟠 Major | 7 | Missing features (2), Non-functional UI controls (4), Ignored input (1) |
| 🟡 Minor | 12 | Dead code (5), Visual bugs (2), Input validation (2), Code quality (3) |
| **Total** | **24** | |

---

## Recommendation

**Highest priority fixes** (needed for app to be usable):
1. Delete `modal.tsx` and root `profile.tsx` (BUG-01, BUG-02)
2. Wire `trips.tsx`, `stats.tsx`, `activity.tsx` to the store (BUG-03, BUG-04, BUG-05)
3. Fix trip detail icon mapper (BUG-06)
4. Parse the date input in create-trip (BUG-10)
5. Make the segmented control and filters functional (BUG-07, BUG-08, BUG-09)
