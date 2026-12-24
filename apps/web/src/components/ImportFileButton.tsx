import { useRef, type ReactNode } from 'react';

const SUPPORTED_IMPORT_EXTENSIONS = ['.txt', '.md', '.docx'];
const MAX_IMPORT_FILE_MEGABYTES = 5;

interface ImportFileButtonProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

/** Opens the file picker restricted to the formats the API can convert. */
export function ImportFileButton({ onFileSelected, disabled, className, children }: ImportFileButtonProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => fileInputRef.current?.click()}
        title={`${SUPPORTED_IMPORT_EXTENSIONS.join(', ')} up to ${MAX_IMPORT_FILE_MEGABYTES} MB`}
        className={className}
      >
        {children}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_IMPORT_EXTENSIONS.join(',')}
        className="hidden"
        aria-label="Choose a .txt, .md or .docx file to import"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Reset so picking the same file again still triggers a change.
          event.target.value = '';
          if (file) {
            onFileSelected(file);
          }
        }}
      />
    </>
  );
}
