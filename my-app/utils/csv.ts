// Excel on Windows reads BOM-less CSV as ANSI, which garbles ₹, € and non-Latin names.
export const CSV_BOM = '﻿';

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const NEUTRALIZED_FORMULA = /^'[=+\-@\t\r]/;

const isNumericText = (value: string) => value.trim() !== '' && Number.isFinite(Number(value));

// Spreadsheet apps run a cell starting with = + - @ as a formula, so a merchant
// named `=HYPERLINK(...)` would execute when the export is opened. Prefixing an
// apostrophe makes it plain text. Numbers like "-12.50" are left alone.
export const neutralizeSpreadsheetFormula = (value: string) => {
  return FORMULA_TRIGGER.test(value) && !isNumericText(value) ? `'${value}` : value;
};

// Reverses neutralizeSpreadsheetFormula when a TripTrack CSV is imported again.
export const restoreSpreadsheetFormula = (value: string) => {
  return NEUTRALIZED_FORMULA.test(value) ? value.slice(1) : value;
};

export const escapeCsvField = (value: unknown) => {
  if (value === undefined || value === null) {
    return '';
  }

  const raw = typeof value === 'string' ? neutralizeSpreadsheetFormula(value) : String(value);
  if (!/[",\n\r]/.test(raw)) {
    return raw;
  }

  return `"${raw.replace(/"/g, '""')}"`;
};

export const stripBom = (content: string) => {
  return content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
};
