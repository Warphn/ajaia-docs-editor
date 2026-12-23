import { Check, CloudOff, Loader2 } from 'lucide-react';

/** On small screens only the icon shows, to leave room for the title. */
export function SaveStatusIndicator({ isOffline, isSaving }: { isOffline: boolean; isSaving: boolean }) {
  return (
    <span role="status" aria-live="polite" className="flex shrink-0 items-center gap-1.5 text-xs text-ink-muted">
      {isOffline ? (
        <>
          <CloudOff size={14} className="text-warning" aria-hidden="true" />
          <span className="sr-only text-warning sm:not-sr-only">Offline</span>
        </>
      ) : isSaving ? (
        <>
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Saving…</span>
        </>
      ) : (
        <>
          <Check size={14} className="text-success" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Saved</span>
        </>
      )}
    </span>
  );
}
