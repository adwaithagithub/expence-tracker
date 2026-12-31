import { useEffect, useState } from 'react';
import {
  formatINRFromPaise,
  paiseToRupeeInput,
  parseRupeesToPaise,
  splitEquallyPaise,
} from '../lib/ledgerMath.ts';
import type {
  AuditLogEntry,
  ExpenseRecord,
  MemberName,
  MemberSplit,
  SplitMode,
} from '../types/ledger.ts';

interface ExpenseDetailScreenProps {
  expense: ExpenseRecord;
  groupName: string;
  members: MemberName[];
  auditLogs: AuditLogEntry[];
  isDark: boolean;
  saving: boolean;
  onToggleTheme: () => void;
  onBack: () => void;
  onSaveSplit: (payload: {
    expenseId: string;
    paidBy: MemberName;
    splitMode: SplitMode;
    splits: Record<MemberName, MemberSplit>;
  }) => Promise<void>;
}

export function ExpenseDetailScreen({
  expense,
  groupName,
  members,
  auditLogs,
  isDark,
  saving,
  onToggleTheme,
  onBack,
  onSaveSplit,
}: ExpenseDetailScreenProps) {
  const [paidBy, setPaidBy] = useState<MemberName>(expense.paidBy);
  const [splitMode, setSplitMode] = useState<SplitMode>(expense.splitMode);
  const [splits, setSplits] = useState<Record<MemberName, MemberSplit>>(expense.splits);
  const [draftInputs, setDraftInputs] = useState<Record<MemberName, string>>(() => {
    const map: Record<MemberName, string> = {};
    members.forEach((m) => {
      const s = expense.splits[m] ?? { paise: 0, percent: 0 };
      map[m] =
        expense.splitMode === 'percent' ? String(s.percent) : paiseToRupeeInput(s.paise);
    });
    return map;
  });

  useEffect(() => {
    setPaidBy(expense.paidBy);
    setSplitMode(expense.splitMode);
    setSplits(expense.splits);
    const map: Record<MemberName, string> = {};
    members.forEach((m) => {
      const s = expense.splits[m] ?? { paise: 0, percent: 0 };
      map[m] =
        expense.splitMode === 'percent' ? String(s.percent) : paiseToRupeeInput(s.paise);
    });
    setDraftInputs(map);
  }, [expense.id, expense.paidBy, expense.splitMode, expense.splits, members]);

  const totalPaise = expense.amountPaise;
  const allocatedPaise = members.reduce((sum, m) => sum + (splits[m]?.paise ?? 0), 0);
  const remainingPaise = totalPaise - allocatedPaise;
  const isValid = remainingPaise === 0;

  const expenseAuditLogs = auditLogs.filter(
    (entry) =>
      entry.expenseId === expense.id ||
      (entry.idempotencyKey && entry.idempotencyKey === expense.idempotencyKey)
  );

  function handleModeChange(nextMode: SplitMode) {
    setSplitMode(nextMode);
    if (nextMode === 'equal') {
      const equal = splitEquallyPaise(totalPaise, members);
      setSplits(equal);
      const nextInputs: Record<MemberName, string> = {};
      members.forEach((m) => {
        nextInputs[m] = paiseToRupeeInput(equal[m]?.paise ?? 0);
      });
      setDraftInputs(nextInputs);
      return;
    }
    const nextInputs: Record<MemberName, string> = {};
    members.forEach((m) => {
      const s = splits[m] ?? { paise: 0, percent: 0 };
      nextInputs[m] = nextMode === 'percent' ? String(s.percent) : paiseToRupeeInput(s.paise);
    });
    setDraftInputs(nextInputs);
  }

  function handleMemberInputChange(member: MemberName, rawValue: string) {
    setDraftInputs((prev) => ({ ...prev, [member]: rawValue }));
    const num = Math.max(0, Number(rawValue || 0));
    if (!Number.isFinite(num)) return;

    if (splitMode === 'percent') {
      const memberPaise = Math.round((num / 100) * totalPaise);
      setSplits((prev) => ({
        ...prev,
        [member]: { paise: memberPaise, percent: Number(num.toFixed(2)) },
      }));
    } else {
      const memberPaise = parseRupeesToPaise(rawValue);
      const percent = totalPaise > 0 ? Number(((memberPaise / totalPaise) * 100).toFixed(2)) : 0;
      setSplits((prev) => ({
        ...prev,
        [member]: { paise: memberPaise, percent },
      }));
    }
  }

  async function handleSave() {
    if (!isValid || saving) return;
    await onSaveSplit({
      expenseId: expense.id,
      paidBy,
      splitMode,
      splits,
    });
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Contextual Header matching Stitch Detail View */}
      <header className="sticky top-0 z-30 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to group balances"
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap shrink-0 hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Back</span>
            </button>
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                {expense.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              disabled={!isValid || saving}
              onClick={handleSave}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-[0.98] disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                check
              </span>
              <span>{saving ? 'Saving…' : 'Save split'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-lg py-gutter-lg md:py-gutter-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left 7 Columns: Expense Summary & Custom Split Editor */}
          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            {/* Expense Hero Summary */}
            <section className="animate-enter-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Total bill
                  </span>
                  <div className="flex flex-wrap items-baseline gap-gutter-sm">
                    <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {formatINRFromPaise(totalPaise)}
                    </h1>
                  </div>
                </div>

                <div className="flex flex-col items-start sm:items-end gap-gutter-xs">
                  <label
                    htmlFor="detail-payer-select"
                    className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Paid by
                  </label>
                  <select
                    id="detail-payer-select"
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-md py-gutter-xs font-label text-label-lg text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                  >
                    {members.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </header>

              <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {groupName} · {expense.time}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ACID · {members.length} expense_splits rows
                </span>
              </div>
            </section>

            {/* Custom Split Mode Editor */}
            <section className="animate-enter-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Split breakdown
                </h2>

                <div className="flex items-center gap-gutter-xs" role="tablist" aria-label="Split mode">
                  {(
                    [
                      { id: 'equal', label: 'Equally' },
                      { id: 'exact', label: 'Exact ₹' },
                      { id: 'percent', label: 'Percent %' },
                    ] as const
                  ).map((tab) => {
                    const active = splitMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleModeChange(tab.id)}
                        className={`px-gutter-md py-gutter-xs rounded font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                            : 'border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </header>

              <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {members.map((member) => {
                  const memberPaise = splits[member]?.paise ?? 0;
                  const suffix = splitMode === 'percent' ? '%' : '₹';

                  return (
                    <div
                      key={member}
                      className="py-gutter-md first:pt-0 last:pb-0 flex items-center justify-between gap-gutter-md"
                    >
                      <div className="flex items-center gap-gutter-sm">
                        <div className="w-8 h-8 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center font-label text-label-lg shrink-0">
                          {member.charAt(0)}
                        </div>
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {member}
                          </span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {formatINRFromPaise(memberPaise)} · {splits[member]?.percent ?? 0}%
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-gutter-xs">
                        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {suffix}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          aria-label={`${member} ${splitMode === 'percent' ? 'percentage' : 'amount'}`}
                          readOnly={splitMode === 'equal'}
                          value={draftInputs[member] ?? '0'}
                          onChange={(e) => handleMemberInputChange(member, e.target.value)}
                          className="w-24 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs text-right font-body text-body-md text-light-on-surface dark:text-dark-on-surface tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary read-only:opacity-80"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      isValid
                        ? 'text-light-primary dark:text-dark-primary'
                        : 'text-light-tertiary dark:text-dark-tertiary'
                    }`}
                    aria-hidden="true"
                  >
                    {isValid ? 'check_circle' : 'error'}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                    {isValid
                      ? `Total matches ${formatINRFromPaise(totalPaise)}`
                      : `Split total is ${formatINRFromPaise(allocatedPaise)} (must equal ${formatINRFromPaise(totalPaise)})`}
                  </span>
                </div>
                <span
                  className={`font-mono text-mono-sm tabular-nums ${
                    isValid
                      ? 'text-light-primary dark:text-dark-primary'
                      : 'text-light-tertiary dark:text-dark-tertiary'
                  }`}
                >
                  {formatINRFromPaise(remainingPaise, { signed: remainingPaise > 0 })} remaining
                </span>
              </div>
            </section>
          </div>

          {/* Right 5 Columns: Database Row Preview & Immutable History */}
          <aside className="lg:col-span-5 animate-enter-3 flex flex-col gap-gutter-lg">
            {/* expense_splits Preview */}
            <section className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    table_rows
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    expense_splits
                  </h2>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Share summary
                </span>
              </header>

              <div className="flex flex-col gap-gutter-xs">
                {members.map((member) => (
                  <div
                    key={member}
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex items-center justify-between gap-gutter-sm"
                  >
                    <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {member} owes
                    </span>
                    <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
                      {formatINRFromPaise(splits[member]?.paise ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Immutable Audit Trail */}
            <section className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    verified_user
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    History
                  </h2>
                </div>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {expenseAuditLogs.length} {expenseAuditLogs.length === 1 ? 'entry' : 'entries'}
                </span>
              </header>

              <div className="flex flex-col gap-gutter-xs">
                {expenseAuditLogs.length === 0 ? (
                  <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No audit records yet for this expense.
                  </div>
                ) : (
                  expenseAuditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs"
                    >
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                        <strong>{log.actor}</strong> {log.action}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {log.detail
                          .replace(/^\d+\s*paise\s*·?\s*/i, '')
                          .replace(/Key\s+req-[a-z0-9_-]+/i, '')
                          .replace(/^\s*·\s*|\s*·\s*$/g, '')
                          .trim() || 'Recorded'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
