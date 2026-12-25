import { DEFAULT_CURRENCY, normalizeCurrency } from './currency';
import { CSV_BOM, escapeCsvField, restoreSpreadsheetFormula, stripBom } from './csv';
import { toDateKey } from './date';
import { generateId } from '../store/utils';
import type {
    Category,
    DataTransferPayload,
    Expense,
    ExpenseAttachment,
    Trip,
} from '../store/types';

export type DataTransferFormat = 'json' | 'csv';

type CsvRecord = Record<string, string>;

const CSV_HEADERS = [
    'recordType',
    'baseCurrency',
    'tripId',
    'tripTitle',
    'tripStartDate',
    'tripEndDate',
    'tripBudget',
    'tripCreatedAt',
    'categoryId',
    'categoryName',
    'categoryIcon',
    'categoryColor',
    'expenseId',
    'expenseTitle',
    'expenseAmount',
    'expenseDate',
    'expenseNote',
    'expenseTags',
    'expenseLocalCurrency',
    'expenseLocalAmount',
    'expenseExchangeRate',
    'expenseAttachments',
] as const;

const DEFAULT_CSV_CATEGORY_ICON = 'Tag';
const DEFAULT_CSV_CATEGORY_COLOR = '#3B82F6';

const isValidHexColor = (value: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);

const toIsoTimestamp = (value: string) => {
    if (!value) {
        return null;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }

    return date.toISOString();
};

const toFiniteNumber = (value: string) => {
    if (!value) {
        return null;
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
        return null;
    }

    return parsed;
};

const normalizeCurrencyCode = (value: string) => {
    const normalized = value.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(normalized)) {
        return null;
    }

    return normalized;
};

const serializeCsvRow = (values: unknown[]) => values.map(escapeCsvField).join(',');

// A CSV only counts as a Jetsum export if it has a trip title column, so a
// random text file can't be read as an empty "backup".
const TRIP_TITLE_HEADERS = ['tripTitle', 'trip_title'];

const parseCsvMatrix = (input: string) => {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentValue = '';
    let inQuotes = false;

    for (let index = 0; index < input.length; index += 1) {
        const char = input[index];

        if (inQuotes) {
            if (char === '"') {
                if (input[index + 1] === '"') {
                    currentValue += '"';
                    index += 1;
                } else {
                    inQuotes = false;
                }
            } else {
                currentValue += char;
            }

            continue;
        }

        if (char === '"') {
            inQuotes = true;
            continue;
        }

        if (char === ',') {
            currentRow.push(currentValue);
            currentValue = '';
            continue;
        }

        if (char === '\n') {
            currentRow.push(currentValue);
            rows.push(currentRow);
            currentRow = [];
            currentValue = '';
            continue;
        }

        if (char === '\r') {
            continue;
        }

        currentValue += char;
    }

    currentRow.push(currentValue);
    if (currentRow.some((value) => value.length > 0) || rows.length === 0) {
        rows.push(currentRow);
    }

    return rows;
};

const parseCsvRecords = (content: string): CsvRecord[] => {
    const matrix = parseCsvMatrix(stripBom(content));
    if (matrix.length === 0) {
        throw new Error('CSV file is empty.');
    }

    const headers = matrix[0].map((value) => value.trim());
    if (headers.length === 0 || headers.every((value) => !value)) {
        throw new Error('CSV header row is missing.');
    }

    if (!headers.some((header) => TRIP_TITLE_HEADERS.includes(header))) {
        throw new Error('This CSV is not a Jetsum export.');
    }

    return matrix
        .slice(1)
        .map((row) => {
            const paddedRow = [...row];
            while (paddedRow.length < headers.length) {
                paddedRow.push('');
            }

            const record: CsvRecord = {};
            headers.forEach((header, index) => {
                record[header] = restoreSpreadsheetFormula((paddedRow[index] || '').trim());
            });

            return record;
        })
        .filter((record) => Object.values(record).some((value) => value !== ''));
};

