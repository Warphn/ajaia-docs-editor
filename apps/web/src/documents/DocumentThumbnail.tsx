import { lazy, Suspense } from 'react';
import type { DocumentSummary } from '../api/types';
import { useDocumentPreview } from '../hooks/use-documents';
import { useIsClose } from '../hooks/use-is-close';
import { framePreview, PREVIEW_RATIO } from './preview-frame';

/** Carries the drawing engine, which the list itself does not need to appear. */
export const CanvasMiniature = lazy(() =>
  import('./CanvasMiniature').then((module) => ({ default: module.CanvasMiniature })),
);

/** A small window onto the document's canvas. Asked for only when its card gets close to the screen. */
export function DocumentThumbnail({ document }: { document: DocumentSummary }) {
  const { ref, isClose } = useIsClose();
  const { data: preview } = useDocumentPreview(document, { enabled: isClose });
  return (
    <div ref={ref} className="document-thumbnail" style={{ aspectRatio: PREVIEW_RATIO }}>
      {preview && (
        <Suspense fallback={null}>
          <CanvasMiniature
            html={preview.contentHtml}
            canvasElements={preview.canvasElements}
            frame={framePreview(preview.canvasElements)}
          />
        </Suspense>
      )}
    </div>
  );
}
