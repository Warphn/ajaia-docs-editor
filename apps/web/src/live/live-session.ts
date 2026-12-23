import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider';
import * as Y from 'yjs';
import { createCanvasStore } from './canvas-store';
import { convertLegacyCanvas } from './convert-legacy-canvas';
import { createIdleTimer } from './idle-timer';
import { createUndoManager } from './live-document';
import { createPageDetails } from './page-details';
import { otherPeople, type Person } from './presence';
import { keepElementsOnUndo } from './undo-safety';

/** Shorter interruptions and saves are not worth telling anyone about. */
const OFFLINE_NOTICE_DELAY_MS = 2_000;
const SAVING_NOTICE_DELAY_MS = 400;
/** Wait before trying again after the server failed to open the document. */
const RETRY_DELAY_MS = 3_000;

/** Reasons sent by the API (apps/api/src/modules/collaboration/collaboration.service.ts). */
type Refusal = 'unauthenticated' | 'not-found';

export interface LiveState {
  phase: 'opening' | 'open' | Refusal;
  canEdit: boolean;
  /** An editor became a viewer. What was not sent yet will never be: the document must be opened again. */
  hasLostEditAccess: boolean;
  isOffline: boolean;
  isSaving: boolean;
  /** Everyone else who has the document open. */
  people: readonly Person[];
}

export const OPENING_STATE: LiveState = {
  phase: 'opening',
  canEdit: false,
  hasLostEditAccess: false,
  isOffline: false,
  isSaving: false,
  people: [],
};

function collaborationUrl(): string {
  const { protocol, host } = window.location;
  return `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/api/collaboration`;
}

/** Reports a condition only once it has lasted for a while, and its end right away. */
function createDelayedFlag(delayMs: number, onChange: (isSet: boolean) => void) {
  let timer: number | undefined;
  return (isSet: boolean) => {
    if (!isSet) {
      window.clearTimeout(timer);
      timer = undefined;
      onChange(false);
    } else {
      timer ??= window.setTimeout(() => onChange(true), delayMs);
    }
  };
}

/**
 * An open document, shared live with everyone else who has it open. Changes apply here at once and are
 * sent as they happen; without a connection they stay in this tab and merge when it returns.
 */
export function createLiveSession(documentId: string, ownUserId: string) {
  const liveDocument = new Y.Doc();
  const undoManager = createUndoManager(liveDocument);
  keepElementsOnUndo(liveDocument, undoManager);
  const canvasStore = createCanvasStore(liveDocument, undoManager);
  const pageDetails = createPageDetails(liveDocument);
  const listeners = new Set<() => void>();
  let state = OPENING_STATE;
  let isClosed = false;
  /** Disconnected on purpose, because nobody is using this tab. */
  let isPaused = false;
  let retryTimer: number | undefined;

  function update(change: Partial<LiveState>) {
    const hasChanged = Object.entries(change).some(([key, value]) => state[key as keyof LiveState] !== value);
    if (hasChanged && !isClosed) {
      state = { ...state, ...change };
      listeners.forEach((notify) => notify());
    }
  }

  const reportOffline = createDelayedFlag(OFFLINE_NOTICE_DELAY_MS, (isOffline) => update({ isOffline }));
  const reportSaving = createDelayedFlag(SAVING_NOTICE_DELAY_MS, (isSaving) => update({ isSaving }));

  const connection = new HocuspocusProviderWebsocket({ url: collaborationUrl() });
  const provider = new HocuspocusProvider({
    websocketProvider: connection,
    name: documentId,
    document: liveDocument,
    onStatus: ({ status }) => reportOffline(status !== 'connected' && !isPaused),
    onAuthenticated: ({ scope }) => {
      const canEdit = scope === 'read-write';
      // After a reconnection, others ignore a presence they already saw end unless it is announced anew.
      provider.awareness?.setLocalState(provider.awareness.getLocalState());
      update({ canEdit, hasLostEditAccess: state.hasLostEditAccess || (state.canEdit && !canEdit) });
    },
    onAuthenticationFailed: ({ reason }) => handleRefusal(reason),
    onSynced: () => void open(),
    onClose: () => {
      // Access was changed by the server, which keeps the connection open: ask for the new access.
      if (connection.webSocket?.readyState === WebSocket.OPEN) {
        void provider.authenticate();
      }
    },
    onUnsyncedChanges: ({ number: unsyncedChanges }) => reportSaving(unsyncedChanges > 0),
    onAwarenessChange: ({ states }) => {
      const people = otherPeople(new Map(states.map((person) => [person.clientId, person])), ownUserId);
      if (JSON.stringify(people) !== JSON.stringify(state.people)) {
        update({ people });
      }
    },
  });

  const idleTimer = createIdleTimer({
    onIdle: () => {
      isPaused = true;
      connection.disconnect();
    },
    onActive: () => {
      isPaused = false;
      void connection.connect();
    },
  });
  liveDocument.on('update', idleTimer.touch);

  async function open() {
    if (state.phase === 'opening') {
      await convertLegacyCanvas(liveDocument);
      update({ phase: 'open' });
    }
  }

  function handleRefusal(reason: string) {
    connection.disconnect();
    if (reason === 'unauthenticated' || reason === 'not-found') {
      idleTimer.stop();
      update({ phase: reason });
    } else {
      retryTimer = window.setTimeout(() => void connection.connect(), RETRY_DELAY_MS);
    }
  }

  const hasUnsentChanges = () => state.phase === 'open' && state.canEdit && provider.hasUnsyncedChanges;
  const warnAboutUnsentChanges = (event: BeforeUnloadEvent) => {
    if (hasUnsentChanges()) {
      event.preventDefault();
    }
  };
  window.addEventListener('beforeunload', warnAboutUnsentChanges);

  function destroy() {
    window.removeEventListener('beforeunload', warnAboutUnsentChanges);
    window.clearTimeout(retryTimer);
    provider.destroy();
    connection.destroy();
    undoManager.destroy();
    liveDocument.destroy();
  }

  // Shows this person to the others; the server fills in who it is.
  provider.setAwarenessField('user', { id: ownUserId });
  provider.attach();

  return {
    documentId,
    liveDocument,
    provider,
    undoManager,
    canvasStore,
    pageDetails,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Leaves the document. Changes still waiting for a connection are sent first, in the background. */
    close() {
      const mustWait = hasUnsentChanges();
      isClosed = true;
      idleTimer.stop();
      if (!mustWait) {
        destroy();
        return;
      }
      provider.awareness?.setLocalState(null);
      void connection.connect();
      const finish = ({ number: unsyncedChanges }: { number: number }) => {
        if (unsyncedChanges === 0) {
          provider.off('unsyncedChanges', finish);
          // Not while the provider is still handling the message that confirmed them.
          window.setTimeout(destroy);
        }
      };
      provider.on('unsyncedChanges', finish);
    },
  };
}

export type LiveSession = ReturnType<typeof createLiveSession>;
