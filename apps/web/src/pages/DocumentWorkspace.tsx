import { useQueryClient } from '@tanstack/react-query';
import { EditorContent, useEditor } from '@tiptap/react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { DocumentDetail } from '../api/types';
import { AccessBadge } from '../components/AccessBadge';
import { AppHeader } from '../components/AppHeader';
import { Button } from '../components/Button';
import { DocumentTitle } from '../components/DocumentTitle';
import { ExportMenu } from '../components/ExportMenu';
import { PeopleHere } from '../components/PeopleHere';
import { SaveStatusIndicator } from '../components/SaveStatusIndicator';
import { ShareDialog } from '../components/ShareDialog';
import { createDrawingTools } from '../drawing/drawing-tools';
import { createEditorExtensions } from '../editor/editor-extensions';
import { EditorToolbar } from '../editor/EditorToolbar';
import { downloadMarkdown } from '../editor/export-markdown';
import { PAGE_CONTENT_HEIGHT_MM, PAGE_FORMAT_MM } from '../editor/page-format';
import { PageBreakGuides, usePageCount } from '../editor/PageBreakGuides';
import { documentKeys } from '../hooks/use-documents';
import { useMediaQuery } from '../hooks/use-media-query';
import { livePartsOf } from '../live/live-document';
import { createPresenceExtension, createSharedContentExtension } from '../live/live-extensions';
import type { LiveSession, LiveState } from '../live/live-session';
import { useUndoHistory } from '../live/use-undo-history';

// The canvas loads only when a document opens on a screen wide enough for it.
const CanvasWorkspace = lazy(() =>
  import('../canvas/CanvasWorkspace').then((module) => ({ default: module.CanvasWorkspace })),
);

const FALLBACK_TITLE = 'Untitled document';

interface DocumentWorkspaceProps {
  /** Owner and access. Title and content come from the live session. */
  document: DocumentDetail;
  session: LiveSession;
  state: LiveState;
  ownUserId: string;
}

/** The canvas needs room for drawings around the page; small screens keep the classic layout. */
const CANVAS_MEDIA_QUERY = '(min-width: 768px)';

