import * as Y from 'yjs';
import { PAGE_ORIGIN } from '../canvas/page-geometry';
import type { Point } from '../drawing/model/types';
import { livePartsOf } from './live-document';

/** Title and page position: shared values where the last change wins. */
export function createPageDetails(liveDocument: Y.Doc) {
  const { details } = livePartsOf(liveDocument);
  return {
    getTitle: () => (details.get('title') as string | undefined) ?? '',
    setTitle: (title: string) => void details.set('title', title),
    getPagePosition: () => (details.get('pagePosition') as Point | undefined) ?? PAGE_ORIGIN,
    setPagePosition: (position: Point) => void details.set('pagePosition', position),
    subscribe(listener: () => void) {
      details.observe(listener);
      return () => details.unobserve(listener);
    },
  };
}

export type PageDetails = ReturnType<typeof createPageDetails>;
