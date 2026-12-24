import type { LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useDismiss } from '../hooks/use-dismiss';

interface MenuProps {
  /** Name of the button for screen readers, and its tooltip. */
  label: string;
  /** What the button shows. */
  trigger: ReactNode;
  triggerClassName: string;
  /** Receives a function that closes the menu. */
  children: (close: () => void) => ReactNode;
}

/** A button that opens a short list of actions. */
export function Menu({ label, trigger, triggerClassName, children }: MenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  const menuRef = useDismiss<HTMLDivElement>(isOpen, close);
  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title={label}
        onClick={() => setIsOpen((wasOpen) => !wasOpen)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {isOpen && (
        <div role="menu" className="floating-panel print-hidden absolute right-0 top-full z-20 mt-2 w-60 p-1">
          {children(close)}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon: Icon, onSelect, children }: { icon: LucideIcon; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-canvas focus:bg-canvas"
    >
      <Icon size={16} aria-hidden="true" className="text-ink-muted" />
      {children}
    </button>
  );
}
