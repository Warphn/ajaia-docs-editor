import { boundsFromPoints, centerOf, rotatePoint, roundCoordinate } from '../model/geometry';
import type { Bounds, Point } from '../model/types';
import { clamp, readList, readNumber, type LegacyRecord } from './legacy-values';

/** Limits of the API schema (drawing.schemas.ts). */
const MAX_COORDINATE = 1_000_000;
const MAX_POINTS = 20_000;
/** Vertices stay within half the range, so that offsets between two of them are still within it. */
const MAX_VERTEX_COORDINATE = MAX_COORDINATE / 2;

const toVertexCoordinate = (value: number) => clamp(value, -MAX_VERTEX_COORDINATE, MAX_VERTEX_COORDINATE);

export function toCoordinate(value: number): number {
  return roundCoordinate(clamp(value, -MAX_COORDINATE, MAX_COORDINATE));
}

export function toSize(value: number): number {
  return roundCoordinate(clamp(value, 0, MAX_COORDINATE));
}

/** Excalidraw keeps radians; we keep degrees in [0, 360). */
export function toDegrees(radians: unknown): number {
  const degrees = ((readNumber(radians, 0) * 180) / Math.PI) % 360;
  // Rounding can reach 360, so wrap again afterwards.
  return roundCoordinate((degrees + 360) % 360) % 360;
}

export function readBounds(record: LegacyRecord): Bounds {
  const x = readNumber(record.x, 0);
  const y = readNumber(record.y, 0);
  const width = readNumber(record.width, 0);
  const height = readNumber(record.height, 0);
  return {
    x: toCoordinate(Math.min(x, x + width)),
    y: toCoordinate(Math.min(y, y + height)),
    width: toSize(Math.abs(width)),
    height: toSize(Math.abs(height)),
  };
}

export interface Vertex extends Point {
  /** Position in the stored list, which other per-point lists (pressures) follow. */
  sourceIndex: number;
}

/** Stored points are relative to the element's x and y; these are in canvas coordinates. */
export function readVertices(record: LegacyRecord): Vertex[] {
  const originX = readNumber(record.x, 0);
  const originY = readNumber(record.y, 0);
  const vertices = readList(record.points).flatMap((point, sourceIndex) => {
    const [offsetX, offsetY] = readList(point);
    if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) {
      return [];
    }
    return [
      {
        x: toVertexCoordinate(originX + (offsetX as number)),
        y: toVertexCoordinate(originY + (offsetY as number)),
        sourceIndex,
      },
    ];
  });
  return thinOut(vertices);
}

/** Drops evenly spaced vertices from strokes too long to be saved, keeping both ends. */
function thinOut(vertices: Vertex[]): Vertex[] {
  if (vertices.length <= MAX_POINTS) {
    return vertices;
  }
  const step = (vertices.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, keptIndex) => vertices[Math.round(keptIndex * step)]!);
}

/** Turns vertices around the center of their box, which is what rotating a line element means. */
export function rotateVertices(vertices: readonly Point[], degrees: number): Point[] {
  const center = centerOf(boundsFromPoints(vertices));
  return vertices.map((vertex) => {
    const { x, y } = rotatePoint(vertex, center, degrees);
    return { x: toVertexCoordinate(x), y: toVertexCoordinate(y) };
  });
}
