import {
  DEFAULT_CATEGORIES,
  getImportPayloadError,
  mergePersistableState,
  migratePersistedState,
  previewImportPayload,
  toPersistableStateSlice,
} from '../migration';
import type { PersistableStateSlice } from '../types';

const emptySlice = (): PersistableStateSlice => ({
  trips: [],
  expenses: [],
  settlements: [],
  categories: [...DEFAULT_CATEGORIES],
  currency: 'USD',
});

const trip = {
  id: 'trip-1',
  title: 'Goa',
  startDate: '2026-11-05',
  endDate: '2026-11-09',
  budget: 500,
  createdAt: '2026-10-01T00:00:00.000Z',
  members: [
    { id: 'member-a', name: 'Asha', addedAt: '2026-10-01T00:00:00.000Z' },
    { id: 'member-b', name: 'Ben', addedAt: '2026-10-01T00:00:00.000Z' },
  ],
};

const busFare = (id: string) => ({
  id,
  tripId: 'trip-1',
  categoryId: 'cat-transport',
  title: 'Bus',
  amount: 2.5,
  date: '2026-11-05',
});

describe('migratePersistedState (v5 → v6)', () => {
  it('turns local-midnight timestamps into the calendar days that were picked', () => {
    const migrated = migratePersistedState({
      trips: [{ ...trip, startDate: new Date(2026, 10, 5).toISOString(), endDate: new Date(2026, 10, 9).toISOString() }],
      expenses: [{ ...busFare('exp-1'), date: new Date(2026, 10, 6).toISOString() }],
      categories: DEFAULT_CATEGORIES,
    });

    expect(migrated.trips?.[0]).toMatchObject({ startDate: '2026-11-05', endDate: '2026-11-09' });
    expect(migrated.expenses?.[0].date).toBe('2026-11-06');
  });

  it('restores the default categories when the saved list is empty', () => {
    const migrated = migratePersistedState({ trips: [], expenses: [], categories: [] });
    expect(migrated.categories).toEqual(DEFAULT_CATEGORIES);
  });
});

describe('migratePersistedState with older backups', () => {
  it('keeps their data and drops the removed expense templates', () => {
    const migrated = migratePersistedState({
      trips: [trip],
      expenses: [busFare('exp-1')],
      categories: DEFAULT_CATEGORIES,
      expenseTemplates: [{ id: 'tpl-1', name: 'Bus', title: 'Bus', amount: 2.5, categoryId: 'cat-transport' }],
    });

    expect(migrated.trips).toEqual([trip]);
    expect(migrated.expenses?.[0]).toMatchObject(busFare('exp-1'));
    expect(migrated).not.toHaveProperty('expenseTemplates');
  });
});

describe('mergePersistableState', () => {
  it('keeps two identical same-day expenses that come from one backup', () => {
    const imported = { ...emptySlice(), trips: [trip], expenses: [busFare('exp-1'), busFare('exp-2')] };
    const { nextState, result } = mergePersistableState(emptySlice(), imported);

    expect(result.importedExpenses).toBe(2);
    expect(nextState.expenses.map((expense) => expense.id)).toEqual(['exp-1', 'exp-2']);
  });

  it('skips records the app already has, by id or by content', () => {
    const current = { ...emptySlice(), trips: [trip], expenses: [busFare('exp-1')] };
    const imported = {
      ...emptySlice(),
      trips: [{ ...trip, id: 'trip-from-other-phone' }],
      expenses: [busFare('exp-1'), { ...busFare('exp-copy'), tripId: 'trip-from-other-phone' }],
    };
    const { result } = mergePersistableState(current, imported);

    expect(result.importedTrips).toBe(0);
    expect(result.importedExpenses).toBe(0);
  });

  it('counts members and settlements so member-only imports are not lost', () => {
    const current = { ...emptySlice(), trips: [{ ...trip, members: [trip.members[0]] }] };
    const imported = {
      ...emptySlice(),
      trips: [trip],
      settlements: [{
        id: 'stl-1',
        tripId: 'trip-1',
        fromMemberId: 'member-b',
        toMemberId: 'member-a',
        amount: 10,
        date: '2026-11-06T12:00:00.000Z',
      }],
    };
    const { nextState, result } = mergePersistableState(current, imported);

    expect(result.importedMembers).toBe(1);
    expect(result.importedSettlements).toBe(1);
    expect(nextState.trips[0].members?.map((member) => member.name)).toEqual(['Asha', 'Ben']);
  });

  it('keeps the current currency and reports the imported one', () => {
    const imported = { ...emptySlice(), currency: 'EUR' };
    const { nextState, result } = mergePersistableState(emptySlice(), imported);

    expect(nextState.currency).toBe('USD');
    expect(result.importedCurrency).toBe('EUR');
  });
});

describe('import validation', () => {
  it('rejects files from other apps or without trips', () => {
    expect(getImportPayloadError({ app: 'splitwise', trips: [] })).toMatch(/different app/);
    expect(getImportPayloadError({ expenses: [] })).toMatch(/does not contain/);
    expect(getImportPayloadError('text')).toMatch(/not a TripTrack export/);
    expect(getImportPayloadError([])).toMatch(/not a TripTrack export/);
  });

  it('accepts older exports without the app marker', () => {
    expect(getImportPayloadError({ trips: [trip] })).toBeNull();
  });

  it('previews what the import would bring in after normalization', () => {
    const preview = previewImportPayload({ app: 'triptrack', trips: [trip, { title: '' }], expenses: [busFare('exp-1')], categories: DEFAULT_CATEGORIES });
    expect(preview.summary).toMatchObject({ trips: 1, expenses: 1 });
  });

  it('normalizes imported payloads with the same rules as migration', () => {
    const slice = toPersistableStateSlice({ trips: [trip], expenses: [{ ...busFare('exp-1'), tags: [' a ', 'a', ''] }] });
    expect(slice.expenses[0].tags).toEqual(['a']);
  });
});
