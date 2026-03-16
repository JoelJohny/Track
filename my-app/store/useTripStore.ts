import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CURRENCY, normalizeCurrency } from '../utils/currency';

const STORAGE_VERSION = 4;

export interface Category {
  id: string;
  name: string;
  icon: string; // lucide-react-native icon name
  color: string; // hex color
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amount: number;
  date: string; // ISO string
  categoryId: string;
  note?: string;
  attachments?: ExpenseAttachment[];
  localCurrency?: string;
  localAmount?: number;
  exchangeRate?: number;
  tags?: string[];
}

export interface ExpenseAttachment {
  id: string;
  name: string;
  uri: string;
  mimeType?: string;
  size?: number;
}

export interface Trip {
  id: string;
  title: string;
  startDate: string; // ISO string
  endDate: string; // ISO string
  budget: number;
  image?: string;
  createdAt: string; // ISO string
}

interface TripState {
  trips: Trip[];
  expenses: Expense[];
  categories: Category[];
  currency: string;

  // Temp state for cross-screen communication
  _selectedCategoryId: string | null;
  setSelectedCategoryId: (id: string | null) => void;
  setCurrency: (currency: string) => void;

  // Actions
  addTrip: (trip: Omit<Trip, 'id' | 'createdAt'>) => void;
  updateTrip: (id: string, trip: Partial<Trip>) => void;
  deleteTrip: (id: string) => void;

  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, expense: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;

  addCategory: (category: Omit<Category, 'id'>) => void;

  // Computed helpers to be used inside components
  getTripExpenses: (tripId: string) => Expense[];
  getTripTotalSpent: (tripId: string) => number;
}

type PersistedTripState = {
  trips?: unknown;
  expenses?: unknown;
  categories?: unknown;
  currency?: unknown;
};

// Default categories
const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-food', name: 'Food & Dining', icon: 'Coffee', color: '#F97316' }, // orange
  { id: 'cat-transport', name: 'Transport', icon: 'Bus', color: '#3B82F6' }, // blue
  { id: 'cat-lodging', name: 'Accommodation', icon: 'Bed', color: '#8B5CF6' }, // purple
  { id: 'cat-shopping', name: 'Shopping', icon: 'ShoppingBag', color: '#10B981' }, // green
  { id: 'cat-flight', name: 'Flight', icon: 'Plane', color: '#0EA5E9' }, // light blue
];

const generateId = () => Math.random().toString(36).substring(2, 9) + Date.now().toString(36);

const toNormalizedIso = (value: unknown) => {
  if (typeof value !== 'string') {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
};

const normalizeName = (value: unknown) => {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().replace(/\s+/g, ' ');
};

const normalizeOptionalCurrencyCode = (value: unknown) => {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    return undefined;
  }

  return normalized;
};

const normalizePositiveNumber = (value: unknown) => {
  const numericValue = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return undefined;
  }

  return numericValue;
};

const resolveForeignCurrencyFields = (
  currencyValue: unknown,
  amountValue: unknown,
  rateValue: unknown
) => {
  const localCurrency = normalizeOptionalCurrencyCode(currencyValue);
  const localAmount = normalizePositiveNumber(amountValue);
  const exchangeRate = normalizePositiveNumber(rateValue);

  if (!localCurrency || localAmount === undefined || exchangeRate === undefined) {
    return {
      localCurrency: undefined,
      localAmount: undefined,
      exchangeRate: undefined,
    };
  }

  return {
    localCurrency,
    localAmount,
    exchangeRate,
  };
};

const isValidHexColor = (value: unknown) => {
  if (typeof value !== 'string') {
    return false;
  }

  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
};

const normalizePersistedAttachment = (raw: any): ExpenseAttachment | null => {
  const uri = typeof raw?.uri === 'string' ? raw.uri.trim() : '';
  if (!uri) {
    return null;
  }

  const fallbackName = uri.split('/').pop()?.split('?')[0] || 'Attachment';
  const name = typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : fallbackName;
  const mimeType = typeof raw?.mimeType === 'string' && raw.mimeType.trim()
    ? raw.mimeType.trim()
    : undefined;
  const rawSize = typeof raw?.size === 'number' ? raw.size : Number(raw?.size);

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `att-${generateId()}`,
    name,
    uri,
    mimeType,
    size: Number.isFinite(rawSize) && rawSize >= 0 ? rawSize : undefined,
  };
};

