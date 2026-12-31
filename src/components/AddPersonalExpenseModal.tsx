import { AlertCircle, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { parseRupeesToPaise } from '../lib/ledgerMath.ts';
import type { PersonalExpenseCategory } from '../types/ledger.ts';

const CATEGORIES: PersonalExpenseCategory[] = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Other',
];

interface AddPersonalExpenseModalProps {
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    category: PersonalExpenseCategory;
    amountPaise: number;
    note?: string;
  }) => Promise<void>;
}

export function AddPersonalExpenseModal({
  open,
  submitting,
  onClose,
  onSubmit,
}: AddPersonalExpenseModalProps) {
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<PersonalExpenseCategory>('Food');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setAmountInput('');
      setCategory('Food');
      setNote('');
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedTitle = title.trim();
    const amountPaise = parseRupeesToPaise(amountInput);
    if (!cleanedTitle) {
      setError('Please enter a description.');
      return;
    }
    if (amountPaise < 100) {
      setError('Enter an amount of at least ₹1.');
      return;
    }
    setError(null);
    try {
      await onSubmit({
        title: cleanedTitle,
        category,
        amountPaise,
        note: note.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save expense.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-gutter-md bg-light-scrim/40 dark:bg-dark-scrim/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-personal-title"
        className="animate-modal rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface p-gutter-lg max-w-lg w-full shadow-xl"
      >
        <header className="flex items-start justify-between gap-gutter-md mb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="add-personal-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Add personal expense
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tracked privately for you—not shared with any group.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low shrink-0 disabled:opacity-50"
          >
            <X className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="personal-title-input"
              className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Description
            </label>
            <input
              id="personal-title-input"
              type="text"
              required
              autoFocus
              maxLength={60}
              placeholder="e.g., Morning coffee, Auto ride"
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
                htmlFor="personal-amount-input"
                className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Amount (₹)
              </label>
              <input
                id="personal-amount-input"
                type="number"
                min="1"
                max="1000000"
                step="0.01"
                required
                placeholder="0"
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
                htmlFor="personal-category-select"
                className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Category
              </label>
              <select
                id="personal-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as PersonalExpenseCategory)}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="personal-note-input"
              className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Note <span className="font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">(optional)</span>
            </label>
            <input
              id="personal-note-input"
              type="text"
              maxLength={120}
              placeholder="Any short detail for yourself"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          {error && (
            <div className="rounded border border-light-error/40 bg-light-error-container dark:bg-dark-error-container px-gutter-md py-gutter-sm text-light-on-error-container dark:text-dark-on-error-container font-body text-body-md flex items-center gap-gutter-xs">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-label text-label-lg whitespace-nowrap hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-transform duration-state-change active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? 'Saving…' : 'Save expense'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
