import { differenceInDays } from './date';

export type TripStatus = 'Active' | 'Upcoming' | 'Past';

type DatedTrip = { startDate: string; endDate: string };

// Date keys compare as strings, and the end day is inclusive.
export const getTripStatus = (trip: DatedTrip, today: string): TripStatus => {
  if (today < trip.startDate) {
    return 'Upcoming';
  }

  if (today > trip.endDate) {
    return 'Past';
  }

  return 'Active';
};

// Trip days that have begun as of `today`: 0 before the trip, every day once it has ended.
export const getElapsedTripDays = (trip: DatedTrip, today: string) => {
  if (today < trip.startDate) {
    return 0;
  }

  const lastDay = today > trip.endDate ? trip.endDate : today;
  return differenceInDays(lastDay, trip.startDate) + 1;
};

// Active and upcoming trips by start date, then past trips with the most recent first.
export const sortTripsByDate = <T extends DatedTrip>(trips: T[], today: string): T[] => {
  const current = trips
    .filter((trip) => trip.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = trips
    .filter((trip) => trip.endDate < today)
    .sort((a, b) => b.endDate.localeCompare(a.endDate));

  return [...current, ...past];
};
