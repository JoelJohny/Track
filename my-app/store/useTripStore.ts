import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CURRENCY, normalizeCurrency } from '../utils/currency';

// Core Types
import {
  DataTransferPayload,
  DataImportResult,
  DataImportMode,
  PersistableStateSlice,
} from './types';

// Migration & Utils
import {
  migratePersistedState,
  toPersistableStateSlice,
  mergePersistableState,
  getImportPayloadError,
} from './migration';

// Slices
import { TripSlice, createTripSlice } from './slices/tripSlice';
import { ExpenseSlice, createExpenseSlice } from './slices/expenseSlice';
import { CategorySlice, createCategorySlice } from './slices/categorySlice';

// v6: trip and expense dates became 'YYYY-MM-DD' date keys, and installs that
// persisted an empty category list get the defaults back.
// v7: expense templates were removed; migration drops them.
const STORAGE_VERSION = 7;
const EXPORT_FORMAT_VERSION = 4;

export type HydrationStatus = 'pending' | 'ready' | 'failed';

export interface CoreTripState {
  currency: string;
  setCurrency: (currency: string) => void;

  _selectedCategoryId: string | null;
  setSelectedCategoryId: (id: string | null) => void;

  // Not persisted. 'failed' means the saved data couldn't be read; writes are
  // blocked for the session so the unreadable data isn't overwritten.
  _hydrationStatus: HydrationStatus;

  buildDataTransferPayload: () => DataTransferPayload;
  importDataTransferPayload: (payload: unknown, mode?: DataImportMode) => DataImportResult | null;
}

export type StoreState = CoreTripState & TripSlice & ExpenseSlice & CategorySlice;

// Zustand writes the whole state on every set(), even when hydration failed.
// Writes are only allowed once a read has returned parseable data (or nothing,
// on a fresh install).
let canPersist = false;

const guardedStorage: StateStorage = {
  getItem: async (name) => {
    const value = await AsyncStorage.getItem(name);
    if (value !== null) {
      JSON.parse(value);
    }

    canPersist = true;
    return value;
  },
  setItem: (name, value) => {
    if (!canPersist) {
      return;
    }

    return AsyncStorage.setItem(name, value);
  },
  removeItem: (name) => AsyncStorage.removeItem(name),
};

const selectPersistableSlice = (state: StoreState): PersistableStateSlice => ({
  trips: state.trips,
  expenses: state.expenses,
  settlements: state.settlements,
  categories: state.categories,
  currency: state.currency,
});

export const useTripStore = create<StoreState>()(
  persist(
    (set, get, api) => ({
      // --- Initialization logic moved back here since we're composing not merging initial states
      currency: DEFAULT_CURRENCY,

      // --- Core State Logic
      _selectedCategoryId: null,
      _hydrationStatus: 'pending',
      setSelectedCategoryId: (id) => set({ _selectedCategoryId: id }),
      setCurrency: (currency) => set({ currency: normalizeCurrency(currency) }),

      buildDataTransferPayload: () => {
        return {
          app: 'triptrack',
          formatVersion: EXPORT_FORMAT_VERSION,
          exportedAt: new Date().toISOString(),
          ...selectPersistableSlice(get()),
        };
      },

      importDataTransferPayload: (payload, mode = 'merge') => {
        if (getImportPayloadError(payload)) {
          return null;
        }

        const normalizedMode: DataImportMode = mode === 'replace' ? 'replace' : 'merge';
        const importedSlice = toPersistableStateSlice(payload);

        // Replacing everything with a file that has no usable trips can only lose data.
        if (normalizedMode === 'replace' && importedSlice.trips.length === 0) {
          return null;
        }

        let importResult: DataImportResult | null = null;

        set((state) => {
          const currentSlice = selectPersistableSlice(state);

          if (normalizedMode === 'replace') {
            importResult = {
              mode: 'replace',
              importedTrips: importedSlice.trips.length,
              importedExpenses: importedSlice.expenses.length,
              importedCategories: importedSlice.categories.length,
              importedMembers: importedSlice.trips.reduce((sum, trip) => sum + (trip.members?.length || 0), 0),
              importedSettlements: importedSlice.settlements.length,
              importedCurrency: importedSlice.currency,
            };

            // Needs to be cast because it doesn't include functions, but the set function merges with the current state (functions remain)
            return importedSlice as Partial<StoreState>;
          }

          const { nextState, result } = mergePersistableState(currentSlice, importedSlice);
          importResult = result;

          const hasChanges =
            result.importedTrips > 0
            || result.importedExpenses > 0
            || result.importedCategories > 0
            || result.importedMembers > 0
            || result.importedSettlements > 0;

          return hasChanges ? (nextState as Partial<StoreState>) : state;
        });

        return importResult;
      },

      // --- Slices Binding
      ...createTripSlice(set, get, api),
      ...createExpenseSlice(set, get, api),
      ...createCategorySlice(set, get, api),
    }),
    {
      name: 'travel-tracker-storage',
      version: STORAGE_VERSION,
      storage: createJSONStorage(() => guardedStorage),
      migrate: (persistedState, version) => {
        // v6 data is already normalized; re-validating it all could only drop records.
        if (version === 6) {
          const { expenseTemplates: _removed, ...rest } = persistedState as Record<string, unknown>;
          return rest as Partial<StoreState>;
        }

        if (version < STORAGE_VERSION) {
          return migratePersistedState(persistedState) as Partial<StoreState>;
        }

        return persistedState as Partial<StoreState>;
      },
      partialize: selectPersistableSlice,
      onRehydrateStorage: () => (_state, error) => {
        if (error) {
          console.error('Failed to load saved trip data', error);
        }

        useTripStore.setState({ _hydrationStatus: error ? 'failed' : 'ready' });
      },
    }
  )
);
