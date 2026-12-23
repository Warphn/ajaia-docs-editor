import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useParams } from 'react-router';
import { ApiError } from '../api/client';
import type { DocumentDetail, User } from '../api/types';
import { CURRENT_USER_QUERY_KEY, useCurrentUser } from '../auth/use-current-user';
import { FullPageMessage } from '../components/FullPageMessage';
import { documentKeys, useDocument } from '../hooks/use-documents';
import { useLiveSession } from '../live/use-live-session';
import { DocumentWorkspace } from './DocumentWorkspace';

const BACK_TO_DOCUMENTS = { label: 'Back to documents', onClick: () => window.location.assign('/documents') };

function UnavailableDocument() {
  return (
    <FullPageMessage
      title="Document not available"
      description="It may have been deleted, or the owner has not shared it with you."
      action={BACK_TO_DOCUMENTS}
    />
  );
}

export function EditorPage() {
  const { documentId = '' } = useParams();
  const { data: currentUser } = useCurrentUser();
  const documentQuery = useDocument(documentId);

  if (documentQuery.isPending || !currentUser) {
    return <FullPageMessage title="Opening document…" />;
  }
  if (documentQuery.isError) {
    const isNotFound = documentQuery.error instanceof ApiError && documentQuery.error.status === 404;
    return isNotFound ? (
      <UnavailableDocument />
    ) : (
      <FullPageMessage
        title="Could not open this document"
        description={documentQuery.error.message}
        action={BACK_TO_DOCUMENTS}
      />
    );
  }
  return <LiveDocument key={documentId} document={documentQuery.data} currentUser={currentUser} />;
}

/** Connects to the live document and shows it once its content has arrived. */
function LiveDocument({ document, currentUser }: { document: DocumentDetail; currentUser: User }) {
  const queryClient = useQueryClient();
  const { session, state } = useLiveSession(document.id, currentUser.id);
  const { phase, canEdit } = state;

  // The session ended: without a current user, the app goes to the sign-in page.
  useEffect(() => {
    if (phase === 'unauthenticated') {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null);
    }
  }, [phase, queryClient]);

  // The owner changed what this person can do: refresh the access shown in the header.
  const isAccessOutdated = phase === 'open' && canEdit !== (document.access !== 'viewer');
  useEffect(() => {
    if (isAccessOutdated) {
      void queryClient.invalidateQueries({ queryKey: documentKeys.detail(document.id), exact: true });
    }
  }, [isAccessOutdated, queryClient, document.id]);

  if (phase === 'not-found') {
    return <UnavailableDocument />;
  }
  if (!session || phase !== 'open') {
    return (
      <FullPageMessage
        title="Opening document…"
        description={state.isOffline ? 'Could not reach the server. Trying again…' : undefined}
      />
    );
  }
  return <DocumentWorkspace document={document} session={session} state={state} ownUserId={currentUser.id} />;
}
