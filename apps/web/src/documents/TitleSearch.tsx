import { Search } from 'lucide-react';
import { useEffect, useRef } from 'react';

const isTypingSomewhere = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);

/** Filters the list by title. "/" goes to it, as in many developer tools. */
export function TitleSearch({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focusOnSlash(event: KeyboardEvent) {
      const isShortcut = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (isShortcut && !isTypingSomewhere(event.target) && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', focusOnSlash);
    return () => window.removeEventListener('keydown', focusOnSlash);
  }, []);

  return (
    <label className="title-search">
      <Search size={16} aria-hidden="true" className="shrink-0 text-ink-muted" />
      <input
        ref={inputRef}
        type="search"
        aria-label="Search titles"
        placeholder="Search titles"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onChange('');
            event.currentTarget.blur();
          }
        }}
      />
      <kbd aria-hidden="true">/</kbd>
    </label>
  );
}
