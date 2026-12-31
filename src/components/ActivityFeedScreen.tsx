import { useMemo, useState } from 'react';
import { formatINRFromPaise } from '../lib/ledgerMath.ts';
import type {
  ActivityFeedItem,
  ExpenseRecord,
  GroupBalancesResponse,
} from '../types/ledger.ts';

interface ActivityFeedScreenProps {
  data: GroupBalancesResponse;
  transientItems: ActivityFeedItem[];
  optimisticItemId: string | null;
  rollbackItemId: string | null;
  simulatingRollback: boolean;
  simulatingIdempotency: boolean;
  onSimulateRollback: () => void;
  onSimulateRapidClick: () => void;
  onOpenExpense: (expense: ExpenseRecord) => void;
}

type FilterKey = 'all' | 'expense' | 'settlement';

export function ActivityFeedScreen({
  data,
  transientItems,
  optimisticItemId,
  rollbackItemId,
  simulatingRollback,
  simulatingIdempotency,
  onSimulateRollback,
  onSimulateRapidClick,
  onOpenExpense,
}: ActivityFeedScreenProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const feedItems = useMemo<ActivityFeedItem[]>(() => {
    const expenseItems: ActivityFeedItem[] = data.expenses.map((exp) => {
      const splitRows = data.group.members.map((member) => ({
        member,
        paise: exp.splits[member]?.paise ?? 0,
      }));
      const firstPaise = splitRows[0]?.paise ?? 0;
      const allEqual = splitRows.every((r) => Math.abs(r.paise - firstPaise) <= 1);
      const splitDetail = allEqual
        ? `Split equally · ${formatINRFromPaise(firstPaise)} each`
        : `Custom ${exp.splitMode} split · ${splitRows
            .map((r) => `${r.member} ${formatINRFromPaise(r.paise)}`)
            .join(', ')}`;

      return {
        id: exp.id,
        type: 'expense',
        expenseId: exp.id,
        title: exp.title,
        actor: exp.paidBy,
        amountPaise: exp.amountPaise,
        splitDetail,
        splitRows,
        time: exp.time,
        createdAt: exp.createdAt,
        idempotencyKey: exp.idempotencyKey,
        status: exp.status === 'syncing' ? 'syncing' : exp.status === 'failed' ? 'failed' : 'committed',
      };
    });

    const settlementItems: ActivityFeedItem[] = data.settlements.map((s) => ({
      id: s.id,
      type: 'settlement',
      title: `${s.from} settled with ${s.to}`,
      actor: s.from,
      amountPaise: s.amountPaise,
      splitDetail: 'Min-Cash-Flow direct settlement · Cache invalidated',
      splitRows: [
        { member: s.from, paise: s.amountPaise },
        { member: s.to, paise: -s.amountPaise },
      ],
      time: s.time,
      createdAt: s.createdAt,
      idempotencyKey: s.idempotencyKey,
      status: 'committed',
    }));

    return [...transientItems, ...expenseItems, ...settlementItems].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [data.expenses, data.settlements, data.group.members, transientItems]);

  const filteredItems = useMemo(
    () => feedItems.filter((item) => filter === 'all' || item.type === filter),
    [feedItems, filter]
  );

  const inspectedItem =
    feedItems.find((item) => item.id === selectedId) ?? filteredItems[0] ?? feedItems[0] ?? null;

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-lg py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Page Header + Interactive Simulation Bar */}
      <section className="animate-enter-1 flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            Activity &amp; transaction history
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {data.group.name} · Instant optimistic updates paired with duplicate protection and
            complete history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            disabled={simulatingRollback}
            onClick={onSimulateRollback}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-60"
          >
            <span
              className="material-symbols-outlined text-[16px] text-light-tertiary dark:text-dark-tertiary"
              aria-hidden="true"
            >
              sync_problem
            </span>
            <span>{simulatingRollback ? 'Rolling back…' : 'Simulate server rollback'}</span>
          </button>

          <button
            type="button"
            disabled={simulatingIdempotency}
            onClick={onSimulateRapidClick}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-60"
          >
            <span
              className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              shield
            </span>
            <span>{simulatingIdempotency ? 'Testing 3x tap…' : 'Test 3x rapid click'}</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 8 Columns: Filterable Activity & Transaction History */}
        <section className="lg:col-span-8 animate-enter-2 flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-xs" role="tablist" aria-label="Filter transactions">
              {(
                [
                  { id: 'all', label: 'All events' },
                  { id: 'expense', label: 'Expenses' },
                  { id: 'settlement', label: 'Settlements' },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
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
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {filteredItems.length} {filteredItems.length === 1 ? 'record' : 'records'}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {filteredItems.length === 0 ? (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No transactions match this filter yet.
              </div>
            ) : (
              filteredItems.map((item) => {
                const isOptimistic = item.id === optimisticItemId;
                const isRollingBack = item.id === rollbackItemId;
                const isSelected = inspectedItem?.id === item.id;
                const animClass = isRollingBack
                  ? 'animate-rollback '
                  : isOptimistic
                  ? 'animate-optimistic '
                  : '';

                const iconName = item.type === 'settlement' ? 'swap_horiz' : 'receipt_long';
                const linkedExpense =
                  item.expenseId ? data.expenses.find((e) => e.id === item.expenseId) : undefined;

                return (
                  <article
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`${animClass}cursor-pointer rounded border p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md transition-colors duration-state-change ${
                      isSelected
                        ? 'border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                    }`}
                  >
                    <div className="flex items-start gap-gutter-md min-w-0">
                      <div className="w-9 h-9 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {iconName}
                        </span>
                      </div>
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {item.title}
                          </h3>
                          {item.status === 'syncing' ? (
                            <span className="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container dark:bg-dark-secondary-container font-mono text-mono-sm text-light-on-secondary-container dark:text-dark-on-secondary-container">
                              Optimistic · syncing…
                            </span>
                          ) : item.status === 'failed' ? (
                            <span className="px-gutter-sm py-gutter-xs rounded bg-light-error-container dark:bg-dark-error-container font-mono text-mono-sm text-light-on-error-container dark:text-dark-on-error-container">
                              Rolled back
                            </span>
                          ) : (
                            <span className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              ACID committed
                            </span>
                          )}
                        </div>
                        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {item.splitDetail}
                        </p>
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {item.actor} · {item.time}
                          </span>
                          {linkedExpense && item.status === 'committed' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenExpense(linkedExpense);
                              }}
                              className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                            >
                              Edit split
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-gutter-xs shrink-0">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {formatINRFromPaise(item.amountPaise)}
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* Right 4 Columns: ACID Transaction & Idempotency Inspector */}
        <aside className="lg:col-span-4 animate-enter-3 flex flex-col gap-gutter-lg">
          {/* Latest ACID Transaction Breakdown */}
          <section className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                >
                  database
                </span>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  ACID transaction
                </h2>
              </div>
              <span className="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm whitespace-nowrap">
                All-or-nothing
              </span>
            </header>

            {inspectedItem ? (
              <div className="flex flex-col gap-gutter-sm">
                <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    {inspectedItem.type === 'settlement' ? '1. settlements' : '1. expenses'}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {inspectedItem.type === 'settlement'
                      ? `${inspectedItem.title} (${formatINRFromPaise(inspectedItem.amountPaise)})`
                      : `${inspectedItem.actor} paid ${formatINRFromPaise(inspectedItem.amountPaise)} for ${inspectedItem.title}`}
                  </span>
                </div>
                <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    {inspectedItem.type === 'settlement' ? '2. net_balances' : '2. expense_splits'}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {inspectedItem.splitRows
                      .map((r) => `${r.member}: ${formatINRFromPaise(r.paise, { signed: inspectedItem.type === 'settlement' })}`)
                      .join(' · ')}
                  </span>
                </div>
                <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    3. audit_logs
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Immutable entry appended · {inspectedItem.time}
                  </span>
                </div>
              </div>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Select a transaction to inspect its atomic steps.
              </p>
            )}
          </section>

          {/* Idempotency Guard Log */}
          <section className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                >
                  shield
                </span>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Idempotency log
                </h2>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                {data.totalDuplicatesBlocked} blocked
              </span>
            </header>

            <div className="flex flex-col gap-gutter-xs">
              {data.idempotencyLogs.slice(0, 8).map((entry) => (
                <div
                  key={entry.key}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex items-center justify-between gap-gutter-sm"
                >
                  <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {entry.summary}
                  </span>
                  <span
                    className={`font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums ${
                      entry.duplicatesBlocked > 0
                        ? 'text-light-tertiary dark:text-dark-tertiary'
                        : 'text-light-primary dark:text-dark-primary'
                    }`}
                  >
                    {entry.duplicatesBlocked > 0
                      ? `${entry.duplicatesBlocked} ${
                          entry.duplicatesBlocked === 1 ? 'duplicate' : 'duplicates'
                        } ignored`
                      : 'Processed once'}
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
