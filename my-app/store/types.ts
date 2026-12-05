export type DataImportMode = 'merge' | 'replace';

export type ExpenseEntryType = 'expense' | 'refund';

export interface TripMember {
  id: string;
  name: string;
  addedAt: string; // ISO string
}

export interface ExpenseSplitShare {
  memberId: string;
  amount: number;
}

export interface SettlementRecord {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  date: string; // ISO string
}

export interface SettlementSuggestion {
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  amount: number;
}

export interface MemberSettlementBalance {
  memberId: string;
  memberName: string;
  balance: number;
}

export interface TripSettlementSummary {
  memberBalances: MemberSettlementBalance[];
  suggestions: SettlementSuggestion[];
  unassignedExpenseCount: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string; // lucide-react-native icon name
  color: string; // hex color
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amount: number;
  date: string; // calendar day, 'YYYY-MM-DD' (see utils/date.ts)
  categoryId: string;
  note?: string;
  attachments?: ExpenseAttachment[];
  localCurrency?: string;
  localAmount?: number;
  exchangeRate?: number;
  tags?: string[];
  paidByMemberId?: string;
  splitShares?: ExpenseSplitShare[];
}

export interface ExpenseTemplate {
  id: string;
  name: string;
  title: string;
  amount: number;
  entryType: ExpenseEntryType;
  categoryId: string;
  note?: string;
  localCurrency?: string;
  localAmount?: number;
  exchangeRate?: number;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  lastUsedAt?: string;
}

export interface ExpenseAttachment {
  id: string;
  name: string;
  uri: string; // resolve with resolveStoredFileUri() before displaying
  mimeType?: string;
  size?: number;
}

export interface Trip {
  id: string;
  title: string;
  startDate: string; // calendar day, 'YYYY-MM-DD' (see utils/date.ts)
  endDate: string; // calendar day, 'YYYY-MM-DD', inclusive
  budget: number;
  image?: string;
  createdAt: string; // ISO string
  members?: TripMember[];
}

export interface DataTransferPayload {
  app: 'triptrack';
  formatVersion: number;
  exportedAt: string;
  trips: Trip[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  expenseTemplates: ExpenseTemplate[];
  categories: Category[];
  currency: string;
}

export interface DataImportResult {
  mode: DataImportMode;
  importedTrips: number;
  importedExpenses: number;
  importedExpenseTemplates: number;
  importedCategories: number;
  importedMembers: number;
  importedSettlements: number;
  importedCurrency: string;
}

export interface DataImportSummary {
  trips: number;
  expenses: number;
  settlements: number;
  expenseTemplates: number;
  categories: number;
  currency: string;
}

export type PersistedTripState = {
  trips?: unknown;
  expenses?: unknown;
  settlements?: unknown;
  expenseTemplates?: unknown;
  categories?: unknown;
  currency?: unknown;
};

export type PersistableStateSlice = {
  trips: Trip[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  expenseTemplates: ExpenseTemplate[];
  categories: Category[];
  currency: string;
};
