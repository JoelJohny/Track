import {
  parseTransferPayloadFromCsv,
  parseTransferPayloadFromFile,
  serializeTransferPayloadToCsv,
} from '../dataTransfer';
import { neutralizeSpreadsheetFormula, restoreSpreadsheetFormula } from '../csv';
import type { DataTransferPayload } from '../../store/types';

const basePayload = (): DataTransferPayload => ({
  app: 'triptrack',
  formatVersion: 3,
  exportedAt: '2026-10-31T10:00:00.000Z',
  currency: 'EUR',
  trips: [
    {
      id: 'trip-1',
      title: 'Lisbon',
      startDate: '2026-11-05',
      endDate: '2026-11-09',
      budget: 1200,
      createdAt: '2026-10-01T09:00:00.000Z',
    },
  ],
  categories: [{ id: 'cat-food', name: 'Food & Dining', icon: 'Coffee', color: '#F97316' }],
  expenses: [
    {
      id: 'exp-1',
      tripId: 'trip-1',
      categoryId: 'cat-food',
      title: 'Dinner, "the good one"',
      amount: 42.5,
      date: '2026-11-05',
      note: 'line one\nline two',
      tags: ['food', 'group'],
    },
    {
      id: 'exp-2',
      tripId: 'trip-1',
      categoryId: 'cat-food',
      title: '=HYPERLINK("http://example.com")',
      amount: -10,
      date: '2026-11-06',
    },
  ],
  settlements: [],
  expenseTemplates: [],
});

describe('CSV export and import', () => {
  it('round-trips trips and expenses, including dates, refunds and quoting', () => {
    const parsed = parseTransferPayloadFromCsv(serializeTransferPayloadToCsv(basePayload()));

    expect(parsed.currency).toBe('EUR');
    expect(parsed.trips).toHaveLength(1);
    expect(parsed.trips[0]).toMatchObject({ title: 'Lisbon', startDate: '2026-11-05', endDate: '2026-11-09', budget: 1200 });

    const [dinner, refund] = parsed.expenses;
    expect(dinner).toMatchObject({
      title: 'Dinner, "the good one"',
      amount: 42.5,
      date: '2026-11-05',
      note: 'line one\nline two',
      tags: ['food', 'group'],
    });
    expect(refund).toMatchObject({ title: '=HYPERLINK("http://example.com")', amount: -10, date: '2026-11-06' });
  });

  it('starts the export with a BOM and neutralizes formula-like text', () => {
    const csv = serializeTransferPayloadToCsv(basePayload());
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"'=HYPERLINK(""http://example.com"")"`);
    // Negative amounts are numbers, not formulas.
    expect(csv).toContain(',-10,');
  });

  it('rejects a CSV that is not a TripTrack export', () => {
    expect(() => parseTransferPayloadFromCsv('name,email\nAda,ada@example.com\n')).toThrow('not a TripTrack export');
  });

  it('gives id-less rows fresh ids, so two files never collide', () => {
    const csv = 'tripTitle,tripStartDate,tripEndDate,tripBudget,expenseTitle,expenseAmount,expenseDate\nParis,2026-03-01,2026-03-04,500,Metro,2,2026-03-01\n';
    const first = parseTransferPayloadFromCsv(csv);
    const second = parseTransferPayloadFromCsv(csv);

    expect(first.trips[0].id).not.toBe(second.trips[0].id);
    expect(first.expenses[0].id).not.toBe(second.expenses[0].id);
    // Date-only values stay on the same calendar day.
    expect(first.expenses[0].date).toBe('2026-03-01');
  });
});

describe('parseTransferPayloadFromFile', () => {
  it('refuses arbitrary text instead of reading it as an empty backup', () => {
    expect(() => parseTransferPayloadFromFile('notes.txt', 'shopping list\nmilk\neggs\n')).toThrow();
  });

  it('reads JSON with a BOM', () => {
    const { format, payload } = parseTransferPayloadFromFile('backup.json', `﻿${JSON.stringify(basePayload())}`);
    expect(format).toBe('json');
    expect((payload as DataTransferPayload).trips).toHaveLength(1);
  });
});

describe('spreadsheet formula neutralization', () => {
  it('only touches text that a spreadsheet would run', () => {
    expect(neutralizeSpreadsheetFormula('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(neutralizeSpreadsheetFormula('@cmd')).toBe("'@cmd");
    expect(neutralizeSpreadsheetFormula('-12.50')).toBe('-12.50');
    expect(neutralizeSpreadsheetFormula('Taxi')).toBe('Taxi');
  });

  it('is reversed on import', () => {
    expect(restoreSpreadsheetFormula("'=SUM(A1)")).toBe('=SUM(A1)');
    expect(restoreSpreadsheetFormula("'quoted")).toBe("'quoted");
  });
});
