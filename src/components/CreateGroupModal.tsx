import { AlertCircle, Plus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface CreateGroupModalProps {
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: { name: string; members: string[] }) => Promise<void>;
}

export function CreateGroupModal({
  open,
  submitting,
  onClose,
  onSubmit,
}: CreateGroupModalProps) {
  const [name, setName] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setMemberInput('');
      setMembers([]);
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

  function addMemberFromInput() {
    const pieces = memberInput
      .split(',')
      .map((s) => s.trim().replace(/\s+/g, ' ').slice(0, 28))
      .filter(Boolean);
    if (pieces.length === 0) return;

    const existing = new Set(['you', ...members.map((m) => m.toLowerCase())]);
    const next = [...members];
    for (const p of pieces) {
      if (existing.has(p.toLowerCase())) continue;
      if (next.length >= 11) break;
      existing.add(p.toLowerCase());
      next.push(p);
    }
    setMembers(next);
    setMemberInput('');
    setError(null);
  }

  function removeMember(target: string) {
    setMembers((prev) => prev.filter((m) => m !== target));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedName = name.trim();
    if (!cleanedName) {
      setError('Please enter a group name.');
      return;
    }

    // Include anything still typed in the member input box
    const finalMembers = [...members];
    const existing = new Set(['you', ...finalMembers.map((m) => m.toLowerCase())]);
    if (memberInput.trim()) {
      for (const piece of memberInput.split(',')) {
        const cleaned = piece.trim().replace(/\s+/g, ' ').slice(0, 28);
        if (cleaned && !existing.has(cleaned.toLowerCase()) && finalMembers.length < 11) {
          existing.add(cleaned.toLowerCase());
          finalMembers.push(cleaned);
        }
      }
    }

    if (finalMembers.length === 0) {
      setError('Add at least one other member to create a group.');
      return;
    }

    setError(null);
    try {
      await onSubmit({ name: cleanedName, members: ['You', ...finalMembers] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group.');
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
        aria-labelledby="create-group-title"
        className="animate-modal rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface p-gutter-lg max-w-lg w-full shadow-xl"
      >
        <header className="flex items-start justify-between gap-gutter-md mb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="create-group-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Create group
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Start a separate shared ledger with its own members and balances.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low shrink-0 disabled:opacity-50"
          >
            <X className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="new-group-name"
              className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Group name
            </label>
            <input
              id="new-group-name"
              type="text"
              required
              maxLength={40}
              placeholder="e.g., Goa Trip, Office Lunch"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="new-group-member"
              className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
            >
              Add members
            </label>
            <div className="flex items-center gap-gutter-sm">
              <input
                id="new-group-member"
                type="text"
                maxLength={80}
                placeholder="Type a name (or comma-separated)"
                value={memberInput}
                onChange={(e) => {
                  setMemberInput(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addMemberFromInput();
                  }
                }}
                className="flex-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
              <button
                type="button"
                onClick={addMemberFromInput}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
            <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              You are automatically included in every group.
            </span>

            <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
              <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                You
              </span>
              {members.map((member) => (
                <button
                  key={member}
                  type="button"
                  onClick={() => removeMember(member)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-error-container dark:hover:bg-dark-error-container hover:text-light-on-error-container dark:hover:text-dark-on-error-container transition-colors"
                  title={`Remove ${member}`}
                >
                  <span>{member}</span>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ))}
            </div>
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
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg whitespace-nowrap hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-transform duration-state-change active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? 'Creating…' : 'Create group'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
