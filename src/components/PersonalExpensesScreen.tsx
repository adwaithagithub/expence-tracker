import { Plus, Receipt, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatINRFromPaise } from '../lib/ledgerMath.ts';
import type {
  PersonalExpenseCategory,
  PersonalExpensesResponse,
} from '../types/ledger.ts';

interface PersonalExpensesScreenProps {
  data: PersonalExpensesResponse;
  onOpenAddPersonal: () => void;
  onDeletePersonal: (id: string) => void;
}

const ALL_CATEGORIES: PersonalExpenseCategory[] = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Other',
];

export function PersonalExpensesScreen({
  data,
  onOpenAddPersonal,
  onDeletePersonal,
}: PersonalExpensesScreenProps) {
  const [filter, setFilter] = useState<'All' | PersonalExpenseCategory>('All');

  const filteredExpenses = useMemo(
    () =>
      filter === 'All'
        ? data.expenses
        : data.expenses.filter((exp) => exp.category === filter),
    [data.expenses, filter]
  );

  const topCategory = useMemo(() => {
    let best: PersonalExpenseCategory | null = null;
    let bestAmount = 0;
    for (const cat of ALL_CATEGORIES) {
      const val = data.categoryTotals[cat] ?? 0;
      if (val > bestAmount) {
        best = cat;
        bestAmount = val;
      }
    }
    return best ? { category: best, amountPaise: bestAmount } : null;
  }, [data.categoryTotals]);

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-lg py-gutter-lg md:py-gutter-xl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 7 Columns: Personal Total Hero + Filter + Expenses List */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          <section className="animate-enter-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Personal spending
                </span>
                <div className="flex flex-wrap items-baseline gap-gutter-sm">
                  <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {formatINRFromPaise(data.totalSpendPaise)}
                  </h1>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Private · no group
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAddPersonal}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm whitespace-nowrap hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-transform duration-state-change active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Log expense</span>
              </button>
            </header>

            <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Entries logged
                </span>
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {data.expenses.length}
                </span>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Top category
                </span>
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {topCategory
                    ? `${topCategory.category} · ${formatINRFromPaise(topCategory.amountPaise)}`
                    : 'None yet'}
                </span>
              </div>
            </div>
          </section>

          <section className="animate-enter-2 flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div
                className="flex flex-wrap items-center gap-gutter-xs"
                role="tablist"
                aria-label="Filter personal expenses"
              >
                {(['All', ...ALL_CATEGORIES] as const).map((cat) => {
                  const active = filter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(cat)}
                      className={`px-gutter-md py-gutter-xs rounded font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                        active
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {filteredExpenses.length}{' '}
                {filteredExpenses.length === 1 ? 'expense' : 'expenses'}
              </span>
            </div>

            {filteredExpenses.length === 0 ? (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg flex flex-col items-start gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {filter === 'All'
                    ? 'No personal expenses yet. Track solo coffee, travel, bills, or shopping here—completely separate from your groups.'
                    : `No expenses under ${filter} yet.`}
                </p>
                {filter === 'All' && (
                  <button
                    type="button"
                    onClick={onOpenAddPersonal}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Log your first personal expense</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {filteredExpenses.map((exp) => (
                  <article
                    key={exp.id}
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-md flex items-center justify-between gap-gutter-md transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
                  >
                    <div className="flex items-start gap-gutter-md min-w-0">
                      <div className="w-9 h-9 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                        <Receipt className="w-[18px] h-[18px]" aria-hidden="true" />
                      </div>
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {exp.title}
                        </h3>
                        <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {exp.category} · {exp.dateLabel}
                          {exp.note ? ` · ${exp.note}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {formatINRFromPaise(exp.amountPaise)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeletePersonal(exp.id)}
                        aria-label={`Delete ${exp.title}`}
                        title={`Delete ${exp.title}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/60 dark:hover:bg-dark-error-container/60 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 Columns: Category Breakdown */}
        <aside className="lg:col-span-5 animate-enter-3 flex flex-col gap-gutter-lg">
          <section className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                By category
              </h2>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {formatINRFromPaise(data.totalSpendPaise)} total
              </span>
            </header>

            <div className="flex flex-col gap-gutter-md">
              {ALL_CATEGORIES.map((cat) => {
                const amount = data.categoryTotals[cat] ?? 0;
                const pct =
                  data.totalSpendPaise > 0
                    ? Math.round((amount / data.totalSpendPaise) * 100)
                    : 0;
                return (
                  <div key={cat} className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                        {cat}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatINRFromPaise(amount)} · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                      <div
                        className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