const getRecordValue = (record: CsvRecord, keys: string[]) => {
    for (const key of keys) {
        const value = record[key];
        if (typeof value === 'string' && value.trim() !== '') {
            return value.trim();
        }
    }

    return '';
};

const parseTags = (value: string) => {
    if (!value) {
        return undefined;
    }

    const tags = value
        .split('|')
        .map((tag) => tag.trim())
        .filter(Boolean);

    return tags.length > 0 ? tags : undefined;
};

const parseAttachments = (value: string) => {
    if (!value) {
        return undefined;
    }

    try {
        const parsed = JSON.parse(value);
        if (!Array.isArray(parsed)) {
            return undefined;
        }

        const attachments = parsed
            .map((item): ExpenseAttachment | null => {
                if (!item || typeof item !== 'object') {
                    return null;
                }

                const uri = typeof item.uri === 'string' ? item.uri.trim() : '';
                if (!uri) {
                    return null;
                }

                const fallbackName = uri.split('/').pop()?.split('?')[0] || 'Attachment';
                const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : fallbackName;
                const mimeType = typeof item.mimeType === 'string' && item.mimeType.trim()
                    ? item.mimeType.trim()
                    : undefined;
                const sizeValue = typeof item.size === 'number' ? item.size : Number(item.size);

                return {
                    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `${Date.now()}-${uri}`,
                    name,
                    uri,
                    mimeType,
                    size: Number.isFinite(sizeValue) && sizeValue >= 0 ? sizeValue : undefined,
                };
            })
            .filter((item): item is ExpenseAttachment => Boolean(item));

        return attachments.length > 0 ? attachments : undefined;
    } catch {
        return undefined;
    }
};

export const serializeTransferPayloadToJson = (payload: DataTransferPayload) => {
    return JSON.stringify(payload, null, 2);
};

export const serializeTransferPayloadToCsv = (payload: DataTransferPayload) => {
    const lines: string[] = [serializeCsvRow([...CSV_HEADERS])];
    const categoryById = new Map(payload.categories.map((category) => [category.id, category]));
    const expensesByTripId = new Map<string, Expense[]>();

    payload.expenses.forEach((expense) => {
        const list = expensesByTripId.get(expense.tripId) || [];
        list.push(expense);
        expensesByTripId.set(expense.tripId, list);
    });

    payload.trips.forEach((trip) => {
        const tripExpenses = expensesByTripId.get(trip.id) || [];

        if (tripExpenses.length === 0) {
            lines.push(
                serializeCsvRow([
                    'trip',
                    payload.currency,
                    trip.id,
                    trip.title,
                    trip.startDate,
                    trip.endDate,
                    trip.budget,
                    trip.createdAt,
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                    '',
                ])
            );
            return;
        }

        tripExpenses.forEach((expense) => {
            const category = categoryById.get(expense.categoryId);

            lines.push(
                serializeCsvRow([
                    'expense',
                    payload.currency,
                    trip.id,
                    trip.title,
                    trip.startDate,
                    trip.endDate,
                    trip.budget,
                    trip.createdAt,
                    category?.id || expense.categoryId,
                    category?.name || '',
                    category?.icon || '',
                    category?.color || '',
                    expense.id,
                    expense.title,
                    expense.amount,
                    expense.date,
                    expense.note || '',
                    (expense.tags || []).join('|'),
                    expense.localCurrency || '',
                    expense.localAmount ?? '',
                    expense.exchangeRate ?? '',
                    expense.attachments ? JSON.stringify(expense.attachments) : '',
                ])
            );
        });
    });

    return CSV_BOM + lines.join('\n');
};

export const parseTransferPayloadFromJson = (content: string): unknown => {
    try {
        return JSON.parse(stripBom(content));
    } catch {
        throw new Error('Invalid JSON file.');
    }
};

