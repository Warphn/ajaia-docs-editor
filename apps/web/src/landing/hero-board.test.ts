import { describe, expect, it } from 'vitest';
import { centerOf, combinedBounds, containsBounds, elementBounds } from '../drawing/model/geometry';
import { layoutLabel } from '../drawing/model/text-layout';
import { translateElements } from '../drawing/model/transform';
import { isShape, type DrawingElement } from '../drawing/model/types';
import { changeBoard, createHeroBoard, drawingSpace, dropOnBoard, dropOnPage, SHEET, type HeroBoard } from './hero-board';
import { HERO_SKETCH } from './hero-sketch';

const startingBoard = createHeroBoard(HERO_SKETCH);
const pick = ({ elements }: HeroBoard, id: string) => elements.find((element) => element.id === id)!;
const pageDrawing = ({ elements, pageIds }: HeroBoard) => elements.filter(({ id }) => pageIds.has(id));
const labelLines = ({ elements }: HeroBoard) => elements.filter(isShape).map((element) => layoutLabel(element).lines);
/** Drags one element so that its center ends at this point. */
const moved = (board: HeroBoard, id: string, x: number, y: number) => {
  const element = pick(board, id);
  const center = centerOf(elementBounds(element));
  return translateElements([element], x - center.x, y - center.y);
};

