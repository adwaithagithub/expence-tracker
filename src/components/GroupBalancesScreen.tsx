import { Plus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { formatINRFromPaise } from '../lib/ledgerMath.ts';
import type {
  ExpenseRecord,
  GroupBalancesResponse,
  SimplifiedTransfer,
} from '../types/ledger.ts';

interface GroupBalancesScreenProps {
  data: GroupBalancesResponse;
  optimisticExpenseId: string | null;
  onSelectGroup: (groupId: string) => void;
  onOpenCreateGroup: () => void;
  onOpenAddMember: () => void;
  onOpenAddExpense: () => void;
  onSelectExpense: (expense: ExpenseRecord) => void;
  onOpenSettleDrawer: (settlement: SimplifiedTransfer) => void;
}

export function GroupBalancesScreen({
  data,
  optimisticExpenseId,
  onSelectGroup,
  onOpenCreateGroup,
  onOpenAddMember,
  onOpenAddExpense,
  onSelectExpense,
  onOpenSettleDrawer,
}: GroupBalancesScreenProps) {
  const [showAlgoMath, setShowAlgoMath] = useState(false);

  const youNet = data.youSummary.netPaise;
  const heroColorClass =
    youNet > 0
      ? 'text-light-primary dark:text-dark-primary'
      : youNet < 0
      ? 'text-light-tertiary dark:text-dark-tertiary'
      : 'text-light-on-surface dark:text-dark-on-surface';

  const heroCaption =
    youNet > 0 ? 'You are owed overall' : youNet < 0 ? 'You owe overall' : 'All settled up';

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-lg py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Group Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div
          className="flex flex-wrap items-center gap-gutter-xs"
          role="tablist"
          aria-label="Switch group"
        >
          {data.groups.map((grp) => {
            const active = grp.id === data.group.id;
            return (
              <button
                key={grp.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectGroup(grp.id)}
                className={`px-gutter-md py-gutter-xs rounded font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                  active
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {grp.name} · {grp.members.length}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenCreateGroup}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New group</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 7 Columns: Net Hero + Simplified Settlements + Expenses Feed */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          {/* Group Net Balance Hero */}
          <section className="animate-enter-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Your net group balance
                </span>
                <div className="flex flex-wrap items-baseline gap-gutter-sm">
                  <h1
                    className={`font-display text-display-lg-mobile md:text-display-lg tabular-nums ${heroColorClass}`}
                  >
                    {formatINRFromPaise(youNet, { signed: true })}
                  </h1>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {heroCaption}
                  </span>
                </div>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Total group spend
                </span>
                <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {formatINRFromPaise(data.totalSpendPaise)}
                </span>
              </div>
            </header>

            <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  You paid
                </span>
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {formatINRFromPaise(data.youSummary.paidPaise)}
                </span>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Your share
                </span>
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {formatINRFromPaise(data.youSummary.sharePaise)}
                </span>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Precision
                </span>
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  Exact · ACID
                </span>
              </div>
            </div>
          </section>

          {/* Simplified Payments (Min-Cash-Flow) */}
          <section className="animate-enter-2 flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Simplified payments
                </h2>
                <span className="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums whitespace-nowrap">
                  {data.simplifiedPayments.length === 0
                    ? 'All settled'
                    : `${data.simplifiedPayments.length} clean ${
                        data.simplifiedPayments.length === 1 ? 'payment' : 'payments'
                      }`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAlgoMath((v) => !v)}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm whitespace-nowrap transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  hub
                </span>
                <span>{showAlgoMath ? 'Hide Min-Cash-Flow math' : 'View Min-Cash-Flow math'}</span>
              </button>
            </div>

            {showAlgoMath && (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    How Min-Cash-Flow simplified this group
                  </span>
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
                    {data.rawDebtEdgeCount} raw debts → {data.simplifiedPayments.length}{' '}
                    {data.simplifiedPayments.length === 1 ? 'transfer' : 'transfers'}
                  </span>
                </div>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Instead of members paying each other back and forth, the server nets every
                  person&apos;s net balance and greedily matches the largest debtor with
                  the largest creditor.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-gutter-sm">
              {data.simplifiedPayments.length === 0 ? (
                <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg flex items-center gap-gutter-md">
                  <span
                    className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    task_alt
                  </span>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Everyone in this group is completely settled up.
                  </p>
                </div>
              ) : (
                data.simplifiedPayments.map((transfer) => (
                  <article
                    key={`${transfer.from}-${transfer.to}-${transfer.amountPaise}`}
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
                  >
                    <div className="flex items-center gap-gutter-md">
                      <div className="w-9 h-9 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center font-title text-title-md shrink-0">
                        {transfer.from.charAt(0)}
                      </div>
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-center gap-gutter-xs">
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {transfer.from}
                          </span>
                          <span
                            className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
                            aria-hidden="true"
                          >
                            arrow_forward
                          </span>
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {transfer.to}
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Min-Cash-Flow direct settlement
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSettleDrawer(transfer)}
                      className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-[0.98]"
                    >
                      Settle {formatINRFromPaise(transfer.amountPaise)}
                    </button>
                  </article>
                ))
              )}
            </div>
          </section>

          {/* Recent Expenses Feed */}
          <section className="animate-enter-3 flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Recent expenses
              </h2>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {data.expenses.length} {data.expenses.length === 1 ? 'expense' : 'expenses'}
              </span>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              {data.expenses.length === 0 ? (
                <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg flex flex-col items-start gap-gutter-sm">
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No expenses in {data.group.name} yet. Add the first shared expense to start
                    tracking balances.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAddExpense}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Add first expense</span>
                  </button>
                </div>
              ) : (
                data.expenses.map((exp) => {
                const isOptimistic = exp.id === optimisticExpenseId;
                const splitValues = Object.values(exp.splits).map((s) => s.paise);
                const allEqual =
                  splitValues.length > 0 &&
                  splitValues.every((v) => Math.abs(v - splitValues[0]) <= 1);
                const splitLabel = allEqual
                  ? `${formatINRFromPaise(splitValues[0] ?? 0)} each`
                  : `Custom ${exp.splitMode} split`;

                return (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => onSelectExpense(exp)}
                    className={`${
                      isOptimistic ? 'animate-optimistic ' : ''
                    }w-full text-left rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-md flex items-center justify-between gap-gutter-md transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary`}
                  >
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {exp.title}
                        </h3>
                        {exp.status === 'syncing' && (
                          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                            Syncing…
                          </span>
                        )}
                      </div>
                      <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Paid by {exp.paidBy} · {splitLabel} · {exp.time}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {formatINRFromPaise(exp.amountPaise)}
                      </span>
                      <span
                        className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        aria-hidden="true"
                      >
                        chevron_right
                      </span>
                    </div>
                  </button>
                );
              })
              )}
            </div>
          </section>
        </div>

        {/* Right 5 Columns: Member Balances + Immutable Audit Log */}
        <aside className="lg:col-span-5 flex flex-col gap-gutter-lg">
          {/* Member Balances */}
          <section className="animate-enter-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Member balances
                </h2>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {data.members.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenAddMember}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add member</span>
              </button>
            </header>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {data.members.map((member) => {
                const colorClass =
                  member.netPaise > 0
                    ? 'text-light-primary dark:text-dark-primary'
                    : member.netPaise < 0
                    ? 'text-light-tertiary dark:text-dark-tertiary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';
                return (
                  <div
                    key={member.name}
                    className="py-gutter-md first:pt-0 last:pb-0 flex items-center justify-between gap-gutter-md"
                  >
                    <div className="flex items-center gap-gutter-sm">
                      <div className="w-8 h-8 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center font-label text-label-lg shrink-0">
                        {member.name.charAt(0)}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {member.name}
                        </span>
                        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          Paid {formatINRFromPaise(member.paidPaise)} · Share{' '}
                          {formatINRFromPaise(member.sharePaise)}
                        </span>
                      </div>
                    </div>
                    <span className={`font-title text-title-md tabular-nums ${colorClass}`}>
                      {formatINRFromPaise(member.netPaise, { signed: true })}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Immutable Audit Log */}
          <section className="animate-enter-4 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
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
                {data.auditLogs.length} {data.auditLogs.length === 1 ? 'entry' : 'entries'}
              </span>
            </header>

            <div className="flex flex-col gap-gutter-sm">
              {data.auditLogs.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      <strong>{log.actor}</strong> {log.action}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0">
                      {log.time}
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {log.detail
                      .replace(/^\d+\s*paise\s*·?\s*/i, '')
                      .replace(/Key\s+req-[a-z0-9_-]+/i, '')
                      .replace(/^\s*·\s*|\s*·\s*$/g, '')
                      .trim() || 'Recorded'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