export const parseTransferPayloadFromCsv = (content: string): DataTransferPayload => {
    const records = parseCsvRecords(content);
    if (records.length === 0) {
        throw new Error('CSV file has no data rows.');
    }

    const tripsById = new Map<string, Trip>();
    const categoriesById = new Map<string, Category>();
    const expensesById = new Map<string, Expense>();
    const tripKeyToId = new Map<string, string>();
    const categoryNameToId = new Map<string, string>();

    let inferredCurrency: string | null = null;
    let fallbackCategoryId: string | null = null;

    records.forEach((record) => {
        if (!inferredCurrency) {
            inferredCurrency = normalizeCurrencyCode(
                getRecordValue(record, ['baseCurrency', 'currency', 'base_currency'])
            );
        }

        const tripTitle = getRecordValue(record, TRIP_TITLE_HEADERS);
        const tripStartDate = toDateKey(getRecordValue(record, ['tripStartDate', 'trip_start_date']));
        const tripEndDate = toDateKey(getRecordValue(record, ['tripEndDate', 'trip_end_date']));
        const tripBudget = toFiniteNumber(getRecordValue(record, ['tripBudget', 'trip_budget']));
        const tripCreatedAt =
            toIsoTimestamp(getRecordValue(record, ['tripCreatedAt', 'trip_created_at'])) || new Date().toISOString();

        let resolvedTripId = getRecordValue(record, ['tripId', 'trip_id']);

        // Files without id columns get fresh random ids. Ids derived from the row
        // number would repeat in every such file, so a second file's trip would
        // be merged into the first file's trip.
        if (tripTitle && tripStartDate && tripEndDate && tripBudget !== null && tripBudget > 0) {
            const tripMergeKey = `${tripTitle.toLowerCase()}|${tripStartDate}|${tripEndDate}|${tripBudget.toFixed(2)}`;
            resolvedTripId = resolvedTripId || tripKeyToId.get(tripMergeKey) || `trip-${generateId()}`;

            if (!tripsById.has(resolvedTripId)) {
                tripsById.set(resolvedTripId, {
                    id: resolvedTripId,
                    title: tripTitle,
                    startDate: tripStartDate,
                    endDate: tripEndDate,
                    budget: tripBudget,
                    createdAt: tripCreatedAt,
                });
            }

            tripKeyToId.set(tripMergeKey, resolvedTripId);
        }

        const categoryName = getRecordValue(record, ['categoryName', 'category_name']);
        const categoryIcon = getRecordValue(record, ['categoryIcon', 'category_icon']) || DEFAULT_CSV_CATEGORY_ICON;
        const categoryColorRaw = getRecordValue(record, ['categoryColor', 'category_color']);
        const categoryColor = isValidHexColor(categoryColorRaw) ? categoryColorRaw : DEFAULT_CSV_CATEGORY_COLOR;

        let resolvedCategoryId = getRecordValue(record, ['categoryId', 'category_id']);

        if (categoryName) {
            const categoryNameKey = categoryName.toLowerCase();
            resolvedCategoryId =
                resolvedCategoryId
                || categoryNameToId.get(categoryNameKey)
                || `cat-${generateId()}`;

            if (!categoriesById.has(resolvedCategoryId)) {
                categoriesById.set(resolvedCategoryId, {
                    id: resolvedCategoryId,
                    name: categoryName,
                    icon: categoryIcon,
                    color: categoryColor,
                });
            }

            categoryNameToId.set(categoryNameKey, resolvedCategoryId);
        }

        const expenseAmount = toFiniteNumber(getRecordValue(record, ['expenseAmount', 'expense_amount']));
        const expenseDate = toDateKey(getRecordValue(record, ['expenseDate', 'expense_date']));

        if (!resolvedTripId || expenseAmount === null || expenseAmount === 0 || !expenseDate) {
            return;
        }

        if (!resolvedCategoryId) {
            fallbackCategoryId = fallbackCategoryId || 'cat-imported';

            if (!categoriesById.has(fallbackCategoryId)) {
                categoriesById.set(fallbackCategoryId, {
                    id: fallbackCategoryId,
                    name: 'Imported',
                    icon: DEFAULT_CSV_CATEGORY_ICON,
                    color: DEFAULT_CSV_CATEGORY_COLOR,
                });
            }

            resolvedCategoryId = fallbackCategoryId;
        }

        const expenseId = getRecordValue(record, ['expenseId', 'expense_id']) || `exp-${generateId()}`;
        if (expensesById.has(expenseId)) {
            return;
        }

        const expenseTitle = getRecordValue(record, ['expenseTitle', 'expense_title']) || 'Expense';
        const expenseNote = getRecordValue(record, ['expenseNote', 'expense_note']);
        const localCurrency = normalizeCurrencyCode(
            getRecordValue(record, ['expenseLocalCurrency', 'expense_local_currency'])
        );
        const localAmount = toFiniteNumber(getRecordValue(record, ['expenseLocalAmount', 'expense_local_amount']));
        const exchangeRate = toFiniteNumber(
            getRecordValue(record, ['expenseExchangeRate', 'expense_exchange_rate'])
        );

        const parsedExpense: Expense = {
            id: expenseId,
            tripId: resolvedTripId,
            categoryId: resolvedCategoryId,
            title: expenseTitle,
            amount: expenseAmount,
            date: expenseDate,
            note: expenseNote || undefined,
            tags: parseTags(getRecordValue(record, ['expenseTags', 'expense_tags'])),
            attachments: parseAttachments(getRecordValue(record, ['expenseAttachments', 'expense_attachments'])),
            localCurrency:
                localCurrency && localAmount !== null && localAmount > 0 && exchangeRate !== null && exchangeRate > 0
                    ? localCurrency
                    : undefined,
            localAmount:
                localCurrency && localAmount !== null && localAmount > 0 && exchangeRate !== null && exchangeRate > 0
                    ? localAmount
                    : undefined,
            exchangeRate:
                localCurrency && localAmount !== null && localAmount > 0 && exchangeRate !== null && exchangeRate > 0
                    ? exchangeRate
                    : undefined,
        };

        expensesById.set(expenseId, parsedExpense);
    });

    return {
        // The app's former name; kept so backups made before the rename still import.
        app: 'triptrack',
        formatVersion: 3,
        exportedAt: new Date().toISOString(),
        trips: Array.from(tripsById.values()),
        expenses: Array.from(expensesById.values()),
        settlements: [],
        categories: Array.from(categoriesById.values()),
        currency: normalizeCurrency(inferredCurrency || DEFAULT_CURRENCY),
    };
};

