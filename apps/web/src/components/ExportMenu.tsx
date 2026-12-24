import { Download, FileCode, FileDown } from 'lucide-react';
import { Menu, MenuItem } from './Menu';

interface ExportMenuProps {
  onExportPdf: () => void;
  onExportMarkdown: () => void;
}

/** One header button for every export format, so the header keeps room for the title. */
export function ExportMenu({ onExportPdf, onExportMarkdown }: ExportMenuProps) {
  return (
    <Menu
      label="Export"
      trigger={<Download size={17} aria-hidden="true" />}
      triggerClassName="inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-canvas hover:text-ink"
    >
      {(close) => {
        const runAndClose = (exportAction: () => void) => () => {
          close();
          exportAction();
        };
        return (
          <>
            <MenuItem icon={FileDown} onSelect={runAndClose(onExportPdf)}>
              PDF (print)
            </MenuItem>
            <MenuItem icon={FileCode} onSelect={runAndClose(onExportMarkdown)}>
              Markdown (.md)
            </MenuItem>
          </>
        );
      }}
    </Menu>
  );
}
