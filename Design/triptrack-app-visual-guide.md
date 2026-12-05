# TripTrack: Visual App Guide

Last updated: 2026-03-16

## 1) What this app does

TripTrack is an offline-first travel expense tracker built with Expo + React Native.

Core capabilities:
- Create and manage trips with date range, budget, and cover image
- Add expenses and refunds per trip
- Organize expenses with categories (default + custom)
- Attach files/images/PDFs to expenses
- View trip-level and global analytics
- Persist all data locally (Zustand + AsyncStorage)
- Export all data to JSON

## 2) High-level architecture

```mermaid
flowchart LR
  UI[Expo Router Screens] --> Store[Zustand Store]
  Store --> Persist[AsyncStorage Persist/Migrations]
  UI --> Theme[Theme Context]
  Theme --> PersistTheme[Theme Mode in AsyncStorage]
  UI --> Device[Device APIs]
  Device --> FS[FileSystem/DocumentPicker/ImagePicker/Sharing]
```

Main source roots:
- app: all routes and screen flows
- store: app state and persistence
- utils: currency and category icon logic
- hooks: theme mode and color scheme
- components: reusable UI primitives

## 3) Navigation map (visual)

```mermaid
flowchart TD
    A[App Launch] --> B[Root Layout app/_layout.tsx]
    B --> C[Tab Layout app/(tabs)/_layout.tsx]

    C --> H[Home app/(tabs)/index.tsx]
    C --> T[Trips app/(tabs)/trips.tsx]
    C --> S[Stats app/(tabs)/stats.tsx]
    C --> P[Profile app/(tabs)/profile.tsx]

    H -->|FAB Create| CT[Create Trip app/create-trip.tsx]
    H -->|Open trip card| TD[Trip Dashboard app/trip/[id]/index.tsx]
    T -->|Open trip| TD

    TD -->|Add Expense| AE[Add Expense app/add-expense.tsx]
    TD -->|View all activity| TA[Trip Activity app/trip/[id]/activity.tsx]
    TD -->|Edit Trip| CT

    TA -->|Open details| ED[Expense Details app/trip/[id]/expense/[expenseId].tsx]
    TA -->|Edit expense| AE
    ED -->|Edit| AE

    AE -->|Browse categories| SC[Select Category app/select-category.tsx]
    SC -->|Create custom category| AC[Add Category app/add-category.tsx]
```

## 4) State and data model

State lives in `store/useTripStore.ts` and is persisted under `travel-tracker-storage`.

```mermaid
classDiagram
  class Trip {
    +id: string
    +title: string
    +startDate: ISO
    +endDate: ISO
    +budget: number
    +image?: string
    +createdAt: ISO
  }

  class Category {
    +id: string
    +name: string
    +icon: string
    +color: hex
  }

  class ExpenseAttachment {
    +id: string
    +name: string
    +uri: string
    +mimeType?: string
    +size?: number
  }

  class Expense {
    +id: string
    +tripId: string
    +title: string
    +amount: number
    +date: ISO
    +categoryId: string
    +note?: string
    +attachments?: ExpenseAttachment[]
    +localCurrency?: string
    +localAmount?: number
    +exchangeRate?: number
    +tags?: string[]
  }

  Trip "1" --> "many" Expense
  Category "1" --> "many" Expense
  Expense "1" --> "0..many" ExpenseAttachment
```

Important behavior:
- Refunds are stored as negative values in `Expense.amount`
- Trip deletion cascades and removes trip expenses
- Categories are uniqueness-guarded (case-insensitive)
- Persisted data is normalized by migration logic (current version: 4)

## 5) End-to-end flow: Add Expense

```mermaid
sequenceDiagram
  participant User
  participant AE as Add Expense Screen
  participant SC as Select Category
  participant AC as Add Category
  participant Store as Zustand Store
  participant AS as AsyncStorage

  User->>AE: Open add-expense
  AE->>AE: Fill amount/date/title/note/tags
  User->>AE: Optional: attach image/file/pdf
  User->>SC: Browse all categories
  SC->>Store: setSelectedCategoryId(temp)
  alt New category needed
    User->>AC: Create category
    AC->>Store: addCategory()
  end
  User->>AE: Save expense/refund
  AE->>Store: addExpense() or updateExpense()
  Store->>AS: Persist state
  AE-->>User: Return to previous screen
```

## 6) Screen-by-screen responsibilities