const normalizeExpenseAttachments = (value: unknown): ExpenseAttachment[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const attachments = value
    .map(normalizePersistedAttachment)
    .filter((attachment): attachment is ExpenseAttachment => Boolean(attachment));

  if (attachments.length === 0) {
    return undefined;
  }

  const uniqueAttachments = attachments.filter((attachment, index, all) => {
    return all.findIndex((item) => item.uri === attachment.uri) === index;
  });

  return uniqueAttachments.length > 0 ? uniqueAttachments : undefined;
};

const normalizePersistedCategory = (raw: any): Category | null => {
  const name = normalizeName(raw?.name);
  const icon = normalizeName(raw?.icon);
  const color = typeof raw?.color === 'string' ? raw.color.trim() : '';

  if (!name || !icon || !isValidHexColor(color)) {
    return null;
  }

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `cat-${generateId()}`,
    name,
    icon,
    color,
  };
};

const normalizePersistedTrip = (raw: any): Trip | null => {
  const title = normalizeName(raw?.title);
  const startDate = toNormalizedIso(raw?.startDate);
  const endDate = toNormalizedIso(raw?.endDate);
  const budget = typeof raw?.budget === 'number' ? raw.budget : Number(raw?.budget);
  const createdAt = toNormalizedIso(raw?.createdAt) || new Date().toISOString();

  if (!title || !startDate || !endDate || !Number.isFinite(budget) || budget <= 0) {
    return null;
  }

  if (new Date(startDate).getTime() > new Date(endDate).getTime()) {
    return null;
  }

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `trip-${generateId()}`,
    title,
    startDate,
    endDate,
    budget,
    image: typeof raw?.image === 'string' && raw.image ? raw.image : undefined,
    createdAt,
  };
};

const normalizePersistedExpense = (
  raw: any,
  tripIdSet: Set<string>,
  categoryIdSet: Set<string>
): Expense | null => {
  const tripId = typeof raw?.tripId === 'string' ? raw.tripId : '';
  const categoryId = typeof raw?.categoryId === 'string' ? raw.categoryId : '';
  const date = toNormalizedIso(raw?.date);
  const amount = typeof raw?.amount === 'number' ? raw.amount : Number(raw?.amount);
  const title = normalizeName(raw?.title) || 'Expense';

  if (!tripIdSet.has(tripId) || !categoryIdSet.has(categoryId) || !date) {
    return null;
  }

  if (!Number.isFinite(amount) || amount === 0) {
    return null;
  }

  const foreignCurrency = resolveForeignCurrencyFields(
    raw?.localCurrency,
    raw?.localAmount,
    raw?.exchangeRate
  );

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `exp-${generateId()}`,
    tripId,
    title,
    amount,
    date,
    categoryId,
    note: typeof raw?.note === 'string' ? raw.note.trim() : undefined,
    attachments: normalizeExpenseAttachments(raw?.attachments),
    ...foreignCurrency,
    tags: Array.isArray(raw?.tags) ? raw.tags.filter((t: any): t is string => typeof t === 'string' && t.trim() !== '') : undefined,
  };
};

const migratePersistedState = (persistedState: unknown): Partial<TripState> => {
  const state = (persistedState ?? {}) as PersistedTripState;

  const rawCategories = Array.isArray(state.categories) ? state.categories : [];
  const migratedCategories = rawCategories
    .map(normalizePersistedCategory)
    .filter((category): category is Category => Boolean(category));

  const categoryNameSet = new Set<string>();
  const uniqueCategories = migratedCategories.filter((category) => {
    const key = category.name.toLowerCase();
    if (categoryNameSet.has(key)) {
      return false;
    }
    categoryNameSet.add(key);
    return true;
  });

  const categories = uniqueCategories.length > 0 ? uniqueCategories : DEFAULT_CATEGORIES;
  const categoryIdSet = new Set(categories.map((category) => category.id));

  const rawTrips = Array.isArray(state.trips) ? state.trips : [];
  const trips = rawTrips
    .map(normalizePersistedTrip)
    .filter((trip): trip is Trip => Boolean(trip));
  const tripIdSet = new Set(trips.map((trip) => trip.id));

  const rawExpenses = Array.isArray(state.expenses) ? state.expenses : [];
  const expenses = rawExpenses
    .map((expense) => normalizePersistedExpense(expense, tripIdSet, categoryIdSet))
    .filter((expense): expense is Expense => Boolean(expense));

  return {
    trips,
    expenses,
    categories,
    currency: normalizeCurrency(
      typeof state.currency === 'string' ? state.currency : DEFAULT_CURRENCY
    ),
  };
};

