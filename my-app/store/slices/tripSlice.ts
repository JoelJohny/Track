import { StateCreator } from 'zustand';
import { Trip, TripMember } from '../types';
import { generateId, normalizeName, normalizeTripMembers } from '../utils';
import { toDateKey } from '../../utils/date';
import { ExpenseSlice } from './expenseSlice';

export interface TripSlice {
  trips: Trip[];
  addTrip: (trip: Omit<Trip, 'id' | 'createdAt'>) => Trip | null;
  updateTrip: (id: string, trip: Partial<Omit<Trip, 'id' | 'createdAt'>>) => boolean;
  deleteTrip: (id: string) => void;
  addTripMember: (tripId: string, memberName: string) => TripMember | null;
  removeTripMember: (tripId: string, memberId: string) => boolean;
}

const normalizeImage = (value: unknown) => {
  return typeof value === 'string' && value.trim() ? value : undefined;
};

const isMemberReferenced = (
  state: Pick<ExpenseSlice, 'expenses' | 'settlements'>,
  tripId: string,
  memberId: string,
) => {
  const hasLinkedExpenses = state.expenses.some((expense) => {
    if (expense.tripId !== tripId) {
      return false;
    }

    if (expense.paidByMemberId === memberId) {
      return true;
    }

    return (expense.splitShares || []).some((share) => share.memberId === memberId);
  });

  if (hasLinkedExpenses) {
    return true;
  }

  return state.settlements.some((settlement) => {
    return settlement.tripId === tripId
      && (settlement.fromMemberId === memberId || settlement.toMemberId === memberId);
  });
};

export const createTripSlice: StateCreator<TripSlice & ExpenseSlice, [], [], TripSlice> = (set) => ({
  trips: [],

  addTrip: (tripData) => {
    let createdTrip: Trip | null = null;

    set((state) => {
      const title = normalizeName(tripData.title);
      const startDate = toDateKey(tripData.startDate);
      const endDate = toDateKey(tripData.endDate);
      const budget = Number(tripData.budget);
      const members = normalizeTripMembers(tripData.members);

      if (!title || !startDate || !endDate || !Number.isFinite(budget) || budget <= 0) {
        return state;
      }

      if (startDate > endDate) {
        return state;
      }

      createdTrip = {
        id: `trip-${generateId()}`,
        title,
        startDate,
        endDate,
        budget,
        image: normalizeImage(tripData.image),
        createdAt: new Date().toISOString(),
        members,
      };

      return {
        trips: [...state.trips, createdTrip as Trip],
      };
    });

    return createdTrip;
  },

  updateTrip: (id, tripData) => {
    let updated = false;

    set((state) => {
      const existingTrip = state.trips.find((trip) => trip.id === id);
      if (!existingTrip) {
        return state;
      }

      const nextTitle = typeof tripData.title === 'string'
        ? normalizeName(tripData.title)
        : existingTrip.title;
      const nextStartDate = tripData.startDate ? toDateKey(tripData.startDate) : existingTrip.startDate;
      const nextEndDate = tripData.endDate ? toDateKey(tripData.endDate) : existingTrip.endDate;
      const nextBudget = tripData.budget === undefined ? existingTrip.budget : Number(tripData.budget);
      const hasMembersUpdate = Object.prototype.hasOwnProperty.call(tripData, 'members');
      const nextMembers = hasMembersUpdate ? normalizeTripMembers(tripData.members) : existingTrip.members;
      const hasImageUpdate = Object.prototype.hasOwnProperty.call(tripData, 'image');

      if (!nextTitle || !nextStartDate || !nextEndDate || !Number.isFinite(nextBudget) || nextBudget <= 0) {
        return state;
      }

      if (nextStartDate > nextEndDate) {
        return state;
      }

      // Same rule as removeTripMember: a member that an expense or settlement still
      // points at can't be dropped, or the trip's balances would stop adding up.
      if (hasMembersUpdate) {
        const nextMemberIds = new Set((nextMembers || []).map((member) => member.id));
        const dropsReferencedMember = (existingTrip.members || []).some((member) => {
          return !nextMemberIds.has(member.id) && isMemberReferenced(state, id, member.id);
        });

        if (dropsReferencedMember) {
          return state;
        }
      }

      updated = true;

      return {
        trips: state.trips.map((trip) => {
          if (trip.id !== id) {
            return trip;
          }

          return {
            ...trip,
            ...tripData,
            id: trip.id,
            createdAt: trip.createdAt,
            title: nextTitle,
            startDate: nextStartDate,
            endDate: nextEndDate,
            budget: nextBudget,
            image: hasImageUpdate ? normalizeImage(tripData.image) : trip.image,
            members: nextMembers,
          };
        })
      };
    });

    return updated;
  },

  deleteTrip: (id) => set((state) => {
    const hasTrip = state.trips.some((trip) => trip.id === id);
    if (!hasTrip) {
      return state;
    }

    return {
      trips: state.trips.filter(t => t.id !== id),
      // also delete cascading expenses and settlements
      expenses: state.expenses.filter(e => e.tripId !== id),
      settlements: state.settlements.filter((settlement) => settlement.tripId !== id),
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

      if (isMemberReferenced(state, tripId, memberId)) {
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
});
