import { buildTripSettlementSummary } from '../slices/expenseSlice';
import type { Expense, SettlementRecord, Trip } from '../types';

const trip: Trip = {
  id: 'trip-1',
  title: 'Goa',
  startDate: '2026-11-05',
  endDate: '2026-11-09',
  budget: 500,
  createdAt: '2026-10-01T00:00:00.000Z',
  members: [
    { id: 'a', name: 'Asha', addedAt: '2026-10-01T00:00:00.000Z' },
    { id: 'b', name: 'Ben', addedAt: '2026-10-01T00:00:00.000Z' },
    { id: 'c', name: 'Chen', addedAt: '2026-10-01T00:00:00.000Z' },
  ],
};

const dinner: Expense = {
  id: 'exp-1',
  tripId: 'trip-1',
  categoryId: 'cat-food',
  title: 'Dinner',
  amount: 30,
  date: '2026-11-05',
  paidByMemberId: 'a',
  splitShares: [
    { memberId: 'a', amount: 10 },
    { memberId: 'b', amount: 10 },
    { memberId: 'c', amount: 10 },
  ],
};

const balanceOf = (summary: ReturnType<typeof buildTripSettlementSummary>, memberId: string) => {
  return summary.memberBalances.find((balance) => balance.memberId === memberId)?.balance;
};

describe('buildTripSettlementSummary', () => {
  it('credits the payer and debits each share', () => {
    const summary = buildTripSettlementSummary(trip, [dinner], []);

    expect(balanceOf(summary, 'a')).toBe(20);
    expect(balanceOf(summary, 'b')).toBe(-10);
    expect(balanceOf(summary, 'c')).toBe(-10);
    expect(summary.suggestions).toEqual([
      expect.objectContaining({ fromMemberId: 'b', toMemberId: 'a', amount: 10 }),
      expect.objectContaining({ fromMemberId: 'c', toMemberId: 'a', amount: 10 }),
    ]);
  });

  it('reverses the direction for a refund', () => {
    const refund: Expense = { ...dinner, id: 'exp-2', amount: -30 };
    const summary = buildTripSettlementSummary(trip, [dinner, refund], []);

    expect(summary.memberBalances.every((balance) => balance.balance === 0)).toBe(true);
  });

  it('applies recorded settlements and counts unsplit expenses', () => {
    const settlement: SettlementRecord = {
      id: 'stl-1',
      tripId: 'trip-1',
      fromMemberId: 'b',
      toMemberId: 'a',
      amount: 10,
      date: '2026-11-06T12:00:00.000Z',
    };
    const unsplit: Expense = { ...dinner, id: 'exp-3', paidByMemberId: undefined, splitShares: undefined };
    const summary = buildTripSettlementSummary(trip, [dinner, unsplit], [settlement]);

    expect(balanceOf(summary, 'b')).toBe(0);
    expect(balanceOf(summary, 'a')).toBe(10);
    expect(summary.unassignedExpenseCount).toBe(1);
  });
});
