/**
 * Reads scenes saved by the Excalidraw canvas and returns them in Dofa's drawing format. The API never
 * validated those elements, so nothing here trusts a field, and the result always passes the schema
 * that saves it back.
 */
import { canHoldArrows } from '../model/arrow-binding';
import { boundsFromPoints } from '../model/geometry';
import { DEFAULT_FONT_SIZE, MAX_TEXT_LENGTH, measureTextBlock } from '../model/text-layout';
import { clampFontSize, growToFitLabel, withAbsolutePoints } from '../model/transform';
import {
  isShape,
  SCENE_VERSION,
  type DrawingElement,
  type DrawingScene,
  type ImageElement,
  type LineElement,
  type PencilElement,
  type ShapeElement,
  type TextElement,
} from '../model/types';
import { toFillColor, toStrokeColor } from './legacy-colors';
import { applyCropAndFlip } from './legacy-image';
import { placeSeeThroughElements } from './legacy-see-through';
import { readBounds, readVertices, rotateVertices, toCoordinate, toDegrees, toSize } from './legacy-geometry';
import { clamp, isRecord, readList, readNumber, readString, type LegacyRecord } from './legacy-values';

export interface LegacyCanvasScene {
  elements: readonly Record<string, unknown>[];
  files: Record<string, Record<string, unknown>>;
  pagePosition: { x: number; y: number };
}

/** Limits of the API schema (drawing.schemas.ts). */
const MAX_ELEMENTS = 5_000;
const MAX_ID_LENGTH = 100;
const MIN_STROKE_WIDTH = 0.5;
const MAX_STROKE_WIDTH = 50;
const MAX_SEED = 2 ** 31 - 1;

const DEFAULT_STROKE_WIDTH = 2;
const NEUTRAL_PRESSURE = 0.5;
const MISSING_IMAGE_LABEL = 'Missing image';
const EMBEDDED_IMAGE = /^data:image\/(png|jpeg|gif|webp|svg\+xml|avif|bmp|x-icon|jfif)[;,]/i;

const LINEAR_TYPES = new Set(['arrow', 'line']);
const CONVERTIBLE_TYPES = new Set([
  'rectangle',
  'diamond',
  'ellipse',
  'frame',
  'magicframe',
  'embeddable',
  'iframe',
  'text',
  'arrow',
  'line',
  'freedraw',
  'image',
]);

/** A stored element that will be converted, with the id it gets. */
interface Source {
  record: LegacyRecord;
  id: string;
  type: string;
  position: number;
}

/** Converted elements other elements can refer to, by the id they had in the old scene. */
type ElementsByLegacyId = Map<string, DrawingElement>;

function createId(storedId: unknown, position: number, takenIds: Set<string>): string {
  const id = readString(storedId);
  let uniqueId = id && id.length <= MAX_ID_LENGTH ? id : `legacy-${position}`;
  while (takenIds.has(uniqueId)) {
    uniqueId = `legacy-${position}-${takenIds.size}`;
  }
  takenIds.add(uniqueId);
  return uniqueId;
}

function readSources(elements: unknown): Source[] {
  const takenIds = new Set<string>();
  return readList(elements)
    .filter(isRecord)
    .filter((record) => record.isDeleted !== true && CONVERTIBLE_TYPES.has(readString(record.type)))
    .slice(0, MAX_ELEMENTS)
    .map((record, position) => ({
      record,
      position,
      type: readString(record.type),
      id: createId(record.id, position, takenIds),
    }));
}

function convertBase({ record, id, position }: Source) {
  const seed = Math.trunc(Math.abs(readNumber(record.seed, position + 1)));
  return {
    id,
    ...readBounds(record),
    angle: toDegrees(record.angle),
    stroke: toStrokeColor(record.strokeColor),
    fill: toFillColor(record.backgroundColor),
    strokeWidth: clamp(readNumber(record.strokeWidth, DEFAULT_STROKE_WIDTH), MIN_STROKE_WIDTH, MAX_STROKE_WIDTH),
    dashed: record.strokeStyle === 'dashed' || record.strokeStyle === 'dotted',
    seed: Math.min(seed, MAX_SEED),
  };
}

/** A very long label in a narrow shape would grow it past what the API accepts. */
function growWithinLimits(shape: ShapeElement): ShapeElement {
  const grown = growToFitLabel(shape);
  return { ...grown, height: toSize(grown.height) };
}

/** Labels were drawn at this size when the first drawings were converted. */
const LABEL_FONT_SIZE = 18;

