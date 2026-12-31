import { useEffect, useState, type FormEvent } from 'react';
import {
  formatINRFromPaise,
  parseRupeesToPaise,
  splitEquallyPaise,
} from '../lib/ledgerMath.ts';
import type { MemberName } from '../types/ledger.ts';

interface AddExpenseModalProps {
  open: boolean;
  groupName: string;
  members: MemberName[];
  idempotencyKey: string;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    amountPaise: number;
    paidBy: MemberName;
    idempotencyKey: string;
  }) => void;
}

export function AddExpenseModal({
  open,
  groupName,
  members,
  idempotencyKey,
  onClose,
  onSubmit,
}: AddExpenseModalProps) {
  const [title, setTitle] = useState('Coffee & snacks');
  const [amountInput, setAmountInput] = useState('300');
  const [paidBy, setPaidBy] = useState<MemberName>(members[0] || 'You');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle('Coffee & snacks');
      setAmountInput('300');
      setPaidBy(members[0] || 'You');
      setError(null);
    }
  }, [open, idempotencyKey, members]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const amountPaise = parseRupeesToPaise(amountInput);
  const equalPreview = splitEquallyPaise(amountPaise, members);
  const firstSharePaise = equalPreview[members[0] || 'You']?.paise ?? 0;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError('Please enter an expense description.');
      return;
    }
    if (amountPaise < 100) {
      setError('Enter an amount of at least ₹1.');
      return;
    }
    onSubmit({
      title: cleanedTitle,
      amountPaise,
      paidBy,
      idempotencyKey,
    });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-gutter-md bg-light-scrim/40 dark:bg-dark-scrim/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-expense-title"
        aria-describedby="add-expense-desc"
        className="animate-modal rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface p-gutter-lg max-w-lg w-full shadow-xl"
      >
        <header className="flex items-start justify-between gap-gutter-md mb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="add-expense-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Add expense
            </h2>
            <p
              id="add-expense-desc"
              className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              Splitting in <strong>{groupName}</strong> · updates instantly while saving securely.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="expense-title-input"
              className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Description
            </label>
            <input
              id="expense-title-input"
              type="text"
              required
              maxLength={60}
              placeholder="e.g., Coffee & snacks"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="expense-amount-input"
                className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Amount (₹)
              </label>
              <input
                id="expense-amount-input"
                type="number"
                min="1"
                max="1000000"
                step="0.01"
                required
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setError(null);
                }}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="expense-payer-select"
                className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Paid by
              </label>
              <select
                id="expense-payer-select"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
              >
                {members.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Split equally ({members.length} ways)
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatINRFromPaise(firstSharePaise)} each
            </span>
          </div>

          {error && (
            <div className="rounded border border-light-error/40 bg-light-error-container dark:bg-dark-error-container px-gutter-md py-gutter-sm text-light-on-error-container dark:text-dark-on-error-container font-body text-body-md flex items-center gap-gutter-xs">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                error
              </span>
              <span>{error}</span>
            </div>
          )}

          <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg whitespace-nowrap transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-[0.98]"
            >
              Save expense
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