export const useTripStore = create<TripState>()(
  persist(
    (set, get) => ({
      trips: [],
      expenses: [],
      categories: DEFAULT_CATEGORIES,
      currency: DEFAULT_CURRENCY,

      _selectedCategoryId: null,
      setSelectedCategoryId: (id) => set({ _selectedCategoryId: id }),
      setCurrency: (currency) => set({ currency: normalizeCurrency(currency) }),

      addTrip: (tripData) => set((state) => {
        const title = normalizeName(tripData.title);
        const startDate = toNormalizedIso(tripData.startDate);
        const endDate = toNormalizedIso(tripData.endDate);
        const budget = Number(tripData.budget);

        if (!title || !startDate || !endDate || !Number.isFinite(budget) || budget <= 0) {
          return state;
        }

        if (new Date(startDate).getTime() > new Date(endDate).getTime()) {
          return state;
        }

        return {
          trips: [
            ...state.trips,
            {
              id: `trip-${generateId()}`,
              title,
              startDate,
              endDate,
              budget,
              image: typeof tripData.image === 'string' ? tripData.image : undefined,
              createdAt: new Date().toISOString(),
            }
          ]
        };
      }),

      updateTrip: (id, tripData) => set((state) => {
        const existingTrip = state.trips.find((trip) => trip.id === id);
        if (!existingTrip) {
          return state;
        }

        const nextTitle = typeof tripData.title === 'string'
          ? normalizeName(tripData.title)
          : existingTrip.title;
        const nextStartDate = tripData.startDate ? toNormalizedIso(tripData.startDate) : existingTrip.startDate;
        const nextEndDate = tripData.endDate ? toNormalizedIso(tripData.endDate) : existingTrip.endDate;
        const nextBudget = tripData.budget === undefined ? existingTrip.budget : Number(tripData.budget);

        if (!nextTitle || !nextStartDate || !nextEndDate || !Number.isFinite(nextBudget) || nextBudget <= 0) {
          return state;
        }

        if (new Date(nextStartDate).getTime() > new Date(nextEndDate).getTime()) {
          return state;
        }

        return {
          trips: state.trips.map((trip) => {
            if (trip.id !== id) {
              return trip;
            }

            return {
              ...trip,
              ...tripData,
              title: nextTitle,
              startDate: nextStartDate,
              endDate: nextEndDate,
              budget: nextBudget,
              image: typeof tripData.image === 'string' ? tripData.image : trip.image,
            };
          })
        };
      }),

      deleteTrip: (id) => set((state) => {
        const hasTrip = state.trips.some((trip) => trip.id === id);
        if (!hasTrip) {
          return state;
        }

        return {
          trips: state.trips.filter(t => t.id !== id),
          // also delete cascading expenses
          expenses: state.expenses.filter(e => e.tripId !== id)
        };
      }),

      addExpense: (expenseData) => set((state) => {
        const hasTrip = state.trips.some((trip) => trip.id === expenseData.tripId);
        const hasCategory = state.categories.some((category) => category.id === expenseData.categoryId);
        const amount = Number(expenseData.amount);
        const date = toNormalizedIso(expenseData.date);
        const title = normalizeName(expenseData.title) || 'Expense';
        const attachments = normalizeExpenseAttachments(expenseData.attachments);
        const foreignCurrency = resolveForeignCurrencyFields(
          expenseData.localCurrency,
          expenseData.localAmount,
          expenseData.exchangeRate
        );

        if (!hasTrip || !hasCategory || !date || !Number.isFinite(amount) || amount === 0) {
          return state;
        }

        return {
          expenses: [
            ...state.expenses,
            {
              id: `exp-${generateId()}`,
              tripId: expenseData.tripId,
              categoryId: expenseData.categoryId,
              title,
              amount,
              date,
              note: typeof expenseData.note === 'string' ? expenseData.note.trim() : undefined,
              attachments,
              ...foreignCurrency,
              tags: expenseData.tags,
            }
          ]
        };
      }),

      updateExpense: (id, expenseData) => set((state) => {
        const existingExpense = state.expenses.find((expense) => expense.id === id);
        if (!existingExpense) {
          return state;
        }

        const nextTripId = typeof expenseData.tripId === 'string' ? expenseData.tripId : existingExpense.tripId;
        const nextCategoryId = typeof expenseData.categoryId === 'string' ? expenseData.categoryId : existingExpense.categoryId;
        const nextAmount = expenseData.amount === undefined ? existingExpense.amount : Number(expenseData.amount);
        const nextDate = expenseData.date ? toNormalizedIso(expenseData.date) : existingExpense.date;
        const nextTitle = typeof expenseData.title === 'string'
          ? normalizeName(expenseData.title) || 'Expense'
          : existingExpense.title;
        const nextAttachments = expenseData.attachments === undefined
          ? existingExpense.attachments
          : normalizeExpenseAttachments(expenseData.attachments);
        const hasLocalCurrencyUpdate = Object.prototype.hasOwnProperty.call(expenseData, 'localCurrency');
        const hasLocalAmountUpdate = Object.prototype.hasOwnProperty.call(expenseData, 'localAmount');
        const hasExchangeRateUpdate = Object.prototype.hasOwnProperty.call(expenseData, 'exchangeRate');
        const hasForeignCurrencyUpdate = hasLocalCurrencyUpdate || hasLocalAmountUpdate || hasExchangeRateUpdate;
        const foreignCurrency = hasForeignCurrencyUpdate
          ? resolveForeignCurrencyFields(
            hasLocalCurrencyUpdate ? expenseData.localCurrency : existingExpense.localCurrency,
            hasLocalAmountUpdate ? expenseData.localAmount : existingExpense.localAmount,
            hasExchangeRateUpdate ? expenseData.exchangeRate : existingExpense.exchangeRate,
          )
          : {
            localCurrency: existingExpense.localCurrency,
            localAmount: existingExpense.localAmount,
            exchangeRate: existingExpense.exchangeRate,
          };

        const hasTrip = state.trips.some((trip) => trip.id === nextTripId);
        const hasCategory = state.categories.some((category) => category.id === nextCategoryId);

        if (!hasTrip || !hasCategory || !nextDate || !Number.isFinite(nextAmount) || nextAmount === 0 || !nextTitle) {
          return state;
        }

        return {
          expenses: state.expenses.map((expense) => {
            if (expense.id !== id) {
              return expense;
            }

            return {
              ...expense,
              ...expenseData,
              tripId: nextTripId,
              categoryId: nextCategoryId,
              amount: nextAmount,
              date: nextDate,
              title: nextTitle,
              note: typeof expenseData.note === 'string' ? expenseData.note.trim() : expense.note,
              attachments: nextAttachments,
              ...foreignCurrency,
              tags: expenseData.tags !== undefined ? expenseData.tags : expense.tags,
            };
          })
        };
      }),

      deleteExpense: (id) => set((state) => {
        if (!state.expenses.some((expense) => expense.id === id)) {
          return state;
        }

        return {
          expenses: state.expenses.filter(e => e.id !== id)
        };
      }),

      addCategory: (categoryData) => set((state) => {
        const name = normalizeName(categoryData.name);
        const icon = normalizeName(categoryData.icon);
        const color = typeof categoryData.color === 'string' ? categoryData.color.trim() : '';

        if (!name || !icon || !isValidHexColor(color)) {
          return state;
        }

        const alreadyExists = state.categories.some(
          (category) => category.name.toLowerCase() === name.toLowerCase()
        );

        if (alreadyExists) {
          return state;
        }

        return {
          categories: [
            ...state.categories,
            {
              id: `cat-${generateId()}`,
              name,
              icon,
              color,
            }
          ]
        };
      }),

      getTripExpenses: (tripId) => {
        return get().expenses.filter(e => e.tripId === tripId).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      },

      getTripTotalSpent: (tripId) => {
        return get().expenses.filter(e => e.tripId === tripId).reduce((total, exp) => total + exp.amount, 0);
      }
    }),
    {
      name: 'travel-tracker-storage',
      version: STORAGE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: (persistedState, version) => {
        if (version < STORAGE_VERSION) {
          return migratePersistedState(persistedState);
        }

        return persistedState as Partial<TripState>;
      },
      partialize: (state) => ({
        trips: state.trips,
        expenses: state.expenses,
        categories: state.categories,
        currency: state.currency,
      }),
    }
  )
);
