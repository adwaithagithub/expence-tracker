import type { CacheMeta, ScreenId } from '../types/ledger.ts';

interface TopBarProps {
  activeScreen: ScreenId;
  groupName: string;
  memberCount: number;
  cacheMeta: CacheMeta | null;
  cacheRefreshing: boolean;
  isDark: boolean;
  onNavigate: (screen: ScreenId) => void;
  onToggleTheme: () => void;
  onOpenAddExpense: () => void;
  onRefreshCache: () => void;
  onSignOut: () => void;
}

export function TopBar({
  activeScreen,
  groupName,
  memberCount,
  cacheMeta,
  cacheRefreshing,
  isDark,
  onNavigate,
  onToggleTheme,
  onOpenAddExpense,
  onRefreshCache,
  onSignOut,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest">
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('balances')}
            className="flex items-center gap-gutter-sm shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary rounded"
          >
            <div className="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                account_balance_wallet
              </span>
            </div>
            <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
              SettleFlow
            </span>
          </button>

          <span
            className="hidden sm:inline-block h-5 w-px bg-light-outline-variant dark:bg-dark-outline-variant shrink-0"
            aria-hidden="true"
          />

          <nav className="flex items-center gap-gutter-sm shrink-0" aria-label="Primary navigation">
            <button
              type="button"
              onClick={() => onNavigate('balances')}
              className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeScreen === 'balances' || activeScreen === 'detail'
                  ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
              }`}
            >
              Balances
            </button>
            <button
              type="button"
              onClick={() => onNavigate('personal')}
              className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeScreen === 'personal'
                  ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
              }`}
            >
              Personal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                activeScreen === 'activity'
                  ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
              }`}
            >
              Activity
            </button>
          </nav>

          {activeScreen !== 'personal' && (
            <span className="hidden lg:inline-flex items-center gap-gutter-xs text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0">
              <span aria-hidden="true">·</span>
              <span>
                {groupName} · {memberCount} members
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-gutter-sm shrink-0">
          {activeScreen !== 'personal' && (
            <button
              type="button"
              onClick={onRefreshCache}
              title="Refresh group balances from cache"
              className={`hidden xl:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                cacheRefreshing
                  ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              <span
                className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                bolt
              </span>
              <span className="tabular-nums">
                {cacheRefreshing
                  ? 'Refreshing cache…'
                  : cacheMeta
                  ? `${cacheMeta.key} · ${cacheMeta.latencyMs}ms · ${cacheMeta.status}`
                  : 'group:101:balances'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAddExpense}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap shrink-0 transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Add expense</span>
          </button>
        </div>
      </div>
    </header>
  );
}
