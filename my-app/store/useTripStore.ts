import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CURRENCY, normalizeCurrency } from '../utils/currency';

const STORAGE_VERSION = 5;
const EXPORT_FORMAT_VERSION = 2;

export type DataImportMode = 'merge' | 'replace';

export type ExpenseEntryType = 'expense' | 'refund';

export interface TripMember {
  id: string;
  name: string;
  addedAt: string; // ISO string
}

export interface ExpenseSplitShare {
  memberId: string;
  amount: number;
}

export interface SettlementRecord {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  date: string; // ISO string
}

export interface SettlementSuggestion {
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  amount: number;
}

export interface MemberSettlementBalance {
  memberId: string;
  memberName: string;
  balance: number;
}

export interface TripSettlementSummary {
  memberBalances: MemberSettlementBalance[];
  suggestions: SettlementSuggestion[];
  unassignedExpenseCount: number;
}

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
  paidByMemberId?: string;
  splitShares?: ExpenseSplitShare[];
}

export interface ExpenseTemplate {
  id: string;
  name: string;
  title: string;
  amount: number;
  entryType: ExpenseEntryType;
  categoryId: string;
  note?: string;
  localCurrency?: string;
  localAmount?: number;
  exchangeRate?: number;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  lastUsedAt?: string;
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
  members?: TripMember[];
}

export interface DataTransferPayload {
  app: 'triptrack';
  formatVersion: number;
  exportedAt: string;
  trips: Trip[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  expenseTemplates: ExpenseTemplate[];
  categories: Category[];
  currency: string;
}

export interface DataImportResult {
  mode: DataImportMode;
  importedTrips: number;
  importedExpenses: number;
  importedExpenseTemplates: number;
  importedCategories: number;
  importedCurrency: string;
}

interface TripState {
  trips: Trip[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  expenseTemplates: ExpenseTemplate[];
  categories: Category[];
  currency: string;

  // Temp state for cross-screen communication
  _selectedCategoryId: string | null;
  setSelectedCategoryId: (id: string | null) => void;
  setCurrency: (currency: string) => void;
  buildDataTransferPayload: () => DataTransferPayload;
  importDataTransferPayload: (payload: unknown, mode?: DataImportMode) => DataImportResult | null;

  // Actions
  addTrip: (trip: Omit<Trip, 'id' | 'createdAt'>) => void;
  updateTrip: (id: string, trip: Partial<Trip>) => void;
  deleteTrip: (id: string) => void;

  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, expense: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;

  addTripMember: (tripId: string, memberName: string) => TripMember | null;
  removeTripMember: (tripId: string, memberId: string) => boolean;
  addSettlement: (
    settlement: Omit<SettlementRecord, 'id' | 'date'> & { date?: string }
  ) => SettlementRecord | null;
  getTripSettlementSummary: (tripId: string) => TripSettlementSummary;

  addExpenseTemplate: (template: Omit<ExpenseTemplate, 'id' | 'createdAt' | 'updatedAt' | 'lastUsedAt'>) => void;
  deleteExpenseTemplate: (id: string) => void;
  touchExpenseTemplate: (id: string) => void;

  addCategory: (category: Omit<Category, 'id'>) => void;

  // Computed helpers to be used inside components
  getTripExpenses: (tripId: string) => Expense[];
  getTripTotalSpent: (tripId: string) => number;
}

type PersistedTripState = {
  trips?: unknown;
  expenses?: unknown;
  settlements?: unknown;
  expenseTemplates?: unknown;
  categories?: unknown;
  currency?: unknown;
};

type PersistableStateSlice = {
  trips: Trip[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  expenseTemplates: ExpenseTemplate[];
  categories: Category[];
  currency: string;
};

const dedupeById = <T extends { id: string }>(items: T[]) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) {
      return false;
    }

    seen.add(item.id);
    return true;
  });
};

const hasImportCollections = (value: unknown) => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return ['trips', 'expenses', 'settlements', 'expenseTemplates', 'categories'].some((key) => {
    return Array.isArray(candidate[key]);
  });
};

const buildTripMergeKey = (trip: Trip) => {
  return `${trip.title.toLowerCase()}|${trip.startDate}|${trip.endDate}|${trip.budget.toFixed(2)}`;
};

const buildTemplateMergeKey = (template: ExpenseTemplate) => {
  return template.name.toLowerCase();
};

