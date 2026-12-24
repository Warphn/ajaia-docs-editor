import { describe, expect, it } from 'vitest';
import { shape } from '../drawing/model/test-elements';
import { PAGE_WIDTH_PX } from '../editor/page-format';
import { framePreview, PREVIEW_RATIO } from './preview-frame';

const pageOnly = framePreview([]);
const rightOf = ({ x, width }: { x: number; width: number }) => x + width;

describe('framePreview', () => {
  it('shows the whole width of the page when there are no drawings', () => {
    expect(pageOnly.x).toBeLessThan(0);
    expect(rightOf(pageOnly)).toBeGreaterThan(PAGE_WIDTH_PX);
  });

  it('widens to show drawings beside the page', () => {
    const frame = framePreview([shape('left', { x: -200 }), shape('right', { x: 900 })]);
    expect(frame.x).toBeLessThan(-200);
    expect(rightOf(frame)).toBeGreaterThan(1000);
  });

  it('ignores drawings further down', () => {
    expect(framePreview([shape('below', { x: 900, y: 3000 })])).toEqual(pageOnly);
  });

  it('keeps the page when the drawings are too far apart to show everything', () => {
    const frame = framePreview([shape('far-left', { x: -5000 }), shape('far-right', { x: 5000 })]);
    expect(frame.x).toBeLessThan(0);
    expect(rightOf(frame)).toBeGreaterThan(PAGE_WIDTH_PX);
    expect(frame.width).toBeLessThan(2000);
  });

  it('always has the proportions of the thumbnail', () => {
    for (const frame of [pageOnly, framePreview([shape('right', { x: 900 })])]) {
      expect(frame.width / frame.height).toBeCloseTo(PREVIEW_RATIO);
    }
  });
});
