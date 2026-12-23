import { describe, expect, it } from 'vitest';
import {
  canvasToScreen,
  gridBackgroundStyle,
  MAX_ZOOM,
  MIN_ZOOM,
  movePage,
  PAGE_WIDTH,
  screenToCanvas,
  viewportCenteredOnPage,
  zoomAround,
} from './page-geometry';

const VIEWPORT = { scrollX: 20, scrollY: -10, zoom: 2 };

describe('page geometry', () => {
  it('converts between canvas and screen coordinates', () => {
    expect(canvasToScreen({ x: 100, y: 50 }, VIEWPORT)).toEqual({ x: 240, y: 80 });
    expect(screenToCanvas({ x: 240, y: 80 }, VIEWPORT)).toEqual({ x: 100, y: 50 });
  });

  it('keeps the point under the pointer fixed while zooming', () => {
    const pointer = { x: 300, y: 200 };
    const zoomed = zoomAround(VIEWPORT, pointer, 3);
    expect(zoomed.zoom).toBe(3);
    const before = screenToCanvas(pointer, VIEWPORT);
    const after = screenToCanvas(pointer, zoomed);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('limits the zoom', () => {
    expect(zoomAround(VIEWPORT, { x: 0, y: 0 }, 100).zoom).toBe(MAX_ZOOM);
    expect(zoomAround(VIEWPORT, { x: 0, y: 0 }, 0.001).zoom).toBe(MIN_ZOOM);
  });

  it('moves the page by the pointer distance divided by zoom', () => {
    expect(movePage({ x: 0, y: 0 }, { x: 100, y: -50 }, 2)).toEqual({ x: 50, y: -25 });
  });

  it('centers the page horizontally at zoom 1 when resetting the view', () => {
    const viewport = viewportCenteredOnPage({ x: 0, y: 0 }, 1216);
    const corner = canvasToScreen({ x: 0, y: 0 }, viewport);
    expect(viewport.zoom).toBe(1);
    expect(corner.x).toBe((1216 - PAGE_WIDTH) / 2);
    expect(corner.y).toBeGreaterThan(0);
  });

  it('scales and offsets the dotted background with the canvas', () => {
    expect(gridBackgroundStyle({ scrollX: 10, scrollY: 5, zoom: 2 })).toEqual({
      backgroundSize: '40px 40px',
      backgroundPosition: '20px 10px',
    });
  });
});
