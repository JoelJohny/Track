import { StateCreator } from 'zustand';
import { Expense, SettlementRecord, Trip, TripSettlementSummary, MemberSettlementBalance, SettlementSuggestion } from '../types';
import {
  generateId,
  normalizeName,
  normalizeTags,
  toNormalizedIso,
  normalizePositiveNumber,
  resolveForeignCurrencyFields,
  resolveExpenseGroupFields,
  normalizeExpenseAttachments,
  toMinorUnits,
  fromMinorUnits,
} from '../utils';
import { toDateKey } from '../../utils/date';
import { TripSlice } from './tripSlice';
import { CategorySlice } from './categorySlice';

export interface ExpenseSlice {
  expenses: Expense[];
  settlements: SettlementRecord[];

  // Both return false when the store rejected the input, so the UI can stay open.
  addExpense: (expense: Omit<Expense, 'id'>) => boolean;
  updateExpense: (id: string, expense: Partial<Omit<Expense, 'id'>>) => boolean;
  deleteExpense: (id: string) => void;

  addSettlement: (
    settlement: Omit<SettlementRecord, 'id' | 'date'> & { date?: string }
  ) => SettlementRecord | null;
  deleteSettlement: (id: string) => void;
  getTripSettlementSummary: (tripId: string) => TripSettlementSummary;

  getTripExpenses: (tripId: string) => Expense[];
  getTripTotalSpent: (tripId: string) => number;
}

// Pure so screens can memoize it on (trip, expenses, settlements) instead of
// calling a store getter during render.
export const buildTripSettlementSummary = (
  trip: Trip | undefined,
  expenses: Expense[],
  settlements: SettlementRecord[],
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

export const createExpenseSlice: StateCreator<
  ExpenseSlice & TripSlice & CategorySlice,
  [],
  [],
  ExpenseSlice
> = (set, get) => ({
  expenses: [],
  settlements: [],

  addExpense: (expenseData) => {
    let added = false;

    set((state) => {
      const trip = state.trips.find((item) => item.id === expenseData.tripId);
      const hasTrip = Boolean(trip);
      const hasCategory = state.categories.some((category) => category.id === expenseData.categoryId);
      const amount = Number(expenseData.amount);
      const date = toDateKey(expenseData.date);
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

      added = true;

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
            tags: normalizeTags(expenseData.tags),
            ...groupFields,
          }
        ]
      };
    });

    return added;
  },

  updateExpense: (id, expenseData) => {
    let updated = false;

    set((state) => {
      const existingExpense = state.expenses.find((expense) => expense.id === id);
      if (!existingExpense) {
        return state;
      }

      const nextTripId = typeof expenseData.tripId === 'string' ? expenseData.tripId : existingExpense.tripId;
      const nextCategoryId = typeof expenseData.categoryId === 'string' ? expenseData.categoryId : existingExpense.categoryId;
      const nextAmount = expenseData.amount === undefined ? existingExpense.amount : Number(expenseData.amount);
      const nextDate = expenseData.date ? toDateKey(expenseData.date) : existingExpense.date;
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

      updated = true;

      return {
        expenses: state.expenses.map((expense) => {
          if (expense.id !== id) {
            return expense;
          }

          return {
            ...expense,
            ...expenseData,
            id: expense.id,
            tripId: nextTripId,
            categoryId: nextCategoryId,
            amount: nextAmount,
            date: nextDate,
            title: nextTitle,
            note: typeof expenseData.note === 'string' ? expenseData.note.trim() : expense.note,
            attachments: nextAttachments,
            ...foreignCurrency,
            // An empty array clears the tags; undefined leaves them unchanged.
            tags: expenseData.tags !== undefined ? normalizeTags(expenseData.tags) : expense.tags,
            ...groupFields,
          };
        })
      };
    });

    return updated;
  },

  deleteExpense: (id) => set((state) => {
    if (!state.expenses.some((expense) => expense.id === id)) {
      return state;
    }

    return {
      expenses: state.expenses.filter(e => e.id !== id)
    };
  }),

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

  deleteSettlement: (id) => set((state) => {
    if (!state.settlements.some((settlement) => settlement.id === id)) {
      return state;
    }

    return {
      settlements: state.settlements.filter((settlement) => settlement.id !== id),
    };
  }),

  getTripSettlementSummary: (tripId) => {
    const state = get();
    const trip = state.trips.find((item) => item.id === tripId);
    return buildTripSettlementSummary(trip, state.expenses, state.settlements);
  },

  getTripExpenses: (tripId) => {
    return get().expenses.filter(e => e.tripId === tripId).sort((a, b) => b.date.localeCompare(a.date));
  },

  getTripTotalSpent: (tripId) => {
    return get().expenses.filter(e => e.tripId === tripId).reduce((total, exp) => total + exp.amount, 0);
  }
});
