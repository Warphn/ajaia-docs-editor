import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shape } from '../drawing/model/test-elements';
import type { DrawingElement, DrawingScene } from '../drawing/model/types';
import { CANVAS_AUTOSAVE_DELAY_MS, createCanvasSaver } from './canvas-saver';

function setUp(save = vi.fn((_scene: DrawingScene) => Promise.resolve())) {
  const canvas: { elements: DrawingElement[] } = { elements: [] };
  const onStatusChange = vi.fn();
  const saver = createCanvasSaver({
    initialElements: [],
    buildScene: () => ({ version: 2, elements: canvas.elements, pagePosition: { x: 0, y: 0 } }),
    save,
    onStatusChange,
  });
  return { canvas, save, saver, onStatusChange };
}

describe('createCanvasSaver', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('groups quick changes into one request with the latest drawings', async () => {
    const { canvas, save, saver } = setUp();
    saver.queue();
    canvas.elements = [shape('a')];
    saver.queue();
    await vi.advanceTimersByTimeAsync(CANVAS_AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0].elements).toEqual([shape('a')]);
    expect(saver.getSavedElements()).toEqual([shape('a')]);
  });

  it('sends changes made while a request was in flight before resolving', async () => {
    let finishFirstRequest = () => {};
    const save = vi
      .fn((_scene: DrawingScene) => Promise.resolve())
      .mockImplementationOnce(() => new Promise<void>((resolve) => (finishFirstRequest = resolve)));
    const { canvas, saver } = setUp(save);
    saver.queue();
    const flushed = saver.flush();
    canvas.elements = [shape('late')];
    saver.queue();
    finishFirstRequest();
    await flushed;
    expect(save).toHaveBeenCalledTimes(2);
    expect(saver.getSavedElements()).toEqual([shape('late')]);
  });

  it('reports a failure and saves the same changes on the next attempt', async () => {
    const save = vi.fn((_scene: DrawingScene) => Promise.resolve()).mockRejectedValueOnce(new Error('offline'));
    const { canvas, saver, onStatusChange } = setUp(save);
    canvas.elements = [shape('a')];
    saver.queue();
    await expect(saver.flush()).rejects.toThrow('offline');
    expect(onStatusChange).toHaveBeenLastCalledWith('error');
    expect(saver.getSavedElements()).toEqual([]);
    await saver.flush();
    expect(onStatusChange).toHaveBeenLastCalledWith('saved');
    expect(saver.getSavedElements()).toEqual([shape('a')]);
  });

  it('sends nothing when nothing changed', async () => {
    const { save, saver } = setUp();
    await saver.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('has unsaved changes until the request that carries them succeeds', async () => {
    const save = vi.fn((_scene: DrawingScene) => Promise.resolve()).mockRejectedValueOnce(new Error('offline'));
    const { saver } = setUp(save);
    expect(saver.hasUnsavedChanges()).toBe(false);
    saver.queue();
    expect(saver.hasUnsavedChanges()).toBe(true);
    const failedAttempt = saver.flush();
    expect(saver.hasUnsavedChanges()).toBe(true);
    await expect(failedAttempt).rejects.toThrow('offline');
    expect(saver.hasUnsavedChanges()).toBe(true);
    await saver.flush();
    expect(saver.hasUnsavedChanges()).toBe(false);
  });
});
