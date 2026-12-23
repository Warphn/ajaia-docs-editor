import { useRef, useSyncExternalStore } from 'react';
import type { PageDetails } from '../live/page-details';

/** Editable title in the header, shared live like the rest of the document. */
export function DocumentTitle({ pageDetails, canEdit }: { pageDetails: PageDetails; canEdit: boolean }) {
  const title = useSyncExternalStore(pageDetails.subscribe, pageDetails.getTitle);
  const lastTitleRef = useRef(title);
  if (title.trim()) {
    lastTitleRef.current = title;
  }

  return (
    <>
      <label className="sr-only" htmlFor="document-title">
        Document title
      </label>
      <input
        id="document-title"
        value={title}
        readOnly={!canEdit}
        maxLength={200}
        onChange={(event) => pageDetails.setTitle(event.target.value)}
        // A document always has a title: leaving it empty brings the last one back.
        onBlur={() => canEdit && !title.trim() && pageDetails.setTitle(lastTitleRef.current)}
        className="h-9 min-w-0 flex-1 truncate rounded-md border border-transparent px-2 text-base font-medium hover:border-line focus:border-primary read-only:hover:border-transparent"
      />
    </>
  );
}