describe('hero board', () => {
  it('starts with everything outside the page', () => {
    expect(changeBoard(startingBoard, HERO_SKETCH)).toEqual(startingBoard);
    expect(drawingSpace(startingBoard)).toBe(0);
  });

  it('puts a dropped sketch inside the page and keeps its arrows attached', () => {
    const board = dropOnPage(startingBoard, translateElements(HERO_SKETCH, 500, -100));
    const bounds = combinedBounds(pageDrawing(board))!;
    expect(board.pageIds.size).toBe(HERO_SKETCH.length);
    expect(containsBounds(SHEET, bounds)).toBe(true);
    expect(drawingSpace(board)).toBeGreaterThan(bounds.height);
    expect(pick(board, 'hero-sends')).toMatchObject({ startId: 'hero-checkout', endId: 'hero-orders' });
  });

  it('leaves the arrows on the board, released, when only one shape goes to the page', () => {
    const board = dropOnPage(startingBoard, translateElements([pick(startingBoard, 'hero-orders')], 600, 0));
    expect([...board.pageIds]).toEqual(['hero-orders']);
    expect(pick(board, 'hero-sends')).toMatchObject({ x: 138, startId: 'hero-checkout', endId: null });
  });

  it('brings a second shape next to the drawing instead of opening a hole in the text', () => {
    const first = dropOnPage(startingBoard, translateElements([pick(startingBoard, 'hero-orders')], 600, 0));
    const second = dropOnPage(first, translateElements([pick(first, 'hero-payments')], 500, 300));
    const [orders, payments] = [pick(second, 'hero-orders'), pick(second, 'hero-payments')];
    expect(payments.y - (orders.y + orders.height)).toBeLessThanOrEqual(40);
  });

  it('gives a shape back to the board without pulling the arrows out of the page', () => {
    const onPage = dropOnPage(startingBoard, translateElements(HERO_SKETCH, 500, -100));
    const board = dropOnBoard(onPage, [{ ...pick(onPage, 'hero-orders'), x: 100, y: 560 }]);
    expect([...board.pageIds]).toEqual(['hero-checkout', 'hero-sends', 'hero-stores', 'hero-payments']);
    expect(pick(board, 'hero-stores')).toMatchObject({ startId: null, endId: 'hero-payments' });
    expect(pick(board, 'hero-orders')).toMatchObject({ x: 100, y: 560 });
  });

  it('moves the arrows along with a shape that stays on the same side', () => {
    const board = dropOnBoard(startingBoard, translateElements([pick(startingBoard, 'hero-payments')], 0, 80));
    expect(pick(board, 'hero-stores').height).toBeGreaterThan(10);
    expect(pick(board, 'hero-stores')).toMatchObject({ startId: 'hero-orders', endId: 'hero-payments' });
  });

  it('shrinks a drawing that is wider than the page', () => {
    const wide = [{ ...HERO_SKETCH[0]!, x: 0, y: 100, width: 900, height: 200 }] as DrawingElement[];
    const board = dropOnPage(createHeroBoard(wide), wide);
    expect(containsBounds(SHEET, combinedBounds(board.elements)!)).toBe(true);
  });

  it('makes labels smaller with their shapes, without breaking words', () => {
    const wide = [...HERO_SKETCH, ...translateElements([{ ...HERO_SKETCH[0]!, id: 'far' }], 700, 0)];
    const board = dropOnPage(createHeroBoard(wide), translateElements(wide, 300, -100));
    expect(containsBounds(SHEET, combinedBounds(board.elements)!)).toBe(true);
    expect(labelLines(board)).toEqual([['Checkout'], ['orders'], ['Payments'], ['Checkout']]);
  });

  it('keeps every size when shapes are pulled to the edge of the page, again and again', () => {
    let board = dropOnPage(startingBoard, translateElements(HERO_SKETCH, 660, -200));
    for (let round = 0; round < 3; round += 1) {
      board = dropOnPage(board, moved(board, 'hero-payments', 1150, 260));
    }
    expect(containsBounds(SHEET, combinedBounds(pageDrawing(board))!)).toBe(true);
    for (const element of HERO_SKETCH.filter(isShape)) {
      expect(pick(board, element.id)).toMatchObject({ width: element.width, height: element.height, fontSize: 18 });
    }
  });

  it('leaves what is on the page in its place when another shape arrives beside it', () => {
    const first = dropOnPage(startingBoard, moved(startingBoard, 'hero-checkout', 750, 330));
    const second = dropOnPage(first, moved(first, 'hero-orders', 920, 330));
    expect(centerOf(pick(first, 'hero-checkout')).x).toBeCloseTo(750, 0);
    expect(centerOf(pick(second, 'hero-checkout')).x).toBeCloseTo(750, 0);
    expect(centerOf(pick(second, 'hero-orders')).x).toBeCloseTo(920, 0);
  });

  it('brings the arrow once both of its shapes are on the page', () => {
    const first = dropOnPage(startingBoard, moved(startingBoard, 'hero-checkout', 750, 330));
    const second = dropOnPage(first, moved(first, 'hero-orders', 920, 330));
    expect([...second.pageIds].sort()).toEqual(['hero-checkout', 'hero-orders', 'hero-sends']);
    expect(pick(second, 'hero-sends')).toMatchObject({ startId: 'hero-checkout', endId: 'hero-orders' });
    const third = dropOnPage(second, moved(second, 'hero-payments', 1070, 330));
    expect(third.pageIds.size).toBe(HERO_SKETCH.length);
    expect(pick(third, 'hero-stores')).toMatchObject({ startId: 'hero-orders', endId: 'hero-payments' });
  });

  it('attaches the arrow again when its shape leaves the page and returns', () => {
    const onPage = dropOnPage(startingBoard, translateElements(HERO_SKETCH, 660, -200));
    const without = dropOnBoard(onPage, moved(onPage, 'hero-payments', 300, 600));
    expect(pick(without, 'hero-stores')).toMatchObject({ endId: null });
    const returned = dropOnPage(without, moved(without, 'hero-payments', 1070, 300));
    expect(pick(returned, 'hero-stores')).toMatchObject({ startId: 'hero-orders', endId: 'hero-payments' });
  });

  it('leaves a loose arrow alone after someone moves it by itself', () => {
    const first = dropOnPage(startingBoard, moved(startingBoard, 'hero-checkout', 750, 330));
    const loose = { ...pick(first, 'hero-sends'), startId: null, endId: null } as DrawingElement;
    const apart = dropOnBoard(first, translateElements([loose], 100, 60));
    const second = dropOnPage(apart, moved(apart, 'hero-orders', 920, 330));
    expect(second.pageIds.has('hero-sends')).toBe(false);
    expect(pick(second, 'hero-sends')).toMatchObject({ x: 238, startId: null, endId: null });
  });

  it('does not move anything when nothing changed', () => {
    const board = dropOnPage(startingBoard, translateElements(HERO_SKETCH, 500, -100));
    expect(changeBoard(board, board.elements).elements).toEqual(board.elements);
  });
});
