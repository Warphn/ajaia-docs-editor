import { describe, expect, it } from 'vitest';
import convertedScene from '../../../../../fixtures/converted-legacy-scene.json';
import type { DrawingElement, ImageElement, LineElement, PencilElement, ShapeElement, TextElement } from '../model/types';
import { convertLegacyScene, type LegacyCanvasScene } from './convert-legacy-scene';
import everyLegacyType from './fixtures/every-legacy-type.json';
import welcomeScene from './fixtures/welcome-scene.json';

type LegacyElement = Record<string, unknown>;

const scene = (elements: unknown, files: unknown = {}, pagePosition: unknown = { x: 0, y: 0 }) =>
  ({ elements, files, pagePosition }) as LegacyCanvasScene;

const legacy = (type: string, fields: LegacyElement = {}): LegacyElement => ({
  id: type,
  type,
  x: 10,
  y: 20,
  width: 100,
  height: 60,
  angle: 0,
  strokeColor: '#1e1e1e',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  seed: 7,
  ...fields,
});

const convert = <Element extends DrawingElement = DrawingElement>(...elements: LegacyElement[]) =>
  convertLegacyScene(scene(elements)).elements as readonly Element[];

const convertOne = <Element extends DrawingElement = DrawingElement>(element: LegacyElement) =>
  convert<Element>(element)[0]!;

const arrow = (fields: LegacyElement = {}) =>
  legacy('arrow', { points: [[0, 0], [100, 60]], startArrowhead: null, endArrowhead: 'arrow', ...fields });

const canvasPoints = (element: LineElement) => element.points.map(([x, y]) => [element.x + x, element.y + y]);

