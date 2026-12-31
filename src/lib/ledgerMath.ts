import type {
  ExpenseRecord,
  MemberName,
  MemberSplit,
  MemberSummary,
  SettlementRecord,
  SimplifiedTransfer,
} from '../types/ledger.ts';

/**
 * Format integer paise as Indian Rupees (e.g. 60000 -> "₹600", 12345 -> "₹123.45").
 * Omits ".00" when exact whole rupees to match the SettleFlow Stitch layout cleanly.
 */
export function formatINRFromPaise(paise: number, options?: { signed?: boolean }): string {
  const safe = Math.round(paise);
  const negative = safe < 0;
  const absPaise = Math.abs(safe);
  const rupeesWhole = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;
  const formattedWhole = rupeesWhole.toLocaleString('en-IN');
  const value = remPaise === 0 ? `₹${formattedWhole}` : `₹${formattedWhole}.${String(remPaise).padStart(2, '0')}`;
  if (negative) return `-${value}`;
  if (options?.signed && safe > 0) return `+${value}`;
  return value;
}

/**
 * Format integer paise as a rupee numeric string for controlled inputs.
 */
export function paiseToRupeeInput(paise: number): string {
  const safe = Math.round(paise);
  if (safe % 100 === 0) return String(safe / 100);
  return (safe / 100).toFixed(2);
}

/**
 * Parse a decimal rupee input string into exact integer paise (no floating-point drift).
 */
export function parseRupeesToPaise(input: string | number): number {
  const raw = typeof input === 'number' ? String(input) : input.trim();
  if (!raw) return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

/**
 * Split an integer paise amount evenly across members without losing a single paisa.
 * Any remainder paise (e.g. 10000 / 3 -> 3333 each, rem 1) are assigned to the earliest members.
 */
export function splitEquallyPaise(
  totalPaise: number,
  members: MemberName[]
): Record<MemberName, MemberSplit> {
  const safeTotal = Math.max(0, Math.round(totalPaise));
  const count = members.length;
  const splits: Record<MemberName, MemberSplit> = {};
  if (count === 0) return splits;

  const base = Math.floor(safeTotal / count);
  const remainder = safeTotal - base * count;

  let pctAssigned = 0;
  members.forEach((member, idx) => {
    const memberPaise = base + (idx < remainder ? 1 : 0);
    let pct: number;
    if (safeTotal === 0) {
      pct = 0;
    } else if (idx === count - 1) {
      pct = Number((100 - pctAssigned).toFixed(2));
    } else {
      pct = Number(((memberPaise / safeTotal) * 100).toFixed(2));
      pctAssigned += pct;
    }
    splits[member] = { paise: memberPaise, percent: pct };
  });

  return splits;
}

/**
 * Compute exact member summaries and simplified transfers using the Min-Cash-Flow greedy algorithm.
 * Strictly operates in integer paise.
 */
export function computeGroupLedger(
  members: MemberName[],
  expenses: ExpenseRecord[],
  settlements: SettlementRecord[],
  currentUserLabel = 'You'
): {
  totalSpendPaise: number;
  rawDebtEdgeCount: number;
  memberSummaries: MemberSummary[];
  youSummary: MemberSummary;
  simplifiedPayments: SimplifiedTransfer[];
} {
  const paid: Record<MemberName, number> = {};
  const share: Record<MemberName, number> = {};
  const net: Record<MemberName, number> = {};

  members.forEach((m) => {
    paid[m] = 0;
    share[m] = 0;
    net[m] = 0;
  });

  let totalSpendPaise = 0;
  let rawDebtEdgeCount = 0;

  for (const exp of expenses) {
    totalSpendPaise += exp.amountPaise;
    if (paid[exp.paidBy] !== undefined) {
      paid[exp.paidBy] += exp.amountPaise;
      net[exp.paidBy] += exp.amountPaise;
    }
    for (const m of members) {
      const owed = exp.splits[m]?.paise ?? 0;
      share[m] += owed;
      net[m] -= owed;
      if (m !== exp.paidBy && owed > 0) {
        rawDebtEdgeCount += 1;
      }
    }
  }

  for (const settlement of settlements) {
    if (net[settlement.from] !== undefined) {
      net[settlement.from] += settlement.amountPaise;
    }
    if (net[settlement.to] !== undefined) {
      net[settlement.to] -= settlement.amountPaise;
    }
  }

  const memberSummaries: MemberSummary[] = members.map((name) => ({
    name,
    paidPaise: paid[name],
    sharePaise: share[name],
    netPaise: net[name],
  }));

  const youSummary =
    memberSummaries.find((m) => m.name === currentUserLabel) ??
    memberSummaries[0] ?? {
      name: currentUserLabel,
      paidPaise: 0,
      sharePaise: 0,
      netPaise: 0,
    };

  // Min-Cash-Flow Greedy Algorithm
  const debtors: Array<{ name: MemberName; amount: number }> = [];
  const creditors: Array<{ name: MemberName; amount: number }> = [];

  for (const summary of memberSummaries) {
    if (summary.netPaise < 0) {
      debtors.push({ name: summary.name, amount: -summary.netPaise });
    } else if (summary.netPaise > 0) {
      creditors.push({ name: summary.name, amount: summary.netPaise });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const simplifiedPayments: SimplifiedTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);
    if (amount > 0) {
      simplifiedPayments.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amountPaise: amount,
      });
    }
    debtors[i].amount -= amount;
    creditors[j].amount -= amount;
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }

  return {
    totalSpendPaise,
    rawDebtEdgeCount,
    memberSummaries,
    youSummary,
    simplifiedPayments,
  };
}

export function generateIdempotencyKey(): string {
  const bytes = new Uint8Array(3);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let k = 0; k < 3; k++) bytes[k] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `req-${hex}`;
}

export function formatShortTime(date: Date = new Date()): string {
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}
