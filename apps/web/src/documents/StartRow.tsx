import { Plus, Upload } from 'lucide-react';
import { Suspense, type ReactNode } from 'react';
import type { DocumentTemplate } from '../api/types';
import { ImportFileButton } from '../components/ImportFileButton';
import { PAGE_FORMAT_MM, PAGE_WIDTH_PX } from '../editor/page-format';
import { useTemplates } from '../hooks/use-documents';
import { CanvasMiniature } from './DocumentThumbnail';

/** Sheets shorter than A4: only the start of a template can be recognized at this size. */
const SHEET_RATIO = 4 / 5;
const TEMPLATE_FRAME = { x: 0, y: 0, width: PAGE_WIDTH_PX, height: PAGE_WIDTH_PX / SHEET_RATIO };
/** Most of the margin is cut, so the text can be larger. */
const CUT_MARGIN = (PAGE_WIDTH_PX * PAGE_FORMAT_MM.margin * 0.6) / PAGE_FORMAT_MM.width;
const CLOSER_FRAME = {
  ...TEMPLATE_FRAME,
  x: CUT_MARGIN,
  y: CUT_MARGIN,
  width: TEMPLATE_FRAME.width - 2 * CUT_MARGIN,
  height: (TEMPLATE_FRAME.width - 2 * CUT_MARGIN) / SHEET_RATIO,
};

interface StartRowProps {
  isBusy: boolean;
  onStart: (templateId?: string) => void;
  onImport: (file: File) => void;
}

/** Ways to begin a document, each one shown as the sheet it gives. */
export function StartRow({ isBusy, onStart, onImport }: StartRowProps) {
  const templates = useTemplates();
  return (
    <section aria-label="New document">
      <ul className="start-row">
        <li>
          <button type="button" disabled={isBusy} onClick={() => onStart()} className="start-option">
            <StartSheet className="blueprint start-sheet-blank">
              <Plus size={32} strokeWidth={1.5} aria-hidden="true" />
            </StartSheet>
            New document
          </button>
        </li>
        <li>
          <ImportFileButton disabled={isBusy} onFileSelected={onImport} className="start-option">
            <StartSheet className="start-sheet-import">
              <Upload size={22} strokeWidth={1.5} aria-hidden="true" />
            </StartSheet>
            Import file
          </ImportFileButton>
        </li>
        {templates.data?.templates.map((template) => (
          <li key={template.id}>
            <TemplateOption template={template} isBusy={isBusy} onStart={onStart} />
          </li>
        ))}
      </ul>
      {templates.isError && <p className="mt-2 text-sm text-danger">Templates: {templates.error.message}</p>}
    </section>
  );
}

function TemplateOption({ template, isBusy, onStart }: { template: DocumentTemplate } & Pick<StartRowProps, 'isBusy' | 'onStart'>) {
  return (
    <button type="button" disabled={isBusy} onClick={() => onStart(template.id)} title={template.description} className="start-option">
      <StartSheet>
        <Suspense fallback={null}>
          <CanvasMiniature html={template.contentHtml} frame={CLOSER_FRAME} />
        </Suspense>
      </StartSheet>
      {template.name}
    </button>
  );
}

function StartSheet({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <span className={`start-sheet ${className}`} style={{ aspectRatio: SHEET_RATIO }}>
      {children}
    </span>
  );
}