const buildExpenseMergeKey = (expense: Expense) => {
  const normalizedNote = typeof expense.note === 'string' ? expense.note.trim().toLowerCase() : '';
  return `${expense.tripId}|${expense.categoryId}|${expense.title.toLowerCase()}|${expense.amount.toFixed(2)}|${expense.date}|${normalizedNote}`;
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

const toMinorUnits = (amount: number) => Math.round(amount * 100);

const fromMinorUnits = (amount: number) => Number((amount / 100).toFixed(2));

const createTripMemberMapKey = (tripId: string, memberId: string) => `${tripId}:${memberId}`;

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

const normalizeEntryType = (value: unknown): ExpenseEntryType => {
  return value === 'refund' ? 'refund' : 'expense';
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

const normalizePersistedTripMember = (raw: any): TripMember | null => {
  const name = normalizeName(raw?.name);
  const addedAt = toNormalizedIso(raw?.addedAt) || new Date().toISOString();

  if (!name) {
    return null;
  }

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `member-${generateId()}`,
    name,
    addedAt,
  };
};

const normalizeTripMembers = (value: unknown): TripMember[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const members = value
    .map(normalizePersistedTripMember)
    .filter((member): member is TripMember => Boolean(member));

  if (members.length === 0) {
    return undefined;
  }

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const uniqueMembers = members.filter((member) => {
    const normalizedName = member.name.toLowerCase();
    if (seenIds.has(member.id) || seenNames.has(normalizedName)) {
      return false;
    }

    seenIds.add(member.id);
    seenNames.add(normalizedName);
    return true;
  });

  return uniqueMembers.length > 0 ? uniqueMembers : undefined;
};

const normalizeExpenseSplitShares = (
  value: unknown,
  memberIdSet?: Set<string>
): ExpenseSplitShare[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const mergedShares = new Map<string, number>();

  value.forEach((raw) => {
    const memberId = typeof raw?.memberId === 'string' ? raw.memberId : '';
    const amount = normalizePositiveNumber(raw?.amount);

    if (!memberId || amount === undefined) {
      return;
    }

    if (memberIdSet && !memberIdSet.has(memberId)) {
      return;
    }

    mergedShares.set(memberId, (mergedShares.get(memberId) || 0) + amount);
  });

  if (mergedShares.size === 0) {
    return undefined;
  }

  const normalizedShares = Array.from(mergedShares.entries())
    .map(([memberId, amount]) => ({
      memberId,
      amount: Number(amount.toFixed(2)),
    }))
    .filter((share) => share.amount > 0);

  if (normalizedShares.length === 0) {
    return undefined;
  }

  const totalAmount = normalizedShares.reduce((sum, share) => sum + share.amount, 0);
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    return undefined;
  }

  return normalizedShares;
};

const resolveExpenseGroupFields = (
  paidByValue: unknown,
  splitSharesValue: unknown,
  memberIdSet?: Set<string>
) => {
  const paidByMemberId = typeof paidByValue === 'string' ? paidByValue : '';
  const splitShares = normalizeExpenseSplitShares(splitSharesValue, memberIdSet);

  if (!memberIdSet || memberIdSet.size === 0 || !paidByMemberId || !memberIdSet.has(paidByMemberId) || !splitShares) {
    return {
      paidByMemberId: undefined,
      splitShares: undefined,
    };
  }

  return {
    paidByMemberId,
    splitShares,
  };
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

const normalizePersistedTemplate = (
  raw: any,
  categoryIdSet: Set<string>
): ExpenseTemplate | null => {
  const name = normalizeName(raw?.name);
  const title = normalizeName(raw?.title) || 'Expense';
  const categoryId = typeof raw?.categoryId === 'string' ? raw.categoryId : '';
  const amount = normalizePositiveNumber(raw?.amount);
  const createdAt = toNormalizedIso(raw?.createdAt) || new Date().toISOString();
  const updatedAt = toNormalizedIso(raw?.updatedAt) || createdAt;
  const lastUsedAt = toNormalizedIso(raw?.lastUsedAt) || undefined;

  if (!name || !categoryIdSet.has(categoryId) || amount === undefined) {
    return null;
  }

  const foreignCurrency = resolveForeignCurrencyFields(
    raw?.localCurrency,
    raw?.localAmount,
    raw?.exchangeRate
  );

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `tpl-${generateId()}`,
    name,
    title,
    amount,
    entryType: normalizeEntryType(raw?.entryType),
    categoryId,
    note: typeof raw?.note === 'string' ? raw.note.trim() : undefined,
    ...foreignCurrency,
    tags: Array.isArray(raw?.tags) ? raw.tags.filter((tag: any): tag is string => typeof tag === 'string' && tag.trim() !== '') : undefined,
    createdAt,
    updatedAt,
    lastUsedAt,
  };
};

const normalizePersistedTrip = (raw: any): Trip | null => {
  const title = normalizeName(raw?.title);
  const startDate = toNormalizedIso(raw?.startDate);
  const endDate = toNormalizedIso(raw?.endDate);
  const budget = typeof raw?.budget === 'number' ? raw.budget : Number(raw?.budget);
  const createdAt = toNormalizedIso(raw?.createdAt) || new Date().toISOString();
  const members = normalizeTripMembers(raw?.members);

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
    members,
  };
};

const normalizePersistedExpense = (
  raw: any,
  tripIdSet: Set<string>,
  categoryIdSet: Set<string>,
  tripMemberIdSetByTripId: Map<string, Set<string>>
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
  const tripMemberIdSet = tripMemberIdSetByTripId.get(tripId);
  const groupFields = resolveExpenseGroupFields(
    raw?.paidByMemberId,
    raw?.splitShares,
    tripMemberIdSet,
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
    ...groupFields,
  };
};

