import { useEffect } from 'react';
import { formatINRFromPaise } from '../lib/ledgerMath.ts';
import type { SimplifiedTransfer } from '../types/ledger.ts';

interface SettleDrawerProps {
  settlement: SimplifiedTransfer | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (settlement: SimplifiedTransfer) => void;
}

export function SettleDrawer({
  settlement,
  submitting,
  onClose,
  onConfirm,
}: SettleDrawerProps) {
  useEffect(() => {
    if (!settlement) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settlement, submitting, onClose]);

  if (!settlement) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end p-gutter-md bg-light-scrim/40 dark:bg-dark-scrim/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settle-drawer-title"
        className="animate-drawer rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface p-gutter-lg max-w-md w-full shadow-xl"
      >
        <header className="flex items-center justify-between gap-gutter-md mb-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="settle-drawer-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Confirm settlement
            </h2>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Atomic ledger transfer &amp; cache refresh
            </span>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex flex-col gap-gutter-md mb-gutter-lg">
          <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {settlement.from}
              </span>
              <span
                className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                arrow_forward
              </span>
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {settlement.to}
              </span>
            </div>
            <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
              {formatINRFromPaise(settlement.amountPaise)}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Amount
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {formatINRFromPaise(settlement.amountPaise)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Cache invalidation
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                DEL group:101:balances
              </span>
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-label text-label-lg whitespace-nowrap hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onConfirm(settlement)}
            className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-transform duration-state-change active:scale-[0.98] disabled:opacity-60"
          >
            {submitting
              ? 'Recording…'
              : `Record ${formatINRFromPaise(settlement.amountPaise)} payment`}
          </button>
        </footer>
      </div>
    </div>
  );
}
