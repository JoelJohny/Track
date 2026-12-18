import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CATEGORIES } from '../migration';
import { useTripStore } from '../useTripStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const initialState = useTripStore.getState();

beforeEach(() => {
  useTripStore.setState(initialState, true);
});

const createTrip = () => {
  const trip = useTripStore.getState().addTrip({
    title: 'Goa',
    startDate: '2026-11-05',
    endDate: '2026-11-09',
    budget: 500,
  });

  if (!trip) {
    throw new Error('trip was not created');
  }

  return trip;
};

describe('useTripStore', () => {
  it('starts a fresh install with the default categories', () => {
    expect(useTripStore.getState().categories).toEqual(DEFAULT_CATEGORIES);
  });

  it('stores trip dates as calendar days and rejects reversed ranges', () => {
    const trip = createTrip();
    expect(trip).toMatchObject({ startDate: '2026-11-05', endDate: '2026-11-09' });

    const reversed = useTripStore.getState().addTrip({ title: 'Back', startDate: '2026-11-09', endDate: '2026-11-05', budget: 10 });
    expect(reversed).toBeNull();
  });

  it('reports whether an expense was saved', () => {
    const trip = createTrip();
    const { addExpense } = useTripStore.getState();

    expect(addExpense({ tripId: trip.id, categoryId: 'cat-food', title: 'Lunch', amount: 12, date: '2026-11-05' })).toBe(true);
    expect(addExpense({ tripId: trip.id, categoryId: 'cat-food', title: 'Zero', amount: 0, date: '2026-11-05' })).toBe(false);
    expect(addExpense({ tripId: 'missing', categoryId: 'cat-food', title: 'Lost', amount: 5, date: '2026-11-05' })).toBe(false);
  });

  it('clears tags and attachments when an edit sends empty lists, and never changes the id', () => {
    const trip = createTrip();
    const { addExpense } = useTripStore.getState();
    addExpense({
      tripId: trip.id,
      categoryId: 'cat-food',
      title: 'Lunch',
      amount: 12,
      date: '2026-11-05',
      tags: ['food'],
      attachments: [{ id: 'att-1', name: 'r.jpg', uri: 'file:///r.jpg' }],
    });
    const [expense] = useTripStore.getState().expenses;

    const updated = useTripStore.getState().updateExpense(expense.id, {
      tags: [],
      attachments: [],
      ...({ id: 'hijacked' } as object),
    });

    const [after] = useTripStore.getState().expenses;
    expect(updated).toBe(true);
    expect(after.id).toBe(expense.id);
    expect(after.tags).toBeUndefined();
    expect(after.attachments).toBeUndefined();
  });

  it('keeps members that an expense or settlement still references', () => {
    const trip = createTrip();
    const store = useTripStore.getState();
    const asha = store.addTripMember(trip.id, 'Asha');
    const ben = store.addTripMember(trip.id, 'Ben');
    if (!asha || !ben) {
      throw new Error('members were not created');
    }

    const settlement = useTripStore.getState().addSettlement({ tripId: trip.id, fromMemberId: ben.id, toMemberId: asha.id, amount: 5 });
    expect(settlement).not.toBeNull();

    expect(useTripStore.getState().removeTripMember(trip.id, ben.id)).toBe(false);
    expect(useTripStore.getState().updateTrip(trip.id, { members: [asha] })).toBe(false);

    useTripStore.getState().deleteSettlement(settlement!.id);
    expect(useTripStore.getState().settlements).toHaveLength(0);
    expect(useTripStore.getState().removeTripMember(trip.id, ben.id)).toBe(true);
  });

  it('refuses to replace everything with a file that has no usable trips', () => {
    createTrip();
    const result = useTripStore.getState().importDataTransferPayload({ app: 'triptrack', trips: [{ title: '' }] }, 'replace');

    expect(result).toBeNull();
    expect(useTripStore.getState().trips).toHaveLength(1);
  });

  it('replaces data from a valid backup', () => {
    createTrip();
    const result = useTripStore.getState().importDataTransferPayload({
      app: 'triptrack',
      trips: [{ id: 'trip-x', title: 'Oslo', startDate: '2026-01-02', endDate: '2026-01-04', budget: 900, createdAt: '2025-12-01T00:00:00.000Z' }],
      categories: DEFAULT_CATEGORIES,
      currency: 'NOK',
    }, 'replace');

    expect(result).toMatchObject({ mode: 'replace', importedTrips: 1 });
    expect(useTripStore.getState().trips.map((trip) => trip.title)).toEqual(['Oslo']);
  });

  it('loads v6 data unchanged except for the removed expense templates', async () => {
    const trip = { id: 'trip-1', title: 'Goa', startDate: '2026-11-05', endDate: '2026-11-09', budget: 500, createdAt: '2026-10-01T00:00:00.000Z' };
    await AsyncStorage.setItem('travel-tracker-storage', JSON.stringify({
      version: 6,
      state: { trips: [trip], expenses: [], settlements: [], categories: DEFAULT_CATEGORIES, currency: 'EUR', expenseTemplates: [{ id: 'tpl-1' }] },
    }));

    await useTripStore.persist.rehydrate();

    const state = useTripStore.getState();
    expect(state.trips).toEqual([trip]);
    expect(state.currency).toBe('EUR');
    expect(state).not.toHaveProperty('expenseTemplates');
  });
});