const normalizePersistedSettlement = (
  raw: any,
  tripIdSet: Set<string>,
  tripMemberIdSetByTripId: Map<string, Set<string>>
): SettlementRecord | null => {
  const tripId = typeof raw?.tripId === 'string' ? raw.tripId : '';
  const fromMemberId = typeof raw?.fromMemberId === 'string' ? raw.fromMemberId : '';
  const toMemberId = typeof raw?.toMemberId === 'string' ? raw.toMemberId : '';
  const amount = normalizePositiveNumber(raw?.amount);
  const date = toNormalizedIso(raw?.date) || new Date().toISOString();

  if (!tripIdSet.has(tripId) || !fromMemberId || !toMemberId || fromMemberId === toMemberId || amount === undefined) {
    return null;
  }

  const memberIdSet = tripMemberIdSetByTripId.get(tripId);
  if (!memberIdSet || !memberIdSet.has(fromMemberId) || !memberIdSet.has(toMemberId)) {
    return null;
  }

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `stl-${generateId()}`,
    tripId,
    fromMemberId,
    toMemberId,
    amount,
    date,
  };
};

const buildTripSettlementSummary = (
  trip: Trip | undefined,
  expenses: Expense[],
  settlements: SettlementRecord[]
): TripSettlementSummary => {
  const members = trip?.members || [];
  if (!trip || members.length === 0) {
    return {
      memberBalances: [],
      suggestions: [],
      unassignedExpenseCount: 0,
    };
  }

  const memberById = new Map(members.map((member) => [member.id, member]));
  const memberBalanceById = new Map<string, number>(members.map((member) => [member.id, 0]));

  let unassignedExpenseCount = 0;

  expenses
    .filter((expense) => expense.tripId === trip.id)
    .forEach((expense) => {
      const paidByMemberId = expense.paidByMemberId;
      const splitShares = expense.splitShares;

      if (!paidByMemberId || !memberById.has(paidByMemberId) || !splitShares || splitShares.length === 0) {
        unassignedExpenseCount += 1;
        return;
      }

      const normalizedSplitShares = splitShares
        .map((share) => {
          if (!memberById.has(share.memberId)) {
            return null;
          }

          const shareInMinorUnits = toMinorUnits(share.amount);
          if (shareInMinorUnits <= 0) {
            return null;
          }

          return {
            memberId: share.memberId,
            amount: shareInMinorUnits,
          };
        })
        .filter((share): share is { memberId: string; amount: number } => Boolean(share));

      if (normalizedSplitShares.length === 0) {
        unassignedExpenseCount += 1;
        return;
      }

      const totalSplitAmount = normalizedSplitShares.reduce((sum, share) => sum + share.amount, 0);
      if (totalSplitAmount <= 0) {
        unassignedExpenseCount += 1;
        return;
      }

      const payerBalance = memberBalanceById.get(paidByMemberId) || 0;

      if (expense.amount < 0) {
        memberBalanceById.set(paidByMemberId, payerBalance - totalSplitAmount);
        normalizedSplitShares.forEach((share) => {
          const currentBalance = memberBalanceById.get(share.memberId) || 0;
          memberBalanceById.set(share.memberId, currentBalance + share.amount);
        });
        return;
      }

      memberBalanceById.set(paidByMemberId, payerBalance + totalSplitAmount);
      normalizedSplitShares.forEach((share) => {
        const currentBalance = memberBalanceById.get(share.memberId) || 0;
        memberBalanceById.set(share.memberId, currentBalance - share.amount);
      });
    });

  settlements
    .filter((settlement) => settlement.tripId === trip.id)
    .forEach((settlement) => {
      if (!memberById.has(settlement.fromMemberId) || !memberById.has(settlement.toMemberId)) {
        return;
      }

      const amount = toMinorUnits(settlement.amount);
      if (amount <= 0) {
        return;
      }

      memberBalanceById.set(
        settlement.fromMemberId,
        (memberBalanceById.get(settlement.fromMemberId) || 0) + amount,
      );
      memberBalanceById.set(
        settlement.toMemberId,
        (memberBalanceById.get(settlement.toMemberId) || 0) - amount,
      );
    });

  const memberBalances: MemberSettlementBalance[] = members.map((member) => ({
    memberId: member.id,
    memberName: member.name,
    balance: fromMinorUnits(memberBalanceById.get(member.id) || 0),
  }));

  const creditors = memberBalances
    .map((member) => ({
      memberId: member.memberId,
      memberName: member.memberName,
      balance: toMinorUnits(member.balance),
    }))
    .filter((member) => member.balance > 0)
    .sort((a, b) => b.balance - a.balance);

  const debtors = memberBalances
    .map((member) => ({
      memberId: member.memberId,
      memberName: member.memberName,
      balance: toMinorUnits(member.balance),
    }))
    .filter((member) => member.balance < 0)
    .sort((a, b) => a.balance - b.balance);

  const suggestions: SettlementSuggestion[] = [];
  let creditorIndex = 0;
  let debtorIndex = 0;

  while (creditorIndex < creditors.length && debtorIndex < debtors.length) {
    const creditor = creditors[creditorIndex];
    const debtor = debtors[debtorIndex];

    const transferAmount = Math.min(creditor.balance, Math.abs(debtor.balance));

    if (transferAmount > 0) {
      suggestions.push({
        fromMemberId: debtor.memberId,
        fromMemberName: debtor.memberName,
        toMemberId: creditor.memberId,
        toMemberName: creditor.memberName,
        amount: fromMinorUnits(transferAmount),
      });
    }

    creditor.balance -= transferAmount;
    debtor.balance += transferAmount;

    if (creditor.balance <= 0) {
      creditorIndex += 1;
    }

    if (debtor.balance >= 0) {
      debtorIndex += 1;
    }
  }

  return {
    memberBalances,
    suggestions,
    unassignedExpenseCount,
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
  const tripMemberIdSetByTripId = new Map<string, Set<string>>(
    trips.map((trip) => [trip.id, new Set((trip.members || []).map((member) => member.id))])
  );

  const rawExpenses = Array.isArray(state.expenses) ? state.expenses : [];
  const expenses = rawExpenses
    .map((expense) => normalizePersistedExpense(expense, tripIdSet, categoryIdSet, tripMemberIdSetByTripId))
    .filter((expense): expense is Expense => Boolean(expense));

  const rawSettlements = Array.isArray(state.settlements) ? state.settlements : [];
  const settlements = rawSettlements
    .map((settlement) => normalizePersistedSettlement(settlement, tripIdSet, tripMemberIdSetByTripId))
    .filter((settlement): settlement is SettlementRecord => Boolean(settlement));

  const rawTemplates = Array.isArray(state.expenseTemplates) ? state.expenseTemplates : [];
  const expenseTemplates = rawTemplates
    .map((template) => normalizePersistedTemplate(template, categoryIdSet))
    .filter((template): template is ExpenseTemplate => Boolean(template))
    .filter((template, index, all) => {
      return all.findIndex((item) => item.name.toLowerCase() === template.name.toLowerCase()) === index;
    })
    .sort((a, b) => {
      const left = new Date(b.lastUsedAt || b.updatedAt).getTime();
      const right = new Date(a.lastUsedAt || a.updatedAt).getTime();
      return left - right;
    });

  return {
    trips,
    expenses,
    settlements,
    expenseTemplates,
    categories,
    currency: normalizeCurrency(
      typeof state.currency === 'string' ? state.currency : DEFAULT_CURRENCY
    ),
  };
};

const toPersistableStateSlice = (persistedState: unknown): PersistableStateSlice => {
  const migrated = migratePersistedState(persistedState);

  return {
    trips: dedupeById(Array.isArray(migrated.trips) ? migrated.trips : []),
    expenses: dedupeById(Array.isArray(migrated.expenses) ? migrated.expenses : []),
    settlements: dedupeById(Array.isArray(migrated.settlements) ? migrated.settlements : []),
    expenseTemplates: dedupeById(
      Array.isArray(migrated.expenseTemplates) ? migrated.expenseTemplates : []
    ),
    categories: dedupeById(Array.isArray(migrated.categories) ? migrated.categories : DEFAULT_CATEGORIES),
    currency: normalizeCurrency(
      typeof migrated.currency === 'string' ? migrated.currency : DEFAULT_CURRENCY
    ),
  };
};

const mergeTripMembersForImport = (
  existingTrip: Trip,
  importedTrip: Trip,
  tripMemberIdMap: Map<string, string>
): Trip => {
  const importedMembers = importedTrip.members || [];
  if (importedMembers.length === 0) {
    return existingTrip;
  }

  const existingMembers = existingTrip.members || [];
  const membersById = new Map(existingMembers.map((member) => [member.id, member]));
  const membersByName = new Map(existingMembers.map((member) => [member.name.toLowerCase(), member]));
  const mergedMembers = [...existingMembers];
  let hasChanges = false;

  importedMembers.forEach((importedMember) => {
    const mapKey = createTripMemberMapKey(importedTrip.id, importedMember.id);
    const existingById = membersById.get(importedMember.id);
    if (existingById) {
      tripMemberIdMap.set(mapKey, existingById.id);
      return;
    }

    const existingByName = membersByName.get(importedMember.name.toLowerCase());
    if (existingByName) {
      tripMemberIdMap.set(mapKey, existingByName.id);
      return;
    }

    mergedMembers.push(importedMember);
    membersById.set(importedMember.id, importedMember);
    membersByName.set(importedMember.name.toLowerCase(), importedMember);
    tripMemberIdMap.set(mapKey, importedMember.id);
    hasChanges = true;
  });

  if (!hasChanges) {
    return existingTrip;
  }

  return {
    ...existingTrip,
    members: mergedMembers,
  };
};

const resolveMappedMemberIdForImport = (
  sourceTripId: string,
  sourceMemberId: string | undefined,
  mappedTripId: string,
  tripById: Map<string, Trip>,
  tripMemberIdMap: Map<string, string>
) => {
  if (!sourceMemberId) {
    return undefined;
  }

  const mappedMemberId = tripMemberIdMap.get(createTripMemberMapKey(sourceTripId, sourceMemberId));
  if (mappedMemberId) {
    return mappedMemberId;
  }

  const mappedTrip = tripById.get(mappedTripId);
  if (!mappedTrip?.members?.length) {
    return undefined;
  }

  return mappedTrip.members.some((member) => member.id === sourceMemberId)
    ? sourceMemberId
    : undefined;
};

const buildSettlementMergeKey = (settlement: SettlementRecord) => {
  return `${settlement.tripId}|${settlement.fromMemberId}|${settlement.toMemberId}|${settlement.amount.toFixed(2)}|${settlement.date}`;
};

const mergePersistableState = (
  current: PersistableStateSlice,
  imported: PersistableStateSlice
): { nextState: PersistableStateSlice; result: DataImportResult } => {
  const nextCategories = [...current.categories];
  const nextTrips = [...current.trips];
  const nextExpenseTemplates = [...current.expenseTemplates];
  const nextExpenses = [...current.expenses];
  const nextSettlements = [...current.settlements];

  const categoryIdMap = new Map<string, string>();
  const categoryById = new Map(nextCategories.map((category) => [category.id, category]));
  const categoryByName = new Map(nextCategories.map((category) => [category.name.toLowerCase(), category]));
  let importedCategories = 0;

  imported.categories.forEach((category) => {
    const existingById = categoryById.get(category.id);
    if (existingById) {
      categoryIdMap.set(category.id, existingById.id);
      return;
    }

    const existingByName = categoryByName.get(category.name.toLowerCase());
    if (existingByName) {
      categoryIdMap.set(category.id, existingByName.id);
      return;
    }

    nextCategories.push(category);
    categoryById.set(category.id, category);
    categoryByName.set(category.name.toLowerCase(), category);
    categoryIdMap.set(category.id, category.id);
    importedCategories += 1;
  });

  const tripIdMap = new Map<string, string>();
  const tripMemberIdMap = new Map<string, string>();
  const tripById = new Map(nextTrips.map((trip) => [trip.id, trip]));
  const tripByMergeKey = new Map(nextTrips.map((trip) => [buildTripMergeKey(trip), trip]));
  let importedTrips = 0;

  imported.trips.forEach((trip) => {
    const mergeIntoTrip = (targetTrip: Trip) => {
      const mergedTrip = mergeTripMembersForImport(targetTrip, trip, tripMemberIdMap);
      if (mergedTrip !== targetTrip) {
        const targetIndex = nextTrips.findIndex((item) => item.id === targetTrip.id);
        if (targetIndex >= 0) {
          nextTrips[targetIndex] = mergedTrip;
        }
        tripById.set(mergedTrip.id, mergedTrip);
        tripByMergeKey.set(buildTripMergeKey(mergedTrip), mergedTrip);
      }

      tripIdMap.set(trip.id, targetTrip.id);
    };

    const existingById = tripById.get(trip.id);
    if (existingById) {
      mergeIntoTrip(existingById);
      return;
    }

    const mergeKey = buildTripMergeKey(trip);
    const existingByMergeKey = tripByMergeKey.get(mergeKey);
    if (existingByMergeKey) {
      mergeIntoTrip(existingByMergeKey);
      return;
    }

    nextTrips.push(trip);
    tripById.set(trip.id, trip);
    tripByMergeKey.set(mergeKey, trip);
    tripIdMap.set(trip.id, trip.id);
    (trip.members || []).forEach((member) => {
      tripMemberIdMap.set(createTripMemberMapKey(trip.id, member.id), member.id);
    });
    importedTrips += 1;
  });

  const categoryIdSet = new Set(nextCategories.map((category) => category.id));
  const templateById = new Set(nextExpenseTemplates.map((template) => template.id));
  const templateByMergeKey = new Set(nextExpenseTemplates.map(buildTemplateMergeKey));
  let importedExpenseTemplates = 0;

  imported.expenseTemplates.forEach((template) => {
    const mappedCategoryId = categoryIdMap.get(template.categoryId) || template.categoryId;

    if (!categoryIdSet.has(mappedCategoryId)) {
      return;
    }

    const mergeKey = buildTemplateMergeKey(template);
    if (templateById.has(template.id) || templateByMergeKey.has(mergeKey)) {
      return;
    }

    const nextTemplate: ExpenseTemplate = {
      ...template,
      categoryId: mappedCategoryId,
    };

    nextExpenseTemplates.push(nextTemplate);
    templateById.add(nextTemplate.id);
    templateByMergeKey.add(mergeKey);
    importedExpenseTemplates += 1;
  });

  const tripIdSet = new Set(nextTrips.map((trip) => trip.id));
  const expenseById = new Set(nextExpenses.map((expense) => expense.id));
  const expenseByMergeKey = new Set(nextExpenses.map(buildExpenseMergeKey));
  let importedExpenses = 0;

  imported.expenses.forEach((expense) => {
    const mappedTripId = tripIdMap.get(expense.tripId) || expense.tripId;
    const mappedCategoryId = categoryIdMap.get(expense.categoryId) || expense.categoryId;

    if (!tripIdSet.has(mappedTripId) || !categoryIdSet.has(mappedCategoryId)) {
      return;
    }

    const mappedTrip = tripById.get(mappedTripId);
    const mappedTripMemberIdSet = new Set((mappedTrip?.members || []).map((member) => member.id));
    const mappedPaidByMemberId = resolveMappedMemberIdForImport(
      expense.tripId,
      expense.paidByMemberId,
      mappedTripId,
      tripById,
      tripMemberIdMap,
    );
    const mappedSplitShares = normalizeExpenseSplitShares(
      (expense.splitShares || []).map((share) => ({
        memberId: resolveMappedMemberIdForImport(
          expense.tripId,
          share.memberId,
          mappedTripId,
          tripById,
          tripMemberIdMap,
        ),
        amount: share.amount,
      })),
      mappedTripMemberIdSet,
    );

    const nextExpense: Expense = {
      ...expense,
      tripId: mappedTripId,
      categoryId: mappedCategoryId,
      paidByMemberId: mappedPaidByMemberId && mappedSplitShares ? mappedPaidByMemberId : undefined,
      splitShares: mappedPaidByMemberId && mappedSplitShares ? mappedSplitShares : undefined,
    };

    if (expenseById.has(nextExpense.id)) {
      return;
    }

    const mergeKey = buildExpenseMergeKey(nextExpense);
    if (expenseByMergeKey.has(mergeKey)) {
      return;
    }

    nextExpenses.push(nextExpense);
    expenseById.add(nextExpense.id);
    expenseByMergeKey.add(mergeKey);
    importedExpenses += 1;
  });

  const settlementById = new Set(nextSettlements.map((settlement) => settlement.id));
  const settlementByMergeKey = new Set(nextSettlements.map(buildSettlementMergeKey));

  imported.settlements.forEach((settlement) => {
    const mappedTripId = tripIdMap.get(settlement.tripId) || settlement.tripId;
    if (!tripIdSet.has(mappedTripId)) {
      return;
    }

    const mappedFromMemberId = resolveMappedMemberIdForImport(
      settlement.tripId,
      settlement.fromMemberId,
      mappedTripId,
      tripById,
      tripMemberIdMap,
    );
    const mappedToMemberId = resolveMappedMemberIdForImport(
      settlement.tripId,
      settlement.toMemberId,
      mappedTripId,
      tripById,
      tripMemberIdMap,
    );
    const amount = normalizePositiveNumber(settlement.amount);
    const date = toNormalizedIso(settlement.date);

    if (!mappedFromMemberId || !mappedToMemberId || mappedFromMemberId === mappedToMemberId || amount === undefined || !date) {
      return;
    }

    const nextSettlement: SettlementRecord = {
      ...settlement,
      tripId: mappedTripId,
      fromMemberId: mappedFromMemberId,
      toMemberId: mappedToMemberId,
      amount,
      date,
    };

    if (settlementById.has(nextSettlement.id)) {
      return;
    }

    const mergeKey = buildSettlementMergeKey(nextSettlement);
    if (settlementByMergeKey.has(mergeKey)) {
      return;
    }

    nextSettlements.push(nextSettlement);
    settlementById.add(nextSettlement.id);
    settlementByMergeKey.add(mergeKey);
  });

  nextExpenseTemplates.sort((a, b) => {
    return new Date(b.lastUsedAt || b.updatedAt).getTime() - new Date(a.lastUsedAt || a.updatedAt).getTime();
  });

  return {
    nextState: {
      trips: nextTrips,
      expenses: nextExpenses,
      settlements: nextSettlements,
      expenseTemplates: nextExpenseTemplates,
      categories: nextCategories,
      currency: current.currency,
    },
    result: {
      mode: 'merge',
      importedTrips,
      importedExpenses,
      importedExpenseTemplates,
      importedCategories,
      importedCurrency: imported.currency,
    },
  };
};

export const useTripStore = create<TripState>()(
  persist(
    (set, get) => ({
      trips: [],
      expenses: [],
      settlements: [],
      expenseTemplates: [],
      categories: DEFAULT_CATEGORIES,
      currency: DEFAULT_CURRENCY,

      _selectedCategoryId: null,
      setSelectedCategoryId: (id) => set({ _selectedCategoryId: id }),
      setCurrency: (currency) => set({ currency: normalizeCurrency(currency) }),
      buildDataTransferPayload: () => {
        const state = get();

        return {
          app: 'triptrack',
          formatVersion: EXPORT_FORMAT_VERSION,
          exportedAt: new Date().toISOString(),
          trips: state.trips,
          expenses: state.expenses,
          settlements: state.settlements,
          expenseTemplates: state.expenseTemplates,
          categories: state.categories,
          currency: state.currency,
        };
      },
      importDataTransferPayload: (payload, mode = 'merge') => {
        if (!hasImportCollections(payload)) {
          return null;
        }

        const normalizedMode: DataImportMode = mode === 'replace' ? 'replace' : 'merge';
        const importedSlice = toPersistableStateSlice(payload);

        let importResult: DataImportResult | null = null;

        set((state) => {
          const currentSlice: PersistableStateSlice = {
            trips: state.trips,
            expenses: state.expenses,
            settlements: state.settlements,
            expenseTemplates: state.expenseTemplates,
            categories: state.categories,
            currency: state.currency,
          };

          if (normalizedMode === 'replace') {
            importResult = {
              mode: 'replace',
              importedTrips: importedSlice.trips.length,
              importedExpenses: importedSlice.expenses.length,
              importedExpenseTemplates: importedSlice.expenseTemplates.length,
              importedCategories: importedSlice.categories.length,
              importedCurrency: importedSlice.currency,
            };

            return importedSlice;
          }

          const { nextState, result } = mergePersistableState(currentSlice, importedSlice);
          importResult = result;
          const hasSettlementChanges = nextState.settlements.length !== state.settlements.length;

          const hasChanges =
            result.importedTrips > 0
            || result.importedExpenses > 0
            || result.importedExpenseTemplates > 0
            || result.importedCategories > 0
            || hasSettlementChanges;

          return hasChanges ? nextState : state;
        });

        return importResult;
      },

      addTrip: (tripData) => set((state) => {
        const title = normalizeName(tripData.title);
        const startDate = toNormalizedIso(tripData.startDate);
        const endDate = toNormalizedIso(tripData.endDate);
        const budget = Number(tripData.budget);
        const members = normalizeTripMembers(tripData.members);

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
              members,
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
        const hasMembersUpdate = Object.prototype.hasOwnProperty.call(tripData, 'members');
        const nextMembers = hasMembersUpdate ? normalizeTripMembers(tripData.members) : existingTrip.members;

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
              members: nextMembers,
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
          expenses: state.expenses.filter(e => e.tripId !== id),
          settlements: state.settlements.filter((settlement) => settlement.tripId !== id),
        };
      }),

      addExpense: (expenseData) => set((state) => {
        const trip = state.trips.find((item) => item.id === expenseData.tripId);
        const hasTrip = Boolean(trip);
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
        const memberIdSet = new Set((trip?.members || []).map((member) => member.id));
        const groupFields = resolveExpenseGroupFields(
          expenseData.paidByMemberId,
          expenseData.splitShares,
          memberIdSet,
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
              ...groupFields,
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
        const nextTrip = state.trips.find((trip) => trip.id === nextTripId);
        const memberIdSet = new Set((nextTrip?.members || []).map((member) => member.id));
        const hasPaidByUpdate = Object.prototype.hasOwnProperty.call(expenseData, 'paidByMemberId');
        const hasSplitSharesUpdate = Object.prototype.hasOwnProperty.call(expenseData, 'splitShares');
        const groupFields = resolveExpenseGroupFields(
          hasPaidByUpdate ? expenseData.paidByMemberId : existingExpense.paidByMemberId,
          hasSplitSharesUpdate ? expenseData.splitShares : existingExpense.splitShares,
          memberIdSet,
        );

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
              ...groupFields,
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

      addTripMember: (tripId, memberName) => {
        let createdMember: TripMember | null = null;

        set((state) => {
          const normalizedName = normalizeName(memberName);
          if (!normalizedName) {
            return state;
          }

          const trip = state.trips.find((item) => item.id === tripId);
          if (!trip) {
            return state;
          }

          const existingMembers = trip.members || [];
          const alreadyExists = existingMembers.some((member) => {
            return member.name.toLowerCase() === normalizedName.toLowerCase();
          });

          if (alreadyExists) {
            return state;
          }

          createdMember = {
            id: `member-${generateId()}`,
            name: normalizedName,
            addedAt: new Date().toISOString(),
          };

          return {
            trips: state.trips.map((item) => {
              if (item.id !== tripId) {
                return item;
              }

              return {
                ...item,
                members: [...existingMembers, createdMember as TripMember],
              };
            }),
          };
        });

        return createdMember;
      },

      removeTripMember: (tripId, memberId) => {
        let removed = false;

        set((state) => {
          const trip = state.trips.find((item) => item.id === tripId);
          if (!trip) {
            return state;
          }

          const members = trip.members || [];
          if (!members.some((member) => member.id === memberId)) {
            return state;
          }

          const hasLinkedExpenses = state.expenses.some((expense) => {
            if (expense.tripId !== tripId) {
              return false;
            }

            if (expense.paidByMemberId === memberId) {
              return true;
            }

            return (expense.splitShares || []).some((share) => share.memberId === memberId);
          });

          const hasLinkedSettlements = state.settlements.some((settlement) => {
            return settlement.tripId === tripId
              && (settlement.fromMemberId === memberId || settlement.toMemberId === memberId);
          });

          if (hasLinkedExpenses || hasLinkedSettlements) {
            return state;
          }

          removed = true;

          return {
            trips: state.trips.map((item) => {
              if (item.id !== tripId) {
                return item;
              }

              return {
                ...item,
                members: members.filter((member) => member.id !== memberId),
              };
            }),
          };
        });

        return removed;
      },

      addSettlement: (settlementData) => {
        let createdSettlement: SettlementRecord | null = null;

        set((state) => {
          const trip = state.trips.find((item) => item.id === settlementData.tripId);
          if (!trip) {
            return state;
          }

          const memberIdSet = new Set((trip.members || []).map((member) => member.id));
          const amount = normalizePositiveNumber(settlementData.amount);
          const date = settlementData.date
            ? toNormalizedIso(settlementData.date)
            : new Date().toISOString();

          if (
            amount === undefined
            || !date
            || settlementData.fromMemberId === settlementData.toMemberId
            || !memberIdSet.has(settlementData.fromMemberId)
            || !memberIdSet.has(settlementData.toMemberId)
          ) {
            return state;
          }

          createdSettlement = {
            id: `stl-${generateId()}`,
            tripId: settlementData.tripId,
            fromMemberId: settlementData.fromMemberId,
            toMemberId: settlementData.toMemberId,
            amount,
            date,
          };

          return {
            settlements: [...state.settlements, createdSettlement as SettlementRecord],
          };
        });

        return createdSettlement;
      },

      getTripSettlementSummary: (tripId) => {
        const state = get();
        const trip = state.trips.find((item) => item.id === tripId);

        return buildTripSettlementSummary(trip, state.expenses, state.settlements);
      },

      addExpenseTemplate: (templateData) => set((state) => {
        const name = normalizeName(templateData.name);
        const title = normalizeName(templateData.title) || 'Expense';
        const categoryId = typeof templateData.categoryId === 'string' ? templateData.categoryId : '';
        const amount = normalizePositiveNumber(templateData.amount);
        const hasCategory = state.categories.some((category) => category.id === categoryId);

        if (!name || !hasCategory || amount === undefined) {
          return state;
        }

        const entryType = normalizeEntryType(templateData.entryType);
        const foreignCurrency = resolveForeignCurrencyFields(
          templateData.localCurrency,
          templateData.localAmount,
          templateData.exchangeRate
        );
        const now = new Date().toISOString();
        const normalizedTags = Array.isArray(templateData.tags)
          ? templateData.tags
            .filter((tag): tag is string => typeof tag === 'string')
            .map((tag) => tag.trim())
            .filter(Boolean)
          : undefined;
        const existingTemplate = state.expenseTemplates.find(
          (template) => template.name.toLowerCase() === name.toLowerCase()
        );

        if (existingTemplate) {
          return {
            expenseTemplates: state.expenseTemplates
              .map((template) => {
                if (template.id !== existingTemplate.id) {
                  return template;
                }

                return {
                  ...template,
                  name,
                  title,
                  amount,
                  entryType,
                  categoryId,
                  note: typeof templateData.note === 'string' ? templateData.note.trim() : undefined,
                  ...foreignCurrency,
                  tags: normalizedTags,
                  updatedAt: now,
                };
              })
              .sort((a, b) => {
                return new Date(b.lastUsedAt || b.updatedAt).getTime() - new Date(a.lastUsedAt || a.updatedAt).getTime();
              }),
          };
        }

        const nextTemplate: ExpenseTemplate = {
          id: `tpl-${generateId()}`,
          name,
          title,
          amount,
          entryType,
          categoryId,
          note: typeof templateData.note === 'string' ? templateData.note.trim() : undefined,
          ...foreignCurrency,
          tags: normalizedTags,
          createdAt: now,
          updatedAt: now,
        };

        return {
          expenseTemplates: [nextTemplate, ...state.expenseTemplates]
            .sort((a, b) => {
              return new Date(b.lastUsedAt || b.updatedAt).getTime() - new Date(a.lastUsedAt || a.updatedAt).getTime();
            }),
        };
      }),

      deleteExpenseTemplate: (id) => set((state) => {
        if (!state.expenseTemplates.some((template) => template.id === id)) {
          return state;
        }

        return {
          expenseTemplates: state.expenseTemplates.filter((template) => template.id !== id),
        };
      }),

      touchExpenseTemplate: (id) => set((state) => {
        const hasTemplate = state.expenseTemplates.some((template) => template.id === id);
        if (!hasTemplate) {
          return state;
        }

        const now = new Date().toISOString();

        return {
          expenseTemplates: state.expenseTemplates
            .map((template) => {
              if (template.id !== id) {
                return template;
              }

              return {
                ...template,
                lastUsedAt: now,
                updatedAt: now,
              };
            })
            .sort((a, b) => {
              return new Date(b.lastUsedAt || b.updatedAt).getTime() - new Date(a.lastUsedAt || a.updatedAt).getTime();
            }),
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
        settlements: state.settlements,
        expenseTemplates: state.expenseTemplates,
        categories: state.categories,
        currency: state.currency,
      }),
    }
  )
);
