import { addDaysToKey, differenceInDays, formatDateRange, formatDisplayDate, parseDateKey, toDateKey } from '../date';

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

// Node puts thin spaces around the range dash; compare on plain spaces.
const plain = (text: string) => text.replace(/\s+/g, ' ');

describe('formatDisplayDate', () => {
  it('writes the month as a word by default', () => {
    expect(plain(formatDisplayDate('2026-12-08', undefined, 'en-US'))).toBe('Dec 8, 2026');
  });

  it('returns an empty string for an invalid key', () => {
    expect(formatDisplayDate('not a date', undefined, 'en-US')).toBe('');
  });
});

describe('formatDateRange', () => {
  it('shares the month and year inside one month', () => {
    expect(plain(formatDateRange('2026-12-08', '2026-12-15', 'en-US'))).toBe('Dec 8 – 15, 2026');
  });

  it('writes both years when a trip crosses New Year', () => {
    expect(plain(formatDateRange('2026-12-30', '2027-01-02', 'en-US'))).toBe('Dec 30, 2026 – Jan 2, 2027');
  });

  describe('without Intl formatRange (Hermes)', () => {
    const original = Intl.DateTimeFormat.prototype.formatRange;
    beforeAll(() => {
      Object.defineProperty(Intl.DateTimeFormat.prototype, 'formatRange', { value: undefined, configurable: true, writable: true });
    });
    afterAll(() => {
      Object.defineProperty(Intl.DateTimeFormat.prototype, 'formatRange', { value: original, configurable: true, writable: true });
    });

    it('falls back to two dates, dropping the first year when both match', () => {
      expect(plain(formatDateRange('2026-12-08', '2026-12-15', 'en-US'))).toBe('Dec 8 – Dec 15, 2026');
      expect(plain(formatDateRange('2026-12-30', '2027-01-02', 'en-US'))).toBe('Dec 30, 2026 – Jan 2, 2027');
    });
  });
});
