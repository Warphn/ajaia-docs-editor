import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Point } from '../drawing/model/types';
import type { PageDetails } from '../live/page-details';

/**
 * Position of the page on the canvas, shared by everyone. While this person drags the page, others see it
 * move only at the end. When someone else moves it, `onMovedByOthers` can keep it still on this screen.
 */
export function usePagePosition(pageDetails: PageDetails, onMovedByOthers: (movedBy: Point) => void) {
  const sharedPosition = useSyncExternalStore(pageDetails.subscribe, pageDetails.getPagePosition);
  const [preview, setPreview] = useState<Point | null>(null);
  const knownPositionRef = useRef(sharedPosition);

  useLayoutEffect(() => {
    const knownPosition = knownPositionRef.current;
    knownPositionRef.current = sharedPosition;
    const movedBy = { x: sharedPosition.x - knownPosition.x, y: sharedPosition.y - knownPosition.y };
    if (movedBy.x !== 0 || movedBy.y !== 0) {
      onMovedByOthers(movedBy);
    }
  }, [sharedPosition, onMovedByOthers]);

  const savePagePosition = useCallback(
    (position: Point) => {
      knownPositionRef.current = position;
      pageDetails.setPagePosition(position);
      setPreview(null);
    },
    [pageDetails],
  );

  return { pagePosition: preview ?? sharedPosition, previewPagePosition: setPreview, savePagePosition };
}
