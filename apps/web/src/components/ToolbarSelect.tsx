import { ChevronDown } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

interface ToolbarSelectProps {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  className?: string;
  style?: CSSProperties;
  /** The options. */
  children: ReactNode;
}

/** The browser's own list, with the look of the other toolbar buttons. */
export function ToolbarSelect({ label, value, onChange, className = '', style, children }: ToolbarSelectProps) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <select
        aria-label={label}
        title={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-full appearance-none truncate rounded-md bg-transparent pl-2 pr-6 text-sm transition-colors hover:bg-canvas"
        style={style}
      >
        {children}
      </select>
      <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-muted" />
    </span>
  );
}