/** An open document: header, toolbar, and the page on its canvas. */
export function DocumentWorkspace({ document, session, state, ownUserId }: DocumentWorkspaceProps) {
  const queryClient = useQueryClient();
  const { canEdit } = state;
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const isCanvasLayout = useMediaQuery(CANVAS_MEDIA_QUERY);
  const [drawingTools] = useState(createDrawingTools);
  const revealScreenRectRef = useRef<((rect: { top: number; bottom: number }) => void) | null>(null);
  const history = useUndoHistory(session.undoManager);

  const editor = useEditor({
    extensions: [
      ...createEditorExtensions(),
      createSharedContentExtension(livePartsOf(session.liveDocument).content, session.undoManager),
      createPresenceExtension(session.provider, ownUserId),
    ],
    editable: canEdit,
    editorProps: {
      attributes: {
        class: 'document-content min-h-[60vh]',
        'aria-label': 'Document content',
      },
      // On the canvas, keep the cursor visible by panning the canvas instead of scrolling elements.
      handleScrollToSelection: (view) => {
        if (!revealScreenRectRef.current) {
          return false;
        }
        revealScreenRectRef.current(view.coordsAtPos(view.state.selection.head));
        return true;
      },
    },
  });

  // Access can change while the document is open.
  useEffect(() => editor?.setEditable(canEdit, false), [editor, canEdit]);

  // The list shows titles and "edited" times, so refresh it after leaving the editor.
  useEffect(() => () => void queryClient.invalidateQueries({ queryKey: documentKeys.list }), [queryClient]);

  // Everything is saved as it happens; this only stops the browser's "save page" dialog.
  useEffect(() => {
    function ignoreSaveShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
      }
    }
    window.addEventListener('keydown', ignoreSaveShortcut);
    return () => window.removeEventListener('keydown', ignoreSaveShortcut);
  }, []);

  const pageCount = usePageCount(isCanvasLayout ? editor : null);

  function printPage() {
    printDocument(session.pageDetails.getTitle().trim() || FALLBACK_TITLE);
  }

  function exportMarkdown() {
    if (editor) {
      void downloadMarkdown(session.pageDetails.getTitle().trim() || FALLBACK_TITLE, editor.getHTML());
    }
  }

  const viewOnlyNotice = !canEdit && (
    <p className="print-hidden mb-3 rounded-md bg-sheet px-3 py-2 text-sm text-ink-muted shadow-sm">
      You have view-only access. Ask {document.owner.name} for edit access.
    </p>
  );

  // Canvas layout: an exact A4 sheet with page-break guides. Small screens: a fluid sheet.
  const pageSheet = isCanvasLayout ? (
    <>
      {viewOnlyNotice}
      <article
        className="print-page document-sheet rounded-sm border border-line bg-sheet shadow-[0_1px_3px_rgba(27,34,48,0.08)]"
        style={{ minHeight: `${2 * PAGE_FORMAT_MM.margin + pageCount * PAGE_CONTENT_HEIGHT_MM}mm` }}
      >
        <EditorContent editor={editor} />
        <PageBreakGuides pageCount={pageCount} />
      </article>
    </>
  ) : (
    <div className="mx-auto max-w-204">
      {viewOnlyNotice}
      <article className="print-page rounded-sm border border-line bg-sheet px-6 py-10 shadow-[0_1px_3px_rgba(27,34,48,0.08)] sm:px-16 sm:py-14">
        <EditorContent editor={editor} />
      </article>
    </div>
  );

  return (
    <div className={'print-root canvas-grid flex flex-col ' + (isCanvasLayout ? 'h-screen overflow-clip' : 'min-h-screen')}>
      <AppHeader>
        <Link
          to="/documents"
          aria-label="Back to documents"
          className="hidden rounded-md p-1.5 text-ink-muted hover:bg-canvas hover:text-ink sm:inline-flex"
        >
          <ArrowLeft size={18} />
        </Link>
        <DocumentTitle pageDetails={session.pageDetails} canEdit={canEdit} />
        {canEdit && <SaveStatusIndicator isOffline={state.isOffline} isSaving={state.isSaving} />}
        <PeopleHere people={state.people} maxShown={isCanvasLayout ? 3 : 1} />
        {/* Small screens keep the room for the title; viewers also get a notice above the page. */}
        {document.access !== 'owner' && isCanvasLayout && <AccessBadge access={document.access} />}
        {/* The canvas layout has its own export buttons in the page controls. */}
        {!isCanvasLayout && <ExportMenu onExportPdf={printPage} onExportMarkdown={exportMarkdown} />}
        <Button variant={document.access === 'owner' ? 'primary' : 'secondary'} onClick={() => setIsShareDialogOpen(true)} aria-label="Share" className="shrink-0">
          <Share2 size={16} aria-hidden="true" />
          <span className="hidden sm:inline">Share</span>
        </Button>
      </AppHeader>

      {canEdit && editor && (
        <EditorToolbar editor={editor} history={history} drawingTools={isCanvasLayout ? drawingTools : null} />
      )}

      {state.isOffline && (
        <div role="status" className="print-hidden border-b border-line bg-warning-soft px-4 py-2.5 text-sm text-warning sm:px-6">
          {canEdit
            ? 'You are offline. Keep writing: your changes stay in this tab and are added when the connection returns.'
            : 'You are offline. New changes will appear when the connection returns.'}
        </div>
      )}

      {isCanvasLayout ? (
        <Suspense fallback={<CanvasLoadingMessage />}>
          {editor && (
            <CanvasWorkspace
              session={session}
              canEdit={canEdit}
              editor={editor}
              tools={drawingTools}
              page={pageSheet}
              revealScreenRectRef={revealScreenRectRef}
              onPrint={printPage}
              onExportMarkdown={exportMarkdown}
            />
          )}
        </Suspense>
      ) : (
        <main className="flex-1 px-3 py-6 sm:px-6 sm:py-10">{pageSheet}</main>
      )}

      <ShareDialog document={document} isOpen={isShareDialogOpen} onClose={() => setIsShareDialogOpen(false)} />
    </div>
  );
}

function CanvasLoadingMessage() {
  return (
    <div role="status" className="flex flex-1 items-center justify-center text-sm text-ink-muted">
      Loading canvas…
    </div>
  );
}

/** Uses the document title as the PDF file name, then restores the tab title. */
function printDocument(documentTitle: string) {
  const previousTitle = window.document.title;
  window.document.title = documentTitle;
  window.addEventListener('afterprint', () => (window.document.title = previousTitle), { once: true });
  window.print();
}
