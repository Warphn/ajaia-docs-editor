import type { Editor } from '@tiptap/react';
import { api } from '../api/client';
import type { CanvasSnapshot, StoredCanvasScene } from '../api/types';
import { convertLegacyScene } from '../drawing/legacy/convert-legacy-scene';
import { elementsToSaveOnCanvas, mustDocumentWaitForCanvas } from '../drawing/model/save-safety';
import { SCENE_VERSION, type DrawingScene, type Point } from '../drawing/model/types';
import { elementIdsInHtml } from '../editor/drawing/document-drawings';
import { createDocumentLink } from '../editor/drawing/document-link';
import { createCanvasSaver, type CanvasSaveStatus } from './canvas-saver';
import { PAGE_ORIGIN } from './page-geometry';

interface CanvasSessionOptions {
  editor: Editor;
  documentId: string;
  canEdit: boolean;
  /** The canvas and the document as they were loaded. */
  snapshot: CanvasSnapshot;
  contentHtml: string;
  /** Someone else changed the drawings: nothing more is saved until the document is reloaded. */
  onConflict: () => void;
}

function openScene(scene: StoredCanvasScene | null): DrawingScene {
  if (!scene) {
    return { version: SCENE_VERSION, elements: [], pagePosition: PAGE_ORIGIN };
  }
  return 'version' in scene ? scene : convertLegacyScene(scene);
}

/**
 * The drawings of an open document: what is on the canvas, how it moves to and from the document, and
 * how both are saved without losing anything. It lives as long as the editor, not as long as the canvas
 * is on screen: a narrow window hides the canvas, but undoing in the text can still bring drawings back.
 */
export function createCanvasSession(options: CanvasSessionOptions) {
  const { editor, documentId, canEdit, snapshot, contentHtml, onConflict } = options;
  const initialScene = openScene(snapshot.scene);
  const link = createDocumentLink(editor, initialScene.elements);
  const { store } = link;
  const statusListeners = new Set<() => void>();
  let saveStatus: CanvasSaveStatus = 'saved';
  let pagePosition = initialScene.pagePosition;
  let revision = snapshot.revision;

  // An element loaded from both places stays saved on the canvas until this session saves the document:
  // the copy of the document may be older than the move that took the element out of it.
  const loadedCanvasIds = new Set(initialScene.elements.map(({ id }) => id));
  let savedDocumentIds: ReadonlySet<string> = new Set(
    [...elementIdsInHtml(contentHtml)].filter((elementId) => !loadedCanvasIds.has(elementId)),
  );

  const saver = createCanvasSaver({
    initialElements: initialScene.elements,
    buildScene: (savedCanvasElements) => ({
      version: SCENE_VERSION,
      elements: elementsToSaveOnCanvas({
        canvasElements: store.getElements(),
        savedCanvasElements,
        documentIds: link.getDocumentIds(),
        savedDocumentIds,
      }),
      pagePosition,
    }),
    save: async (scene) => {
      const saved = await api.saveCanvas(documentId, scene, revision);
      revision = saved.revision;
    },
    onStatusChange: (status) => {
      saveStatus = status;
      statusListeners.forEach((notify) => notify());
      if (status === 'conflict') {
        onConflict();
      }
    },
  });

  link.connect();
  if (canEdit) {
    store.subscribe(saver.queue);
  }

  return {
    editor,
    link,
    saver,
    getSaveStatus: () => saveStatus,
    subscribeToSaveStatus(listener: () => void) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
    getPagePosition: () => pagePosition,
    setPagePosition: (position: Point) => {
      pagePosition = position;
    },
    /** Resolves once the document may be saved without elements that moved to the canvas. */
    async beforeDocumentSave(nextContentHtml: string) {
      const mustWait = mustDocumentWaitForCanvas({
        canvasElements: store.getElements(),
        savedCanvasElements: saver.getSavedElements(),
        documentIds: elementIdsInHtml(nextContentHtml),
        savedDocumentIds,
      });
      if (mustWait) {
        await saver.flush();
      }
    },
    afterDocumentSave(savedContentHtml: string) {
      const canvasIds = new Set(store.getElements().map(({ id }) => id));
      savedDocumentIds = elementIdsInHtml(savedContentHtml);
      const isInUnsavedDocument = (id: string) => link.getDocumentIds().has(id) && !savedDocumentIds.has(id);
      // Copies kept on the server while their document was not saved yet can go now.
      const hasLeftovers = saver.getSavedElements().some(({ id }) => !canvasIds.has(id) && !isInUnsavedDocument(id));
      if (hasLeftovers) {
        saver.queue();
      }
    },
  };
}

export type CanvasSession = ReturnType<typeof createCanvasSession>;
