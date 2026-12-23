import { useEffect, useState, useSyncExternalStore } from 'react';
import { createLiveSession, OPENING_STATE, type LiveSession } from './live-session';

const subscribeToNothing = () => () => undefined;

/** Keeps a document open while the component is on screen. */
export function useLiveSession(documentId: string, ownUserId: string) {
  const [session, setSession] = useState<LiveSession | null>(null);
  // Bumped to open the document again from scratch when edit access is lost: changes the server refused
  // would otherwise stay on this screen only.
  const [openCount, setOpenCount] = useState(0);

  useEffect(() => {
    const openedSession = createLiveSession(documentId, ownUserId);
    setSession(openedSession);
    return () => openedSession.close();
  }, [documentId, ownUserId, openCount]);

  const state = useSyncExternalStore(
    session?.subscribe ?? subscribeToNothing,
    session?.getState ?? (() => OPENING_STATE),
  );

  useEffect(() => {
    if (state.hasLostEditAccess) {
      setOpenCount((count) => count + 1);
    }
  }, [state.hasLostEditAccess]);

  return { session, state };
}