export const parseTransferPayloadFromFile = (
    fileName: string,
    content: string
): { format: DataTransferFormat; payload: unknown } => {
    const normalizedName = fileName.toLowerCase();

    if (normalizedName.endsWith('.json')) {
        return {
            format: 'json',
            payload: parseTransferPayloadFromJson(content),
        };
    }

    if (normalizedName.endsWith('.csv')) {
        return {
            format: 'csv',
            payload: parseTransferPayloadFromCsv(content),
        };
    }

    try {
        return {
            format: 'json',
            payload: parseTransferPayloadFromJson(content),
        };
    } catch {
        return {
            format: 'csv',
            payload: parseTransferPayloadFromCsv(content),
        };
    }
};

export const serializeTransferPayload = (
    payload: DataTransferPayload,
    format: DataTransferFormat
) => {
    if (format === 'csv') {
        return serializeTransferPayloadToCsv(payload);
    }

    return serializeTransferPayloadToJson(payload);
};

export const getTransferFileExtension = (format: DataTransferFormat) => {
    return format === 'csv' ? 'csv' : 'json';
};

export const getTransferMimeType = (format: DataTransferFormat) => {
    return format === 'csv' ? 'text/csv' : 'application/json';
};

// The CSV layout has no columns for trip members, payers, split shares,
// settlements or cover images, so it works as a spreadsheet export and
// an additive import, but must never be used to replace the app's data.
export const CSV_IMPORT_LIMITATION =
    'CSV files do not include group members, splits, settlements or cover images.';
