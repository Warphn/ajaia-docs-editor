import { describe, expect, it } from 'vitest';
import { centerOf, combinedBounds, containsBounds } from '../drawing/model/geometry';
import { translateElements } from '../drawing/model/transform';
import type { DrawingElement } from '../drawing/model/types';
import { arrangeBoard, drawingSpace, dropOnBoard, dropOnPage, SHEET, type HeroBoard } from './hero-board';
import { HERO_SKETCH } from './hero-sketch';

const startingBoard: HeroBoard = { elements: HERO_SKETCH, pageIds: new Set() };
const pick = ({ elements }: HeroBoard, id: string) => elements.find((element) => element.id === id)!;
const pageDrawing = ({ elements, pageIds }: HeroBoard) => elements.filter(({ id }) => pageIds.has(id));

describe('hero board', () => {
  it('starts with everything outside the page', () => {
    expect(arrangeBoard(HERO_SKETCH, new Set())).toEqual(startingBoard);
    expect(drawingSpace(startingBoard)).toBe(0);
  });

  it('centers a dropped sketch in the page and keeps its arrows attached', () => {
    const board = dropOnPage(startingBoard, translateElements(HERO_SKETCH, 500, -100));
    const bounds = combinedBounds(pageDrawing(board))!;
    expect(board.pageIds.size).toBe(HERO_SKETCH.length);
    expect(centerOf(bounds).x).toBeCloseTo(SHEET.x + SHEET.width / 2, 0);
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
    const board = dropOnPage({ elements: wide, pageIds: new Set() }, wide);
    expect(containsBounds(SHEET, combinedBounds(board.elements)!)).toBe(true);
  });

  it('does not move anything when nothing changed', () => {
    const board = dropOnPage(startingBoard, translateElements(HERO_SKETCH, 500, -100));
    expect(arrangeBoard(board.elements, board.pageIds).elements).toEqual(board.elements);
  });
});
