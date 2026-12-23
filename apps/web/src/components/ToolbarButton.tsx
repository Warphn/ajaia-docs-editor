import type { LucideIcon } from 'lucide-react';

interface ToolbarButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
}

export function ToolbarButton({ icon: Icon, label, onClick, isActive = false, disabled = false }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={isActive}
      disabled={disabled}
      // Keep the text selection when clicking a toolbar button.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={
        'inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors disabled:opacity-35 ' +
        (isActive ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:bg-canvas hover:text-ink')
      }
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}

export function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />;
}
