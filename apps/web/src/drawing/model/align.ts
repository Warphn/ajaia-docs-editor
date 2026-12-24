import { canHoldArrows } from './arrow-binding';
import { combinedBounds, elementBounds, roundCoordinate } from './geometry';
import { isLine, type Bounds, type DrawingElement, type Point } from './types';

type Axis = 'x' | 'y';
type Anchor = 'start' | 'middle' | 'end';

/** Line shown while elements are aligned: vertical at an `x`, horizontal at a `y`. */
export interface AlignmentGuide {
  axis: Axis;
  position: number;
  /** Extent along the other axis, covering every element that is aligned. */
  start: number;
  end: number;
}

/** Sides that the gesture moves, and so can be aligned. */
export type MovedAnchors = Readonly<Record<Axis, readonly Anchor[]>>;

const ANCHORS: readonly Anchor[] = ['start', 'middle', 'end'];
export const ALL_ANCHORS: MovedAnchors = { x: ANCHORS, y: ANCHORS };
const SIZE_OF: Record<Axis, 'width' | 'height'> = { x: 'width', y: 'height' };
const SAME_POSITION = 0.02;

function anchorPosition(bounds: Bounds, axis: Axis, anchor: Anchor): number {
  const share = { start: 0, middle: 0.5, end: 1 }[anchor];
  return bounds[axis] + bounds[SIZE_OF[axis]] * share;
}

/** Middles align with middles and sides with sides; mixing them would show guides nobody is looking for. */
function matches(anchor: Anchor, targetAnchor: Anchor): boolean {
  return (anchor === 'middle') === (targetAnchor === 'middle');
}

function closestDistance(bounds: Bounds, targets: readonly Bounds[], axis: Axis, anchors: readonly Anchor[]): number {
  let closest = Infinity;
  for (const target of targets) {
    for (const anchor of anchors) {
      for (const targetAnchor of ANCHORS) {
        const distance = anchorPosition(target, axis, targetAnchor) - anchorPosition(bounds, axis, anchor);
        if (matches(anchor, targetAnchor) && Math.abs(distance) < Math.abs(closest)) {
          closest = distance;
        }
      }
    }
  }
  return closest;
}

/** How far the box has to go to line up with the closest target in each direction; 0 when none is near. */
export function alignmentOffset(
  bounds: Bounds,
  targets: readonly Bounds[],
  tolerance: number,
  anchors: MovedAnchors = ALL_ANCHORS,
): Point {
  const offsetAlong = (axis: Axis) => {
    const distance = closestDistance(bounds, targets, axis, anchors[axis]);
    return Math.abs(distance) <= tolerance ? distance : 0;
  };
  return { x: offsetAlong('x'), y: offsetAlong('y') };
}

/** Guides for everything the box lines up with, one per position. */
export function alignmentGuides(
  bounds: Bounds,
  targets: readonly Bounds[],
  anchors: MovedAnchors = ALL_ANCHORS,
): AlignmentGuide[] {
  const guides = new Map<string, AlignmentGuide>();
  for (const axis of ['x', 'y'] as const) {
    const otherAxis = axis === 'x' ? 'y' : 'x';
    const extentOf = (box: Bounds) => [box[otherAxis], box[otherAxis] + box[SIZE_OF[otherAxis]]] as const;
    for (const anchor of anchors[axis]) {
      const position = anchorPosition(bounds, axis, anchor);
      const alignedTargets = targets.filter((target) =>
        ANCHORS.some(
          (targetAnchor) =>
            matches(anchor, targetAnchor) &&
            Math.abs(anchorPosition(target, axis, targetAnchor) - position) <= SAME_POSITION,
        ),
      );
      if (alignedTargets.length > 0) {
        const extents = [bounds, ...alignedTargets].map(extentOf);
        guides.set(`${axis}${roundCoordinate(position)}`, {
          axis,
          position: roundCoordinate(position),
          start: Math.min(...extents.map(([start]) => start)),
          end: Math.max(...extents.map(([, end]) => end)),
        });
      }
    }
  }
  return [...guides.values()];
}

/** Box of the moved elements that people line up by eye. Arrows and lines follow their own points. */
export function alignableBounds(elements: readonly DrawingElement[]): Bounds | null {
  return combinedBounds(elements.filter((element) => !isLine(element)));
}

/** What moved elements can align with: whatever else is on screen, except lines and freehand strokes. */
export function alignmentTargets(
  elements: readonly DrawingElement[],
  movedIds: ReadonlySet<string>,
  visibleArea: Bounds,
): Bounds[] {
  return elements
    .filter((element) => !movedIds.has(element.id) && canHoldArrows(element))
    .map(elementBounds)
    .filter(
      ({ x, y, width, height }) =>
        x < visibleArea.x + visibleArea.width &&
        x + width > visibleArea.x &&
        y < visibleArea.y + visibleArea.height &&
        y + height > visibleArea.y,
    );
}