describe('convertLegacyScene', () => {
  it.each(['rectangle', 'diamond', 'ellipse'])('keeps a %s with its box, id and seed', (type) => {
    expect(convertOne(legacy(type))).toEqual({
      id: type,
      type,
      x: 10,
      y: 20,
      width: 100,
      height: 60,
      angle: 0,
      stroke: 'ink',
      fill: 'none',
      strokeWidth: 2,
      dashed: false,
      seed: 7,
      label: '',
      fontSize: 18,
    });
  });

  it('keeps the back-to-front order and skips deleted elements', () => {
    const elements = convert(
      legacy('ellipse'),
      legacy('diamond', { isDeleted: true }),
      arrow(),
      legacy('rectangle'),
    );
    expect(elements.map(({ id }) => id)).toEqual(['ellipse', 'arrow', 'rectangle']);
  });

  describe('see-through elements', () => {
    const covered = legacy('text', { text: 'Read me', x: 50, y: 40, width: 40, height: 20 });
    const panel = legacy('diamond', { x: -500, y: -500, width: 2000, height: 2000, backgroundColor: '#a5d8ff' });
    const order = (...elements: LegacyElement[]) => convert(...elements).map(({ id }) => id);

    it.each([
      ['a translucent shape', legacy('rectangle', { backgroundColor: '#ffec99', opacity: 30 })],
      ['a shape with a translucent color', legacy('rectangle', { backgroundColor: '#ffec9980' })],
      ['a hatched shape', legacy('rectangle', { backgroundColor: '#ffec99', fillStyle: 'hachure' })],
      ['a highlighter stroke', legacy('freedraw', { id: 'rectangle', points: [[0, 0], [90, 30]], opacity: 40 })],
    ])('puts %s behind what it used to show through, but above the panel around it', (_description, highlight) => {
      expect(order(panel, covered, highlight)).toEqual(['diamond', 'rectangle', 'text']);
    });

    it('leaves a solid shape on top', () => {
      expect(order(covered, legacy('rectangle', { backgroundColor: '#ffec99' }))).toEqual(['text', 'rectangle']);
    });
  });

  it.each([
    [Math.PI / 2, 90],
    [-Math.PI / 2, 270],
    [5 * Math.PI, 180],
    [2 * Math.PI - 1e-9, 0],
  ])('turns an angle of %f radians into %f degrees', (radians, degrees) => {
    expect(convertOne(legacy('rectangle', { angle: radians })).angle).toBe(degrees);
  });

  it('turns frames into rectangles labelled with their name', () => {
    expect(convertOne(legacy('frame', { name: 'Sprint' }))).toMatchObject({ type: 'rectangle', label: 'Sprint' });
    expect(convertOne(legacy('magicframe', { name: null }))).toMatchObject({ type: 'rectangle', label: '' });
  });

  it.each(['embeddable', 'iframe'])('shows the address of an %s, or a rectangle without one', (type) => {
    const link = 'https://example.com';
    expect(convertOne(legacy(type, { link }))).toMatchObject({ type: 'text', text: link, stroke: 'ink' });
    expect(convertOne(legacy(type, { link: null }))).toMatchObject({ type: 'rectangle' });
  });

  describe('text', () => {
    const boundText = (containerId: string, fields: LegacyElement = {}) =>
      legacy('text', { containerId, text: 'Rough\nidea', originalText: 'Rough idea', fontSize: 24, ...fields });

    it('becomes the label of the shape that contains it, without the wrapped line breaks', () => {
      const elements = convert(legacy('rectangle'), boundText('rectangle'));
      expect(elements).toHaveLength(1);
      expect(elements[0]).toMatchObject({ label: 'Rough idea', fontSize: 24 });
    });

    it('labels a shape listed after its text', () => {
      expect(convert(boundText('rectangle'), legacy('rectangle'))).toMatchObject([{ label: 'Rough idea' }]);
    });

    it('grows the shape when the label would not fit', () => {
      const [shape] = convert(legacy('rectangle'), boundText('rectangle', { originalText: 'word '.repeat(40) }));
      expect(shape!.height).toBeGreaterThan(60);
    });

    it('lends its color to a borderless shape so the label stays visible', () => {
      const elements = convert(
        legacy('rectangle', { strokeColor: 'transparent' }),
        boundText('rectangle', { strokeColor: '#e03131' }),
      );
      expect(elements[0]).toMatchObject({ stroke: 'red' });
    });

    it('stays a text of its own when bound to an arrow', () => {
      const elements = convert(arrow(), boundText('arrow'));
      expect(elements[1]).toMatchObject({ type: 'text', text: 'Rough\nidea' });
    });

    it.each([
      ['is missing', []],
      ['was deleted', [legacy('rectangle', { isDeleted: true })]],
    ])('stays a text of its own when the container %s', (_description, containers) => {
      expect(convert(...containers, boundText('rectangle'))).toMatchObject([{ type: 'text' }]);
    });

    it('measures free text again instead of trusting the stored size', () => {
      const element = convertOne(legacy('text', { text: 'Hello\nworld', fontSize: 20, width: 999, height: 999 }));
      expect(element).toMatchObject({ x: 10, y: 20, width: 55, height: 50 });
    });

    it('keeps centered text around the same center', () => {
      const element = convertOne(legacy('text', { text: 'Hello', fontSize: 20, textAlign: 'center' }));
      expect(element.x + element.width / 2).toBe(60);
    });
  });

  describe('arrows and lines', () => {
    it('starts the box at the top-left of points that go backwards', () => {
      const element = convertOne<LineElement>(arrow({ points: [[0, 0], [-40, -30], [20, 10]] }));
      expect(element).toMatchObject({ x: -30, y: -10, width: 60, height: 40 });
      expect(canvasPoints(element)).toEqual([[10, 20], [-30, -10], [30, 30]]);
    });

    it('stays attached to the elements it was bound to', () => {
      const elements = convert<LineElement>(
        arrow({ startBinding: { elementId: 'rectangle' }, endBinding: { elementId: 'ellipse' } }),
        legacy('rectangle'),
        legacy('ellipse'),
      );
      expect(elements[0]).toMatchObject({ startId: 'rectangle', endId: 'ellipse' });
    });

    it.each([
      ['a line', legacy('line', { id: 'target', points: [[0, 0], [1, 1]] })],
      ['a freehand stroke', legacy('freedraw', { id: 'target', points: [[0, 0]] })],
      ['a deleted shape', legacy('rectangle', { id: 'target', isDeleted: true })],
      ['a missing element', legacy('rectangle', { id: 'other' })],
    ])('is not attached to %s', (_description, target) => {
      const [element] = convert<LineElement>(arrow({ endBinding: { elementId: 'target' } }), target);
      expect(element!.endId).toBeNull();
    });

    it('turns around an arrow that only had a head at the start', () => {
      const elements = convert<LineElement>(
        arrow({
          startArrowhead: 'triangle',
          endArrowhead: null,
          startBinding: { elementId: 'rectangle' },
          endBinding: { elementId: 'ellipse' },
        }),
        legacy('rectangle'),
        legacy('ellipse'),
      );
      expect(elements[0]).toMatchObject({ type: 'arrow', startId: 'ellipse', endId: 'rectangle' });
      expect(canvasPoints(elements[0]!)).toEqual([[110, 80], [10, 20]]);
    });

    it('keeps the direction of an arrow with two heads', () => {
      const element = convertOne<LineElement>(arrow({ startArrowhead: 'arrow' }));
      expect(element.type).toBe('arrow');
      expect(canvasPoints(element)).toEqual([[10, 20], [110, 80]]);
    });

    it('turns an arrow without heads into a line', () => {
      expect(convertOne(arrow({ endArrowhead: null })).type).toBe('line');
    });

    it('keeps the points of a closed polygon', () => {
      const points = [[0, 0], [40, 60], [-40, 60], [0, 0]];
      const element = convertOne<LineElement>(legacy('line', { points }));
      expect(element.points).toEqual([[40, 0], [80, 60], [0, 60], [40, 0]]);
    });

    it('puts the rotation into the points', () => {
      const element = convertOne<LineElement>(arrow({ points: [[0, 0], [100, 0]], angle: Math.PI / 2 }));
      expect(element.angle).toBe(0);
      expect(canvasPoints(element)).toEqual([[60, -30], [60, 70]]);
    });
  });

  describe('freehand strokes', () => {
    const stroke = (fields: LegacyElement = {}) =>
      legacy('freedraw', {
        points: [[0, 0], [-10.04, 5.06], [20, 10]],
        pressures: [0.1, 0.7, 0.9],
        simulatePressure: false,
        ...fields,
      });

    it('keeps pressures and rounds points relative to the box', () => {
      expect(convertOne(stroke())).toMatchObject({
        type: 'pencil',
        x: -0.04,
        y: 20,
        points: [[10, 0, 0.1], [0, 5.1, 0.7], [30, 10, 0.9]],
      });
    });

    it.each([
      ['was simulated', { simulatePressure: true }],
      ['was not recorded', { pressures: undefined }],
    ])('uses a neutral pressure when it %s', (_description, fields) => {
      const element = convertOne<PencilElement>(stroke(fields));
      expect(element.points.map(([, , pressure]) => pressure)).toEqual([0.5, 0.5, 0.5]);
    });

    it('keeps pressures aligned when a broken point is dropped', () => {
      const element = convertOne<PencilElement>(stroke({ points: [[0, 0], [Number.NaN, 1], [20, 10]] }));
      expect(element.points.map(([, , pressure]) => pressure)).toEqual([0.1, 0.9]);
    });

    it('thins out strokes longer than the API accepts, keeping both ends', () => {
      const points = Array.from({ length: 30_000 }, (_, pointIndex) => [pointIndex, 0]);
      const element = convertOne<PencilElement>(stroke({ points }));
      expect(element.points).toHaveLength(20_000);
      expect(element.width).toBe(29_999);
    });
  });

  describe('images', () => {
    const image = legacy('image', { fileId: 'file' });
    const wrappedPicture = (fields: LegacyElement) => {
      const files = { file: { dataURL: 'data:image/png;base64,AAAA' } };
      const [picture] = convertLegacyScene(scene([{ ...image, ...fields }], files)).elements;
      const { source } = picture as ImageElement;
      expect(source).toMatch(/^data:image\/svg\+xml,/);
      return decodeURIComponent(source.slice(source.indexOf(',') + 1));
    };
    const imageFrom = (dataURL: unknown) => convertLegacyScene(scene([image], { file: { dataURL } })).elements[0]!;

    it.each(['avif', 'bmp', 'x-icon', 'jfif', 'png', 'jpeg', 'gif', 'webp', 'svg+xml'])('embeds a %s picture', (format) => {
      const dataUrl = `data:image/${format};base64,AAAA`;
      expect(imageFrom(dataUrl)).toMatchObject({ type: 'image', source: dataUrl });
    });

    it('keeps only the visible part of a cropped picture', () => {
      const crop = { x: 250, y: 0, width: 250, height: 500, naturalWidth: 1000, naturalHeight: 500 };
      const markup = wrappedPicture({ crop });
      expect(markup).toContain('viewBox="0 0 250 500"');
      expect(markup).toContain('<image x="-250" y="0" width="1000" height="500"');
      expect(markup).toContain('data:image/png;base64,AAAA');
    });

    it('keeps a flipped picture flipped', () => {
      expect(wrappedPicture({ scale: [-1, 1] })).toContain('transform="translate(100 0) scale(-1 1)"');
    });

    it.each(['data:text/html,<script>', 'https://example.com/a.png', 'data:image/tiff;base64,AAAA', undefined])(
      'shows a placeholder instead of %s',
      (dataUrl) => {
        expect(imageFrom(dataUrl)).toMatchObject({ type: 'rectangle', label: 'Missing image', dashed: true });
      },
    );

    it('shows a placeholder when the file is gone', () => {
      expect(convertOne(image)).toMatchObject({ type: 'rectangle', label: 'Missing image', dashed: true });
    });
  });

  describe('style', () => {
    it.each([
      ['#1e1e1e', 'ink'],
      ['#000', 'ink'],
      ['#ffffff', 'ink'],
      ['#868e96', 'ink'],
      ['#e03131', 'red'],
      ['#c2255c', 'red'],
      ['#2f9e44', 'green'],
      ['#099268', 'green'],
      ['#1971c2', 'blue'],
      ['#1971c2ff', 'blue'],
      ['#6741d9', 'blue'],
      ['#9c36b5', 'blue'],
      ['#0c8599', 'blue'],
      ['#f08c00', 'orange'],
      ['#e8590c', 'orange'],
      ['transparent', 'none'],
      ['rebeccapurple', 'ink'],
    ])('reads the stroke %s as %s', (strokeColor, expected) => {
      expect(convertOne(legacy('rectangle', { strokeColor })).stroke).toBe(expected);
    });

    it.each([
      ['#ffc9c9', 'red'],
      ['#fcc2d7', 'red'],
      ['#b2f2bb', 'green'],
      ['#96f2d7', 'green'],
      ['#a5d8ff', 'blue'],
      ['#d0bfff', 'blue'],
      ['#99e9f2', 'blue'],
      ['#ffec99', 'yellow'],
      ['#ffd8a8', 'orange'],
      ['#f00', 'red'],
      ['#ffffff', 'none'],
      ['#f8f9fa', 'none'],
      ['#e9ecef', 'ink'],
      ['#1e1e1e', 'ink'],
      ['#ff000000', 'none'],
      ['transparent', 'none'],
    ])('reads the fill %s as %s', (backgroundColor, expected) => {
      expect(convertOne(legacy('rectangle', { backgroundColor })).fill).toBe(expected);
    });

    it.each(['dashed', 'dotted'])('draws a %s stroke as dashed', (strokeStyle) => {
      expect(convertOne(legacy('rectangle', { strokeStyle })).dashed).toBe(true);
    });

    it.each([
      [0, 0.5],
      [120, 50],
      ['thick', 2],
    ])('keeps the stroke width %s within limits', (strokeWidth, expected) => {
      expect(convertOne(legacy('rectangle', { strokeWidth })).strokeWidth).toBe(expected);
    });
  });

  describe('malformed data', () => {
    it('returns an empty drawing for a scene with nothing usable', () => {
      expect(convertLegacyScene(scene(null, null, null))).toEqual({
        version: 2,
        elements: [],
        pagePosition: { x: 0, y: 0 },
      });
      expect(convert(null as never, 3 as never, [] as never, {}, legacy('selection'))).toEqual([]);
    });

    it('replaces fields of the wrong type with defaults', () => {
      const element = convertOne({
        id: 5,
        type: 'rectangle',
        x: Number.NaN,
        y: '3',
        width: -40,
        height: Infinity,
        angle: null,
        strokeColor: 12,
        backgroundColor: {},
        strokeWidth: null,
        seed: -2.5,
      });
      expect(element).toMatchObject({
        id: 'legacy-0',
        x: -40,
        y: 0,
        width: 40,
        height: 0,
        angle: 0,
        stroke: 'ink',
        fill: 'none',
        strokeWidth: 2,
        seed: 2,
      });
    });

    it.each([undefined, null, 'points', [], [[0, 0]], [[null, 1], 7]])(
      'gives a line with the points %j two usable ones',
      (points) => {
        expect(convertOne<LineElement>(arrow({ points })).points).toEqual([[0, 0], [100, 60]]);
      },
    );

    it('turns a stroke without points into a dot', () => {
      expect(convertOne<PencilElement>(legacy('freedraw', { points: null })).points).toEqual([[0, 0, 0.5]]);
    });

    it('gives elements with repeated or oversized ids one of their own', () => {
      const elements = convert(
        legacy('rectangle', { id: 'same' }),
        legacy('ellipse', { id: 'same' }),
        legacy('diamond', { id: 'x'.repeat(101) }),
      );
      expect(elements.map(({ type }) => type)).toEqual(['rectangle', 'ellipse', 'diamond']);
      expect(new Set(elements.map(({ id }) => id)).size).toBe(3);
      expect(elements.every(({ id }) => id.length <= 100)).toBe(true);
    });

    it('limits the height a very long label gives a narrow shape', () => {
      const element = convertOne(legacy('frame', { width: 1, name: 'W'.repeat(10_000) }));
      expect(element.height).toBeLessThanOrEqual(1_000_000);
    });

    it('limits the box of a rotated line with huge coordinates', () => {
      const points = [[-1e12, -1e12], [1e12, 1e12]];
      const element = convertOne(arrow({ points, angle: Math.PI / 4 }));
      expect(element.width).toBeLessThanOrEqual(1_000_000);
      expect(element.height).toBeLessThanOrEqual(1_000_000);
    });

    it('limits huge coordinates and texts', () => {
      const [shape, line, text] = convert(
        legacy('rectangle', { x: 1e12, width: 1e12 }),
        arrow({ points: [[-1e12, 0], [1e12, 0]] }),
        legacy('text', { text: 'a'.repeat(20_000), fontSize: 1e9 }),
      ) as [ShapeElement, LineElement, TextElement];
      expect(shape).toMatchObject({ x: 1_000_000, width: 1_000_000 });
      expect(line.width).toBe(1_000_000);
      expect(text.text).toHaveLength(10_000);
      expect(text.fontSize).toBe(200);
    });
  });

  it('converts the old welcome drawing into labelled notes and two arrows', () => {
    const { elements } = convertLegacyScene(welcomeScene as unknown as LegacyCanvasScene);
    expect(elements.map((element) => [element.type, element.fill, 'label' in element ? element.label : ''])).toEqual([
      ['text', 'none', ''],
      ['rectangle', 'yellow', 'Rough idea'],
      ['arrow', 'none', ''],
      ['rectangle', 'blue', 'Quick sketch'],
      ['arrow', 'none', ''],
      ['rectangle', 'green', 'Drag it onto\nthe page'],
    ]);
  });

  // The API tests check that this same file passes the schema drawings are saved with.
  it('produces the shared example for a scene with every old element type', () => {
    expect(convertLegacyScene(everyLegacyType as unknown as LegacyCanvasScene)).toEqual(convertedScene);
  });
});
