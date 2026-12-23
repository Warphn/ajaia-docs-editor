import { Check, CloudOff, Loader2 } from 'lucide-react';

export function SaveStatusIndicator({ isOffline, isSaving }: { isOffline: boolean; isSaving: boolean }) {
  return (
    <span role="status" aria-live="polite" className="flex shrink-0 items-center gap-1.5 text-xs text-ink-muted">
      {isOffline ? (
        <>
          <CloudOff size={14} className="text-warning" aria-hidden="true" />
          <span className="text-warning">Offline</span>
        </>
      ) : isSaving ? (
        <>
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          Saving…
        </>
      ) : (
        <>
          <Check size={14} className="text-success" aria-hidden="true" />
          Saved
        </>
      )}
    </span>
  );
}