| Screen | Main purpose | Reads from store | Writes to store |
|---|---|---|---|
| app/(tabs)/index.tsx | Home dashboard, active/upcoming/past trip cards | trips, expenses, currency | none |
| app/(tabs)/trips.tsx | Full trip list | trips, expenses, currency | none |
| app/(tabs)/stats.tsx | Aggregated analytics | trips, expenses, categories, currency | none |
| app/(tabs)/profile.tsx | Theme, currency, export | currency (+ direct state snapshot for export) | setCurrency |
| app/create-trip.tsx | Create/edit trip | trips, currency | addTrip, updateTrip |
| app/trip/[id]/index.tsx | Trip dashboard summary | trips, expenses, categories, currency | deleteTrip |
| app/trip/[id]/activity.tsx | Search/filter/edit/delete trip expenses | expenses, categories, currency | deleteExpense |
| app/trip/[id]/expense/[expenseId].tsx | Expense detail + attachment preview | trips, expenses, categories, currency | none |
| app/add-expense.tsx | Create/edit expense, multi-currency, attachments | categories, expenses, currency, temp selected category | addExpense, updateExpense, setSelectedCategoryId(null) |
| app/select-category.tsx | Search and select category | categories | setSelectedCategoryId |
| app/add-category.tsx | Create custom category | categories | addCategory |

## 7) Data persistence and migration pipeline

```mermaid
flowchart TD
  A[Hydrate state from AsyncStorage] --> B{Version < current?}
  B -- No --> C[Use persisted state]
  B -- Yes --> D[Run migration normalize data]
  D --> E[Validate trips/categories/expenses]
  E --> F[Remove invalid/duplicate records]
  F --> G[Persist normalized state]
```

Persisted slices:
- trips
- expenses
- categories
- currency

Not persisted:
- temporary cross-screen `_selectedCategoryId`

## 8) Analytics logic snapshot

- Trip dashboard analytics (`trip/[id]/index.tsx`):
  - Total spent per trip
  - Daily average spend
  - Category bars normalized by `trip.budget`
- Global stats (`(tabs)/stats.tsx`):
  - Total spent across all trips
  - Total budget across all trips
  - Average daily spend across trip date windows
  - Category breakdown by spend share

## 9) Theme + currency system

Theme:
- Mode options: system, light, dark
- Storage key: `travel-tracker-theme-mode`
- Hook/provider: `hooks/use-color-scheme.tsx`

Currency:
- Defaults to USD
- Configurable from Profile
- Uses Intl locale-aware formatting and fallback symbol extraction
- Utility source: `utils/currency.ts`

## 10) Current strengths

- Strong offline behavior with local persistence
- Good route decomposition and clear modal workflows
- Robust add-expense flow (attachments, tags, refunds, foreign currency)
- Data export capability built-in
- Schema migration guardrails in store

## 11) Feature brainstorm (prioritized)

### High impact / low-medium effort
1. Smart Budget Forecast and Risk Alerts
- Predict end-of-trip overspend from current burn rate
- Show risk badge: Safe / Watch / Risk
- Suggest daily target for remaining days

2. Category Budgeting (planned vs actual)
- Set per-category limits per trip
- Show variance and overrun warnings

3. Recurring Expense Templates
- Save common items (taxi, coffee, hotel)
- One-tap add to reduce data entry friction

### High impact / medium-high effort
4. Group Split and Settlement
- Split expense by traveler
- Show balances: who owes whom
- Settlement export summary

5. Receipt OCR Autofill
- Parse receipt photo into amount/date/merchant
- User confirms before save

6. Cloud backup/sync (optional account)
- Multi-device restore
- Safe backup beyond local storage

## 12) Suggested implementation order

1. Smart Budget Forecast and Risk Alerts
2. Category Budgeting
3. Recurring Expense Templates
4. Group Split and Settlement
5. Receipt OCR Autofill
6. Optional cloud backup/sync

## 13) Quick dev references

- State store: `store/useTripStore.ts`
- Root navigation: `app/_layout.tsx`
- Tabs navigation: `app/(tabs)/_layout.tsx`
- Core expense flow: `app/add-expense.tsx`, `app/select-category.tsx`, `app/add-category.tsx`
- Trip views: `app/trip/[id]/index.tsx`, `app/trip/[id]/activity.tsx`, `app/trip/[id]/expense/[expenseId].tsx`
- Theme: `hooks/use-color-scheme.tsx`
- Currency: `utils/currency.ts`

---

This file is intended as the single visual blueprint for onboarding, feature planning, and flow understanding.
