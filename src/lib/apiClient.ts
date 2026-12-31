import type {
  AuthSessionResponse,
  GroupBalancesResponse,
  GroupInfo,
  MemberName,
  MemberSplit,
  PersonalExpenseCategory,
  PersonalExpensesResponse,
  SplitMode,
} from '../types/ledger.ts';

// Strictly in-memory Access Token — never persisted in localStorage or sessionStorage.
let memoryAccessToken: string | null = null;
let inflightRefresh: Promise<AuthSessionResponse | null> | null = null;

export function setInMemoryAccessToken(token: string | null): void {
  memoryAccessToken = token;
}

export function getInMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseErrorResponse(res: Response): Promise<{ error: string; code?: string }> {
  try {
    const data = (await res.json()) as { error?: string; code?: string };
    return {
      error: data.error || `Request failed (${res.status})`,
      code: data.code,
    };
  } catch {
    return { error: `Request failed (${res.status})` };
  }
}

async function attemptSilentRefresh(): Promise<AuthSessionResponse | null> {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'SettleFlow',
        },
      });
      if (!res.ok) {
        memoryAccessToken = null;
        return null;
      }
      const data = (await res.json()) as AuthSessionResponse;
      memoryAccessToken = data.accessToken;
      return data;
    } catch {
      memoryAccessToken = null;
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

async function authedFetch<T>(
  url: string,
  init: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'SettleFlow');
  if (memoryAccessToken) {
    headers.set('Authorization', `Bearer ${memoryAccessToken}`);
  }

  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && allowRetry) {
    const refreshed = await attemptSilentRefresh();
    if (refreshed?.accessToken) {
      return authedFetch<T>(url, init, false);
    }
  }

  if (!res.ok) {
    const parsed = await parseErrorResponse(res);
    throw new ApiError(parsed.error, res.status, parsed.code);
  }

  return (await res.json()) as T;
}

export async function getBootstrapStatus(): Promise<{
  hasClaimedWorkspace: boolean;
  defaultEmail: string;
}> {
  const res = await fetch('/api/auth/bootstrap-status', { credentials: 'include' });
  if (!res.ok) {
    return { hasClaimedWorkspace: false, defaultEmail: 'you@settleflow.in' };
  }
  return (await res.json()) as { hasClaimedWorkspace: boolean; defaultEmail: string };
}

export async function tryRestoreSession(): Promise<AuthSessionResponse | null> {
  return attemptSilentRefresh();
}

export async function loginWithPassword(
  email: string,
  password: string
): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'SettleFlow',
    },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const parsed = await parseErrorResponse(res);
    throw new ApiError(parsed.error, res.status, parsed.code);
  }
  const data = (await res.json()) as AuthSessionResponse;
  memoryAccessToken = data.accessToken;
  return data;
}

export async function registerAccount(
  name: string,
  email: string,
  password: string
): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'SettleFlow',
    },
    body: JSON.stringify({ name, email, password }),
  });
  if (!res.ok) {
    const parsed = await parseErrorResponse(res);
    throw new ApiError(parsed.error, res.status, parsed.code);
  }
  const data = (await res.json()) as AuthSessionResponse;
  memoryAccessToken = data.accessToken;
  return data;
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'SettleFlow',
      },
    });
  } finally {
    memoryAccessToken = null;
  }
}

export async function fetchGroupBalances(groupId = 'group-101'): Promise<GroupBalancesResponse> {
  return authedFetch<GroupBalancesResponse>(
    `/api/groups/${encodeURIComponent(groupId)}/balances`
  );
}

export async function createGroup(payload: {
  name: string;
  members: MemberName[];
}): Promise<{ group: GroupInfo; balances: GroupBalancesResponse }> {
  return authedFetch<{ group: GroupInfo; balances: GroupBalancesResponse }>('/api/groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function addGroupMember(
  groupId: string,
  name: MemberName
): Promise<{ group: GroupInfo; balances: GroupBalancesResponse }> {
  return authedFetch<{ group: GroupInfo; balances: GroupBalancesResponse }>(
    `/api/groups/${encodeURIComponent(groupId)}/members`,
    {
      method: 'POST',
      body: JSON.stringify({ name }),
    }
  );
}

export interface CreateExpensePayload {
  groupId: string;
  title: string;
  paidBy: MemberName;
  amountPaise: number;
  idempotencyKey: string;
  simulateFailure?: boolean;
}

export interface CreateExpenseResult {
  idempotentReplay: boolean;
  idempotencyKey: string;
  balances: GroupBalancesResponse;
}

export async function createExpense(
  payload: CreateExpensePayload
): Promise<CreateExpenseResult> {
  const headers: Record<string, string> = {
    'Idempotency-Key': payload.idempotencyKey,
  };
  if (payload.simulateFailure) {
    headers['X-Simulate-Failure'] = 'true';
  }
  return authedFetch<CreateExpenseResult>('/api/expenses', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      groupId: payload.groupId,
      title: payload.title,
      paidBy: payload.paidBy,
      amountPaise: payload.amountPaise,
      idempotencyKey: payload.idempotencyKey,
    }),
  });
}

export async function updateExpenseSplits(
  expenseId: string,
  payload: {
    paidBy: MemberName;
    splitMode: SplitMode;
    splits: Record<MemberName, MemberSplit>;
  }
): Promise<{ balances: GroupBalancesResponse }> {
  return authedFetch<{ balances: GroupBalancesResponse }>(
    `/api/expenses/${encodeURIComponent(expenseId)}/splits`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export async function createSettlement(payload: {
  groupId: string;
  from: MemberName;
  to: MemberName;
  amountPaise: number;
  idempotencyKey: string;
}): Promise<{ idempotentReplay: boolean; balances: GroupBalancesResponse }> {
  return authedFetch<{ idempotentReplay: boolean; balances: GroupBalancesResponse }>(
    '/api/settlements',
    {
      method: 'POST',
      headers: {
        'Idempotency-Key': payload.idempotencyKey,
      },
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchPersonalExpenses(): Promise<PersonalExpensesResponse> {
  return authedFetch<PersonalExpensesResponse>('/api/personal-expenses');
}

export async function createPersonalExpense(payload: {
  title: string;
  category: PersonalExpenseCategory;
  amountPaise: number;
  note?: string;
}): Promise<PersonalExpensesResponse> {
  return authedFetch<PersonalExpensesResponse>('/api/personal-expenses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deletePersonalExpense(id: string): Promise<PersonalExpensesResponse> {
  return authedFetch<PersonalExpensesResponse>(
    `/api/personal-expenses/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}