function convertShape(source: Source, type: ShapeElement['type'], label = ''): ShapeElement {
  return growWithinLimits({
    ...convertBase(source),
    type,
    label: label.slice(0, MAX_TEXT_LENGTH),
    fontSize: LABEL_FONT_SIZE,
  });
}

function buildText(source: Source, content: string, fontSize: number): TextElement {
  const text = content.slice(0, MAX_TEXT_LENGTH);
  const size = measureTextBlock(text, { fontSize });
  return {
    ...convertBase(source),
    type: 'text',
    fill: 'none',
    dashed: false,
    width: toSize(size.width),
    height: toSize(size.height),
    text,
    fontSize,
  };
}

const readFontSize = (record: LegacyRecord) => clampFontSize(readNumber(record.fontSize, DEFAULT_FONT_SIZE));

/** The measured width differs from the stored one, so centered and right-aligned texts keep their anchor. */
function convertFreeText(source: Source): TextElement {
  const { record } = source;
  // `text` carries the line breaks as they were displayed.
  const element = buildText(source, readString(record.text) || readString(record.originalText), readFontSize(record));
  const anchorRatios: Record<string, number> = { center: 0.5, right: 1 };
  const anchorRatio = anchorRatios[readString(record.textAlign)] ?? 0;
  const storedBounds = readBounds(record);
  const spareWidth = storedBounds.width === 0 ? 0 : storedBounds.width - element.width;
  return { ...element, x: toCoordinate(element.x + spareWidth * anchorRatio) };
}

/** Embedded pages are not supported, but their address must not disappear with them. */
function convertEmbed(source: Source): TextElement | ShapeElement {
  const link = readString(source.record.link);
  if (!link) {
    return convertShape(source, 'rectangle');
  }
  const element = buildText(source, link, DEFAULT_FONT_SIZE);
  return element.stroke === 'none' ? { ...element, stroke: 'ink' } : element;
}

function readImageData(record: LegacyRecord, files: unknown): string | null {
  const fileId = readString(record.fileId);
  const file = isRecord(files) && Object.hasOwn(files, fileId) ? files[fileId] : null;
  const dataUrl = isRecord(file) ? readString(file.dataURL) : '';
  return EMBEDDED_IMAGE.test(dataUrl) ? dataUrl : null;
}

function convertImage(source: Source, files: unknown): ImageElement | ShapeElement {
  const dataUrl = readImageData(source.record, files);
  if (dataUrl === null) {
    const placeholder = convertShape(source, 'rectangle', MISSING_IMAGE_LABEL);
    return { ...placeholder, stroke: 'ink', fill: 'none', dashed: true };
  }
  return { ...convertBase(source), type: 'image', fill: 'none', dashed: false, source: applyCropAndFlip(source.record, dataUrl) };
}

function convertPencil(source: Source): PencilElement {
  const { record } = source;
  const base = convertBase(source);
  const storedVertices = readVertices(record);
  const vertices = storedVertices.length > 0 ? storedVertices : [{ x: base.x, y: base.y, sourceIndex: 0 }];
  const bounds = boundsFromPoints(vertices);
  const pressures = record.simulatePressure === true ? [] : readList(record.pressures);
  const oneDecimal = (value: number) => Math.round(value * 10) / 10;
  return {
    ...base,
    type: 'pencil',
    fill: 'none',
    dashed: false,
    x: toCoordinate(bounds.x),
    y: toCoordinate(bounds.y),
    width: toSize(bounds.width),
    height: toSize(bounds.height),
    points: vertices.map(({ x, y, sourceIndex }) => {
      const pressure = clamp(readNumber(pressures[sourceIndex], NEUTRAL_PRESSURE), 0, 1);
      return [oneDecimal(x - bounds.x), oneDecimal(y - bounds.y), pressure] as const;
    }),
  };
}

/** Elements that stand on their own: everything but texts and lines, which refer to these. */
function convertSolidElement(source: Source, files: unknown): DrawingElement {
  switch (source.type) {
    case 'diamond':
    case 'ellipse':
    case 'rectangle':
      return convertShape(source, source.type);
    case 'frame':
    case 'magicframe':
      return convertShape(source, 'rectangle', readString(source.record.name));
    case 'image':
      return convertImage(source, files);
    case 'freedraw':
      return convertPencil(source);
    default:
      return convertEmbed(source);
  }
}

