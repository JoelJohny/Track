import { addDaysToKey, differenceInDays, parseDateKey, toDateKey } from '../date';

describe('toDateKey', () => {
  it('keeps a date key unchanged', () => {
    expect(toDateKey('2026-11-05')).toBe('2026-11-05');
  });

  it('rejects calendar days that do not exist', () => {
    expect(toDateKey('2026-02-30')).toBeNull();
    expect(toDateKey('2026-13-01')).toBeNull();
  });

  it('turns a pre-v6 local-midnight timestamp back into the day that was picked', () => {
    // How v5 stored a trip picked as Nov 5, in whatever timezone the test runs in.
    const legacyValue = new Date(2026, 10, 5).toISOString();
    expect(toDateKey(legacyValue)).toBe('2026-11-05');
  });

  it('returns null for values that are not dates', () => {
    expect(toDateKey('')).toBeNull();
    expect(toDateKey('not a date')).toBeNull();
    expect(toDateKey(undefined)).toBeNull();
    expect(toDateKey(42)).toBeNull();
  });
});

describe('parseDateKey', () => {
  it('returns local midnight of the same calendar day', () => {
    const date = parseDateKey('2026-11-05');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(10);
    expect(date.getDate()).toBe(5);
    expect(date.getHours()).toBe(0);
  });

  it('returns an invalid date for junk', () => {
    expect(Number.isNaN(parseDateKey('nope').getTime())).toBe(true);
  });
});

describe('differenceInDays', () => {
  it('counts calendar days across a DST change', () => {
    // US spring-forward is 2026-03-08; an hour-based diff would floor to 2.
    expect(differenceInDays('2026-03-10', '2026-03-07')).toBe(3);
  });

  it('counts across month and year boundaries', () => {
    expect(differenceInDays('2026-03-01', '2026-02-28')).toBe(1);
    expect(differenceInDays('2027-01-01', '2026-12-31')).toBe(1);
  });
});

describe('addDaysToKey', () => {
  it('rolls over months and years', () => {
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToKey('2026-03-01', -1)).toBe('2026-02-28');
  });
});
