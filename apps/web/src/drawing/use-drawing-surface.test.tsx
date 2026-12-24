import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDrawingTools } from './drawing-tools';
import { createShape, DEFAULT_STYLE } from './model/create-element';
import { useDrawingSurface } from './use-drawing-surface';

const shape = createShape('rectangle', { x: 0, y: 0 }, { x: 100, y: 60 }, DEFAULT_STYLE);

function renderSurface(initialPlacedElementId: string | null) {
  const tools = createDrawingTools();
  const rendered = renderHook(
    ({ placedElementId }: { placedElementId: string | null }) =>
      useDrawingSurface({
        tools,
        canEdit: true,
        elements: [shape],
        placedElementId,
        getElements: () => [shape],
        commit: () => {},
        undo: () => {},
        redo: () => {},
        toSurfacePoint: (x, y) => ({ x, y }),
        getScale: () => 1,
        focus: () => {},
      }),
    { initialProps: { placedElementId: initialPlacedElementId } },
  );
  return { ...rendered, tools };
}

describe('element placed by the owner of the surface', () => {
  it('starts selected, with its style in the toolbar', () => {
    const { result, tools } = renderSurface(shape.id);
    expect(result.current.selectedElements).toEqual([shape]);
    expect(tools.getState().doesSelectionHoldText).toBe(true);
  });

  it('is selected when it joins a drawing that was already open', () => {
    const { result, rerender } = renderSurface(null);
    expect(result.current.selectedElements).toEqual([]);
    rerender({ placedElementId: shape.id });
    expect(result.current.selectedElements).toEqual([shape]);
  });

  it('can be deselected', () => {
    const { result, rerender } = renderSurface(shape.id);
    act(() => result.current.clearSelection());
    rerender({ placedElementId: shape.id });
    expect(result.current.selectedElements).toEqual([]);
  });
});
