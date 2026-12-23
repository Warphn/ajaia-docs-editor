import { afterEach, describe, expect, it, vi } from 'vitest';
import example from '../../../../fixtures/live-document.json';
import { updateAttachedLines } from '../drawing/model/arrow-binding';
import type { DrawingElement } from '../drawing/model/types';
import { convertLegacyCanvas } from './convert-legacy-canvas';
import { createIdleTimer, IDLE_AFTER_MS } from './idle-timer';
import { livePartsOf } from './live-document';
import { otherPeople, personColor } from './presence';
import { createPageDetails } from './page-details';
import { copyOf, createDocumentWith, openAs, synchronize } from './test-people';

describe('live document', () => {
  it('shows the example shared with the API with nothing missing', () => {
    const state = Uint8Array.from(atob(example.state), (character) => character.charCodeAt(0));
    const { editor, store, liveDocument } = openAs(copyOf(state));
    const shown = new DOMParser().parseFromString(editor.getHTML(), 'text/html').body;
    const stored = new DOMParser().parseFromString(example.contentHtml, 'text/html').body;
    // The editor adds a class to pictures, and both sides write styles with different spacing.
    shown.querySelectorAll('img').forEach((image) => image.removeAttribute('class'));
    const withoutDetails = (body: HTMLElement) =>
      [...body.querySelectorAll('*')].map((element) => [
        element.tagName,
        ...[...element.attributes].map(({ name, value }) => `${name}=${value.replace(/[\s;]/g, '')}`).sort(),
      ]);
    expect(withoutDetails(shown)).toEqual(withoutDetails(stored));
    expect(shown.textContent).toBe(stored.textContent);
    expect(store.getElements()).toEqual(updateAttachedLines(example.canvasScene.elements as unknown as DrawingElement[]));
    expect(createPageDetails(liveDocument).getPagePosition()).toEqual(example.canvasScene.pagePosition);
    editor.destroy();
  });

  it('gives the same canvas when two browsers convert an old one at the same time', async () => {
    const legacyDocument = copyOf(createDocumentWith([]));
    livePartsOf(legacyDocument).details.set('legacyCanvas', {
      elements: [
        { id: 'box', type: 'rectangle', x: 0, y: 0, width: 100, height: 50, strokeColor: '#1e1e1e', backgroundColor: 'transparent' },
        { id: 'circle', type: 'ellipse', x: 200, y: 0, width: 80, height: 80, strokeColor: '#1e1e1e', backgroundColor: 'transparent' },
      ],
      files: {},
      pagePosition: { x: 12, y: 0 },
    });
    const [first, second] = [copyOf(createDocumentWith([])), copyOf(createDocumentWith([]))];
    synchronize(legacyDocument, first);
    synchronize(legacyDocument, second);
    await Promise.all([convertLegacyCanvas(first), convertLegacyCanvas(second)]);
    synchronize(first, second);
    for (const liveDocument of [first, second]) {
      const { canvas, details } = livePartsOf(liveDocument);
      expect([...canvas.keys()].sort()).toEqual(['box', 'circle']);
      expect(details.toJSON()).toEqual({ pagePosition: { x: 12, y: 0 } });
    }
  });
});

describe('otherPeople', () => {
  it('lists each person once, without the one looking', () => {
    const states = new Map([
      [1, { user: { id: 'me', name: 'Me' } }],
      [2, { user: { id: 'bob', name: 'Bob', colorIndex: 1 } }],
      [3, { user: { id: 'bob', name: 'Bob', colorIndex: 1 } }],
      [4, { user: { id: 'alice', name: 'Alice', colorIndex: 2 } }],
      [5, {}],
    ]);
    expect(otherPeople(states, 'me')).toEqual([
      { id: 'alice', name: 'Alice', colorIndex: 2 },
      { id: 'bob', name: 'Bob', colorIndex: 1 },
    ]);
  });

  it('has a color for everyone, even in a crowd', () => {
    const colorOf = (colorIndex: number) => personColor({ colorIndex });
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(colorOf)).size).toBe(8);
    expect(colorOf(8)).toBe(colorOf(0));
  });
});

describe('createIdleTimer', () => {
  afterEach(() => void vi.useRealTimers());

  it('pauses after a while without activity and returns with the next one', () => {
    vi.useFakeTimers();
    const [onIdle, onActive] = [vi.fn(), vi.fn()];
    const timer = createIdleTimer({ onIdle, onActive });
    vi.advanceTimersByTime(IDLE_AFTER_MS - 1);
    window.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(IDLE_AFTER_MS - 1);
    expect(onIdle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onIdle).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event('pointermove'));
    expect(onActive).toHaveBeenCalledTimes(1);
    timer.stop();
  });
});
