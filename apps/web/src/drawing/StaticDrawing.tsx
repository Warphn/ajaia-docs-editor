import { ElementView } from './ElementView';
import { describeDrawing } from './model/describe-drawing';
import { combinedBounds } from './model/geometry';
import type { DrawingElement } from './model/types';

/** Space around a drawing inside its block, in drawing units. */
export const DRAWING_PADDING = 12;
/** Side, in drawing units, of the invisible square that marks a drawing's origin and scale on screen. */
export const ORIGIN_MARKER_SIZE = 100;

/** The drawing as readers see it. The viewBox makes it shrink with the page, on phones and in print. */
export function StaticDrawing({ elements }: { elements: readonly DrawingElement[] }) {
  const bounds = combinedBounds(elements) ?? { x: 0, y: 0, width: 0, height: 0 };
  const width = bounds.width + 2 * DRAWING_PADDING;
  const height = bounds.height + 2 * DRAWING_PADDING;
  return (
    <svg
      role="img"
      aria-label={describeDrawing(elements)}
      width={width}
      height={height}
      viewBox={`${bounds.x - DRAWING_PADDING} ${bounds.y - DRAWING_PADDING} ${width} ${height}`}
      className="drawing-static"
    >
      <rect data-drawing-origin width={ORIGIN_MARKER_SIZE} height={ORIGIN_MARKER_SIZE} fill="none" />
      {elements.map((element) => (
        <ElementView key={element.id} element={element} />
      ))}
    </svg>
  );
}
