import { AlertCircle, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface AddMemberModalProps {
  open: boolean;
  groupName: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}

export function AddMemberModal({
  open,
  groupName,
  submitting,
  onClose,
  onSubmit,
}: AddMemberModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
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
    const cleaned = name.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setError('Please enter a member name.');
      return;
    }
    setError(null);
    try {
      await onSubmit(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add member.');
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
        aria-labelledby="add-member-title"
        className="animate-modal rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface p-gutter-lg max-w-md w-full shadow-xl"
      >
        <header className="flex items-start justify-between gap-gutter-md mb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="add-member-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Add member
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              New members join <strong>{groupName}</strong> and are included in future expense splits.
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
              htmlFor="add-member-name"
              className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Member name
            </label>
            <input
              id="add-member-name"
              type="text"
              required
              autoFocus
              maxLength={28}
              placeholder="e.g., Arjun"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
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
              {submitting ? 'Adding…' : 'Add member'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
