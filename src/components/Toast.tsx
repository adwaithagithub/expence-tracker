interface ToastProps {
  message: string | null;
  variant?: 'success' | 'error';
  onDismiss: () => void;
}

export function Toast({ message, variant = 'success', onDismiss }: ToastProps) {
  if (!message) return null;

  const isError = variant === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-gutter-lg right-gutter-lg z-50 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface px-gutter-md py-gutter-sm shadow-lg flex items-center gap-gutter-sm animate-toast max-w-[calc(100vw-2rem)]"
    >
      <span
        className={`material-symbols-outlined text-[18px] shrink-0 ${
          isError
            ? 'text-dark-error dark:text-light-error'
            : 'text-light-inverse-primary dark:text-dark-inverse-primary'
        }`}
        aria-hidden="true"
      >
        {isError ? 'error' : 'check_circle'}
      </span>
      <span className="font-body text-body-md">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-gutter-xs inline-flex items-center justify-center opacity-70 hover:opacity-100 transition-opacity"
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          close
        </span>
      </button>
    </div>
  );
}
