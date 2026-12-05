import { ExpenseAttachment, TripMember, ExpenseSplitShare, ExpenseEntryType } from './types';

export const generateId = () => Math.random().toString(36).substring(2, 9) + Date.now().toString(36);

export const toMinorUnits = (amount: number) => Math.round(amount * 100);

export const fromMinorUnits = (amount: number) => Number((amount / 100).toFixed(2));

export const createTripMemberMapKey = (tripId: string, memberId: string) => `${tripId}:${memberId}`;

export const toNormalizedIso = (value: unknown) => {
  if (typeof value !== 'string') {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
};

export const normalizeName = (value: unknown) => {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().replace(/\s+/g, ' ');
};

export const normalizeTags = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const tags = Array.from(
    new Set(
      value
        .filter((tag): tag is string => typeof tag === 'string')
        .map((tag) => tag.trim())
        .filter(Boolean)
    )
  );

  return tags.length > 0 ? tags : undefined;
};

export const normalizeOptionalCurrencyCode = (value: unknown) => {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    return undefined;
  }

  return normalized;
};

export const normalizePositiveNumber = (value: unknown) => {
  const numericValue = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return undefined;
  }

  return numericValue;
};

export const normalizeEntryType = (value: unknown): ExpenseEntryType => {
  return value === 'refund' ? 'refund' : 'expense';
};

export const resolveForeignCurrencyFields = (
  currencyValue: unknown,
  amountValue: unknown,
  rateValue: unknown
) => {
  const localCurrency = normalizeOptionalCurrencyCode(currencyValue);
  const localAmount = normalizePositiveNumber(amountValue);
  const exchangeRate = normalizePositiveNumber(rateValue);

  if (!localCurrency || localAmount === undefined || exchangeRate === undefined) {
    return {
      localCurrency: undefined,
      localAmount: undefined,
      exchangeRate: undefined,
    };
  }

  return {
    localCurrency,
    localAmount,
    exchangeRate,
  };
};

export const isValidHexColor = (value: unknown) => {
  if (typeof value !== 'string') {
    return false;
  }

  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
};

export const normalizePersistedAttachment = (raw: any): ExpenseAttachment | null => {
  const uri = typeof raw?.uri === 'string' ? raw.uri.trim() : '';
  if (!uri) {
    return null;
  }

  const fallbackName = uri.split('/').pop()?.split('?')[0] || 'Attachment';
  const name = typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : fallbackName;
  const mimeType = typeof raw?.mimeType === 'string' && raw.mimeType.trim()
    ? raw.mimeType.trim()
    : undefined;
  const rawSize = typeof raw?.size === 'number' ? raw.size : Number(raw?.size);

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `att-${generateId()}`,
    name,
    uri,
    mimeType,
    size: Number.isFinite(rawSize) && rawSize >= 0 ? rawSize : undefined,
  };
};

export const normalizeExpenseAttachments = (value: unknown): ExpenseAttachment[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const attachments = value
    .map(normalizePersistedAttachment)
    .filter((attachment): attachment is ExpenseAttachment => Boolean(attachment));

  if (attachments.length === 0) {
    return undefined;
  }

  const uniqueAttachments = attachments.filter((attachment, index, all) => {
    return all.findIndex((item) => item.uri === attachment.uri) === index;
  });

  return uniqueAttachments.length > 0 ? uniqueAttachments : undefined;
};

export const normalizePersistedTripMember = (raw: any): TripMember | null => {
  const name = normalizeName(raw?.name);
  const addedAt = toNormalizedIso(raw?.addedAt) || new Date().toISOString();

  if (!name) {
    return null;
  }

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id : `member-${generateId()}`,
    name,
    addedAt,
  };
};

export const normalizeTripMembers = (value: unknown): TripMember[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const members = value
    .map(normalizePersistedTripMember)
    .filter((member): member is TripMember => Boolean(member));

  if (members.length === 0) {
    return undefined;
  }

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const uniqueMembers = members.filter((member) => {
    const normalizedName = member.name.toLowerCase();
    if (seenIds.has(member.id) || seenNames.has(normalizedName)) {
      return false;
    }

    seenIds.add(member.id);
    seenNames.add(normalizedName);
    return true;
  });

  return uniqueMembers.length > 0 ? uniqueMembers : undefined;
};

export const normalizeExpenseSplitShares = (
  value: unknown,
  memberIdSet?: Set<string>
): ExpenseSplitShare[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const mergedShares = new Map<string, number>();

  value.forEach((raw) => {
    const memberId = typeof raw?.memberId === 'string' ? raw.memberId : '';
    const amount = normalizePositiveNumber(raw?.amount);

    if (!memberId || amount === undefined) {
      return;
    }

    if (memberIdSet && !memberIdSet.has(memberId)) {
      return;
    }

    mergedShares.set(memberId, (mergedShares.get(memberId) || 0) + amount);
  });

  if (mergedShares.size === 0) {
    return undefined;
  }

  const normalizedShares = Array.from(mergedShares.entries())
    .map(([memberId, amount]) => ({
      memberId,
      amount: Number(amount.toFixed(2)),
    }))
    .filter((share) => share.amount > 0);

  if (normalizedShares.length === 0) {
    return undefined;
  }

  const totalAmount = normalizedShares.reduce((sum, share) => sum + share.amount, 0);
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    return undefined;
  }

  return normalizedShares;
};

export const resolveExpenseGroupFields = (
  paidByValue: unknown,
  splitSharesValue: unknown,
  memberIdSet?: Set<string>
) => {
  const paidByMemberId = typeof paidByValue === 'string' ? paidByValue : '';
  const splitShares = normalizeExpenseSplitShares(splitSharesValue, memberIdSet);

  if (!memberIdSet || memberIdSet.size === 0 || !paidByMemberId || !memberIdSet.has(paidByMemberId) || !splitShares) {
    return {
      paidByMemberId: undefined,
      splitShares: undefined,
    };
  }

  return {
    paidByMemberId,
    splitShares,
  };
};

export const dedupeById = <T extends { id: string }>(items: T[]) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) {
      return false;
    }

    seen.add(item.id);
    return true;
  });
};
