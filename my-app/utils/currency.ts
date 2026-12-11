export const DEFAULT_CURRENCY = 'USD';

export const CURRENCY_OPTIONS = [
    { code: 'USD', label: 'US Dollar', symbol: '$' },
    { code: 'EUR', label: 'Euro', symbol: '€' },
    { code: 'GBP', label: 'British Pound', symbol: '£' },
    { code: 'INR', label: 'Indian Rupee', symbol: '₹' },
    { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
    { code: 'AUD', label: 'Australian Dollar', symbol: 'A$' },
    { code: 'CAD', label: 'Canadian Dollar', symbol: 'C$' },
    { code: 'SGD', label: 'Singapore Dollar', symbol: 'S$' },
] as const;

export type CurrencyCode = (typeof CURRENCY_OPTIONS)[number]['code'];

export const isSupportedCurrency = (currency: string): currency is CurrencyCode => {
    return CURRENCY_OPTIONS.some((option) => option.code === currency);
};

export const normalizeCurrency = (currency?: string): CurrencyCode => {
    if (currency && isSupportedCurrency(currency)) {
        return currency;
    }

    return DEFAULT_CURRENCY;
};

export const getDeviceLocale = () => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
    } catch {
        return 'en-US';
    }
};

export const getCurrencySymbol = (currency?: string, locale = getDeviceLocale()) => {
    const normalizedCurrency = normalizeCurrency(currency);

    try {
        const parts = new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: normalizedCurrency,
            currencyDisplay: 'narrowSymbol',
        }).formatToParts(0);
        const symbol = parts.find((part) => part.type === 'currency')?.value;
        if (symbol) {
            return symbol;
        }
    } catch {
        // Fallback below.
    }

    const option = CURRENCY_OPTIONS.find((item) => item.code === normalizedCurrency);
    return option?.symbol || DEFAULT_CURRENCY;
};

// For an expense's local currency, which can be any code the user typed;
// formatCurrencyValue only knows the app's own list and would show it as USD.
export const formatForeignAmount = (amount: number, currencyCode: string, locale = getDeviceLocale()) => {
    try {
        return new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode }).format(amount);
    } catch {
        return `${amount.toLocaleString(locale)} ${currencyCode}`;
    }
};

export const formatCurrencyValue = (amount: number, currency?: string, locale = getDeviceLocale()) => {
    const normalizedCurrency = normalizeCurrency(currency);
    const safeAmount = Number.isFinite(amount) ? amount : 0;

    try {
        return new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: normalizedCurrency,
        }).format(safeAmount);
    } catch {
        return new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: DEFAULT_CURRENCY,
        }).format(safeAmount);
    }
};