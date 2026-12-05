import {
  Trip,
  Expense,
  SettlementRecord,
  ExpenseTemplate,
  Category,
  PersistableStateSlice,
  PersistedTripState,
  DataImportResult,
  DataImportSummary,
} from './types';
import {
  normalizeName,
  isValidHexColor,
  generateId,
  normalizeOptionalCurrencyCode,
  normalizePositiveNumber,
  resolveForeignCurrencyFields,
  normalizeExpenseAttachments,
  normalizeTripMembers,
  normalizeExpenseSplitShares,
  resolveExpenseGroupFields,
  toNormalizedIso,
  normalizeEntryType,
  normalizeTags,
  dedupeById,
  createTripMemberMapKey,
} from './utils';
import { DEFAULT_CURRENCY, normalizeCurrency } from '../utils/currency';
import { toDateKey } from '../utils/date';

// Default categories
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-food', name: 'Food & Dining', icon: 'Coffee', color: '#F97316' }, // orange
  { id: 'cat-transport', name: 'Transport', icon: 'Bus', color: '#3B82F6' }, // blue
  { id: 'cat-lodging', name: 'Accommodation', icon: 'Bed', color: '#8B5CF6' }, // purple
  { id: 'cat-shopping', name: 'Shopping', icon: 'ShoppingBag', color: '#10B981' }, // green
  { id: 'cat-flight', name: 'Flight', icon: 'Plane', color: '#0EA5E9' }, // light blue
];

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

const buildSettlementMergeKey = (settlement: SettlementRecord) => {
  return `${settlement.tripId}|${settlement.fromMemberId}|${settlement.toMemberId}|${settlement.amount.toFixed(2)}|${settlement.date}`;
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
  // Before v6 trip dates were local-midnight ISO timestamps; toDateKey turns them
  // back into the calendar day they were picked as (in this device's timezone).
  const startDate = toDateKey(raw?.startDate);
  const endDate = toDateKey(raw?.endDate);
  const budget = typeof raw?.budget === 'number' ? raw.budget : Number(raw?.budget);
  const createdAt = toNormalizedIso(raw?.createdAt) || new Date().toISOString();
  const members = normalizeTripMembers(raw?.members);

  if (!title || !startDate || !endDate || !Number.isFinite(budget) || budget <= 0) {
    return null;
  }

  if (startDate > endDate) {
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
  const date = toDateKey(raw?.date);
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
    tags: normalizeTags(raw?.tags),
    ...groupFields,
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
    tags: normalizeTags(raw?.tags),
    createdAt,
    updatedAt,
    lastUsedAt,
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

export const migratePersistedState = (persistedState: unknown): Partial<PersistableStateSlice> => {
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

export const toPersistableStateSlice = (persistedState: unknown): PersistableStateSlice => {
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

export const mergePersistableState = (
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

  // Content-key dedupe only compares against records that existed before this
  // import. Two identical entries inside one backup (two same-day bus fares) are
  // both real, and their distinct ids already keep them apart.
  const tripIdMap = new Map<string, string>();
  const tripMemberIdMap = new Map<string, string>();
  const tripById = new Map(nextTrips.map((trip) => [trip.id, trip]));
  const tripByMergeKey = new Map(nextTrips.map((trip) => [buildTripMergeKey(trip), trip]));
  let importedTrips = 0;
  let importedMembers = 0;

  imported.trips.forEach((trip) => {
    const mergeIntoTrip = (targetTrip: Trip) => {
      const mergedTrip = mergeTripMembersForImport(targetTrip, trip, tripMemberIdMap);
      if (mergedTrip !== targetTrip) {
        const targetIndex = nextTrips.findIndex((item) => item.id === targetTrip.id);
        if (targetIndex >= 0) {
          nextTrips[targetIndex] = mergedTrip;
        }
        tripById.set(mergedTrip.id, mergedTrip);
        importedMembers += (mergedTrip.members?.length || 0) - (targetTrip.members?.length || 0);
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
    importedExpenses += 1;
  });

  const settlementById = new Set(nextSettlements.map((settlement) => settlement.id));
  const settlementByMergeKey = new Set(nextSettlements.map(buildSettlementMergeKey));
  let importedSettlements = 0;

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
    importedSettlements += 1;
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
      importedMembers,
      importedSettlements,
      importedCurrency: imported.currency,
    },
  };
};

export const summarizeImportSlice = (slice: PersistableStateSlice): DataImportSummary => ({
  trips: slice.trips.length,
  expenses: slice.expenses.length,
  settlements: slice.settlements.length,
  expenseTemplates: slice.expenseTemplates.length,
  categories: slice.categories.length,
  currency: slice.currency,
});

// Returns why a payload can't be imported, or null when it looks like a TripTrack
// export. Exports made before the `app` marker existed are accepted as long as
// they carry a trips list.
export const getImportPayloadError = (value: unknown): string | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return 'This file is not a TripTrack export.';
  }

  const candidate = value as Record<string, unknown>;
  if (candidate.app !== undefined && candidate.app !== 'triptrack') {
    return 'This file was exported by a different app.';
  }

  if (!Array.isArray(candidate.trips)) {
    return 'This file does not contain any TripTrack trips.';
  }

  return null;
};

// What an import would bring in, after the same normalization the import applies.
export const previewImportPayload = (
  payload: unknown
): { error: string; summary?: undefined } | { error?: undefined; summary: DataImportSummary } => {
  const error = getImportPayloadError(payload);
  if (error) {
    return { error };
  }

  return { summary: summarizeImportSlice(toPersistableStateSlice(payload)) };
};