/** Moves a bound text into its shape's label. Returns false when the text has to stay on its own. */
function absorbAsLabel(textSource: Source, elementsByLegacyId: ElementsByLegacyId): boolean {
  const { record } = textSource;
  const containerId = readString(record.containerId);
  const container = elementsByLegacyId.get(containerId);
  const label = readString(record.originalText) || readString(record.text);
  if (!container || !isShape(container) || container.label || !label) {
    return false;
  }
  // A borderless note would draw its label with no color, so it takes the color of the text.
  const stroke = container.stroke === 'none' ? toStrokeColor(record.strokeColor) : container.stroke;
  const labelled = { ...container, stroke, label: label.slice(0, MAX_TEXT_LENGTH), fontSize: readFontSize(record) };
  elementsByLegacyId.set(containerId, growWithinLimits(labelled));
  return true;
}

function readBindingTarget(binding: unknown, elementsByLegacyId: ElementsByLegacyId): string | null {
  const target = isRecord(binding) ? elementsByLegacyId.get(readString(binding.elementId)) : undefined;
  return target && canHoldArrows(target) ? target.id : null;
}

/** Our arrows have their only head at the end, so arrows pointing backwards are turned around. */
function convertLine(source: Source, elementsByLegacyId: ElementsByLegacyId): LineElement {
  const { record } = source;
  const base = convertBase(source);
  const storedVertices = readVertices(record);
  const vertices =
    storedVertices.length >= 2
      ? storedVertices
      : [
          { x: base.x, y: base.y },
          { x: base.x + base.width, y: base.y + base.height },
        ];
  const hasStartHead = typeof record.startArrowhead === 'string';
  // An arrow saved without the field had Excalidraw's default head.
  const hasEndHead =
    typeof record.endArrowhead === 'string' || (source.type === 'arrow' && record.endArrowhead === undefined);
  const isReversed = hasStartHead && !hasEndHead;
  // Rotation goes into the points: attaching arrows to shapes works on unrotated lines.
  const points = rotateVertices(vertices, base.angle);
  const startId = readBindingTarget(record.startBinding, elementsByLegacyId);
  const endId = readBindingTarget(record.endBinding, elementsByLegacyId);
  const line: LineElement = {
    ...base,
    type: hasStartHead || hasEndHead ? 'arrow' : 'line',
    angle: 0,
    fill: 'none',
    points: [],
    startId: isReversed ? endId : startId,
    endId: isReversed ? startId : endId,
  };
  return withAbsolutePoints(line, isReversed ? points.reverse() : points);
}

function convertElements(sources: readonly Source[], files: unknown): DrawingElement[] {
  const elementsByLegacyId: ElementsByLegacyId = new Map();
  const legacyIdOf = ({ record, id }: Source) => readString(record.id) || id;
  const remember = (source: Source, element: DrawingElement) => {
    if (!elementsByLegacyId.has(legacyIdOf(source))) {
      elementsByLegacyId.set(legacyIdOf(source), element);
    }
  };

  const solidSources = sources.filter(({ type }) => type !== 'text' && !LINEAR_TYPES.has(type));
  solidSources.forEach((source) => remember(source, convertSolidElement(source, files)));

  const freeTexts = new Map<Source, TextElement>();
  for (const source of sources.filter(({ type }) => type === 'text')) {
    if (!absorbAsLabel(source, elementsByLegacyId)) {
      const element = convertFreeText(source);
      freeTexts.set(source, element);
      remember(source, element);
    }
  }

  const convertedElements = sources.flatMap((source) => {
    if (LINEAR_TYPES.has(source.type)) {
      return [convertLine(source, elementsByLegacyId)];
    }
    if (source.type === 'text') {
      const freeText = freeTexts.get(source);
      return freeText ? [freeText] : [];
    }
    // Read back from the map, where the shape may have received its label. Repeated ids are converted again.
    const element = elementsByLegacyId.get(legacyIdOf(source));
    return [element?.id === source.id ? element : convertSolidElement(source, files)];
  });
  return placeSeeThroughElements(convertedElements, new Map(sources.map(({ id, record }) => [id, record])));
}

export function convertLegacyScene(scene: LegacyCanvasScene): DrawingScene {
  const pagePosition: unknown = scene.pagePosition;
  const { x, y } = isRecord(pagePosition) ? pagePosition : ({} as LegacyRecord);
  return {
    version: SCENE_VERSION,
    elements: convertElements(readSources(scene.elements), scene.files),
    pagePosition: { x: toCoordinate(readNumber(x, 0)), y: toCoordinate(readNumber(y, 0)) },
  };
}
