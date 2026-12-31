export type ScreenId = 'login' | 'balances' | 'detail' | 'activity' | 'personal';

export type SplitMode = 'equal' | 'exact' | 'percent';

export type MemberName = string;

export type PersonalExpenseCategory =
  | 'Food'
  | 'Transport'
  | 'Shopping'
  | 'Bills'
  | 'Other';

export interface GroupInfo {
  id: string;
  name: string;
  members: MemberName[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  expiresInSeconds: number;
  user: AuthUser;
  authMode: 'verified' | 'claimed' | 'registered' | 'refreshed';
  handshake: {
    endpoint: string;
    passwordCheckDetail: string;
    accessTokenDetail: string;
    refreshCookieDetail: string;
  };
}

export interface MemberSplit {
  paise: number;
  percent: number;
}

export interface ExpenseRecord {
  id: string;
  groupId: string;
  title: string;
  paidBy: MemberName;
  amountPaise: number;
  splitMode: SplitMode;
  splits: Record<MemberName, MemberSplit>;
  time: string;
  createdAt: string;
  idempotencyKey: string;
  status?: 'saved' | 'syncing' | 'failed';
}

export interface SettlementRecord {
  id: string;
  groupId: string;
  from: MemberName;
  to: MemberName;
  amountPaise: number;
  time: string;
  createdAt: string;
  idempotencyKey: string;
}

export interface AuditLogEntry {
  id: string;
  groupId: string;
  expenseId?: string;
  actor: MemberName;
  action: string;
  detail: string;
  time: string;
  createdAt: string;
  idempotencyKey?: string;
}

export interface IdempotencyLogEntry {
  key: string;
  groupId?: string;
  action: 'expense' | 'settlement' | 'split_update';
  status: 'processed';
  duplicatesBlocked: number;
  summary: string;
  createdAt: string;
}

export interface SimplifiedTransfer {
  from: MemberName;
  to: MemberName;
  amountPaise: number;
}

export interface MemberSummary {
  name: MemberName;
  paidPaise: number;
  sharePaise: number;
  netPaise: number;
}

export interface CacheMeta {
  key: string;
  status: 'HIT' | 'MISS' | 'INVALIDATED';
  latencyMs: number;
  ttlSeconds: number;
  updatedAt: string;
}

export interface GroupBalancesResponse {
  group: GroupInfo;
  groups: GroupInfo[];
  totalSpendPaise: number;
  rawDebtEdgeCount: number;
  youSummary: MemberSummary;
  members: MemberSummary[];
  simplifiedPayments: SimplifiedTransfer[];
  expenses: ExpenseRecord[];
  settlements: SettlementRecord[];
  auditLogs: AuditLogEntry[];
  idempotencyLogs: IdempotencyLogEntry[];
  totalDuplicatesBlocked: number;
  cache: CacheMeta;
}

export interface ActivityFeedItem {
  id: string;
  type: 'expense' | 'settlement';
  expenseId?: string;
  title: string;
  actor: MemberName;
  amountPaise: number;
  splitDetail: string;
  splitRows: Array<{ member: MemberName; paise: number }>;
  time: string;
  createdAt: string;
  idempotencyKey: string;
  status: 'committed' | 'syncing' | 'failed';
}

export interface PersonalExpenseRecord {
  id: string;
  userId: string;
  title: string;
  category: PersonalExpenseCategory;
  amountPaise: number;
  note?: string;
  dateLabel: string;
  createdAt: string;
}

export interface PersonalExpensesResponse {
  expenses: PersonalExpenseRecord[];
  totalSpendPaise: number;
  categoryTotals: Record<PersonalExpenseCategory, number>;
}
