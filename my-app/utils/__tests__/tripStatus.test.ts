import { getElapsedTripDays, getTripStatus, sortTripsByDate } from '../tripStatus';

const trip = (id: string, startDate: string, endDate: string) => ({ id, startDate, endDate });

describe('getTripStatus', () => {
  it('counts the first and last day as active', () => {
    const tokyo = trip('tokyo', '2026-12-08', '2026-12-15');
    expect(getTripStatus(tokyo, '2026-12-08')).toBe('Active');
    expect(getTripStatus(tokyo, '2026-12-15')).toBe('Active');
    expect(getTripStatus(tokyo, '2026-12-07')).toBe('Upcoming');
    expect(getTripStatus(tokyo, '2026-12-16')).toBe('Past');
  });
});

describe('getElapsedTripDays', () => {
  it('counts calendar days from the start, including the end day', () => {
    const tokyo = trip('tokyo', '2026-03-07', '2026-03-10');
    expect(getElapsedTripDays(tokyo, '2026-03-06')).toBe(0);
    expect(getElapsedTripDays(tokyo, '2026-03-07')).toBe(1);
    expect(getElapsedTripDays(tokyo, '2026-03-09')).toBe(3);
    expect(getElapsedTripDays(tokyo, '2026-04-01')).toBe(4);
  });
});

describe('sortTripsByDate', () => {
  it('lists active and upcoming trips by start date, then past trips newest first', () => {
    const trips = [
      trip('alps', '2026-02-14', '2026-02-21'),
      trip('paris', '2027-01-20', '2027-01-27'),
      trip('goa', '2026-12-11', '2026-12-13'),
      trip('lisbon', '2025-06-01', '2025-06-05'),
      trip('tokyo', '2026-12-08', '2026-12-15'),
    ];

    expect(sortTripsByDate(trips, '2026-12-11').map((item) => item.id)).toEqual(['tokyo', 'goa', 'paris', 'alps', 'lisbon']);
  });

  it('keeps a trip ending today with the current ones', () => {
    const trips = [trip('past', '2026-11-01', '2026-11-03'), trip('ending', '2026-12-01', '2026-12-11')];
    expect(sortTripsByDate(trips, '2026-12-11').map((item) => item.id)).toEqual(['ending', 'past']);
  });
});
