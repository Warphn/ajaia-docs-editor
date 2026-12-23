import type { DrawingElement, DrawingScene } from '../drawing/model/types';

export type CanvasSaveStatus = 'saved' | 'saving' | 'error';

export const CANVAS_AUTOSAVE_DELAY_MS = 1000;

interface CanvasSaverOptions {
  initialElements: readonly DrawingElement[];
  /** Called right before each request, so it always sends the latest drawings. */
  buildScene: (savedElements: readonly DrawingElement[]) => DrawingScene;
  save: (scene: DrawingScene) => Promise<unknown>;
  onStatusChange: (status: CanvasSaveStatus) => void;
}

/**
 * Debounced canvas saves, one request in flight at a time. The canvas is last-write-wins on the
 * server, so there is no version to track.
 */
export function createCanvasSaver({ initialElements, buildScene, save, onStatusChange }: CanvasSaverOptions) {
  let savedElements = initialElements;
  let hasUnsavedChanges = false;
  let requestInFlight: Promise<void> | null = null;
  let debounceTimer: number | undefined;

  async function sendScene() {
    hasUnsavedChanges = false;
    onStatusChange('saving');
    const scene = buildScene(savedElements);
    try {
      await save(scene);
      savedElements = scene.elements;
    } catch (error) {
      hasUnsavedChanges = true;
      onStatusChange('error');
      throw error;
    }
  }

  /** Saves pending changes now. Resolves when everything is stored; rejects when a request fails. */
  async function flush(): Promise<void> {
    window.clearTimeout(debounceTimer);
    // Changes made while a request was in flight need one more round.
    while (requestInFlight || hasUnsavedChanges) {
      requestInFlight ??= sendScene().finally(() => {
        requestInFlight = null;
      });
      await requestInFlight;
    }
    onStatusChange('saved');
  }

  return {
    getSavedElements: () => savedElements,
    /** True until the server confirms the latest drawings. */
    hasUnsavedChanges: () => hasUnsavedChanges || requestInFlight !== null,
    flush,
    queue() {
      hasUnsavedChanges = true;
      window.clearTimeout(debounceTimer);
      // The status already reports a failure, and the next change tries again.
      debounceTimer = window.setTimeout(() => void flush().catch(() => undefined), CANVAS_AUTOSAVE_DELAY_MS);
    },
  };
}

export type CanvasSaver = ReturnType<typeof createCanvasSaver>;
