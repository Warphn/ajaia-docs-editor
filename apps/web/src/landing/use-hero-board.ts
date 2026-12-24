import { useMemo, useRef, useState } from 'react';
import type { DrawingElement } from '../drawing/model/types';
import { arrangeBoard, dropOnBoard, dropOnPage, type HeroBoard } from './hero-board';
import { HERO_SKETCH } from './hero-sketch';

const STARTING_BOARD: HeroBoard = { elements: HERO_SKETCH, pageIds: new Set() };

/** The board of the landing page: kept in memory, with its own undo. Nothing is sent anywhere. */
export function useHeroBoard() {
  const [board, setBoard] = useState(STARTING_BOARD);
  const boardRef = useRef(board);
  const pastRef = useRef<HeroBoard[]>([]);
  const futureRef = useRef<HeroBoard[]>([]);

  const actions = useMemo(() => {
    function show(next: HeroBoard) {
      boardRef.current = next;
      setBoard(next);
    }
    function change(next: HeroBoard) {
      pastRef.current.push(boardRef.current);
      futureRef.current = [];
      show(next);
    }
    function travel(from: HeroBoard[], to: HeroBoard[]) {
      const target = from.pop();
      if (target) {
        to.push(boardRef.current);
        show(target);
      }
    }
    return {
      getElements: () => boardRef.current.elements,
      commit: (elements: readonly DrawingElement[]) => change(arrangeBoard(elements, boardRef.current.pageIds)),
      drop: (movedElements: readonly DrawingElement[], isOverPage: boolean) =>
        change((isOverPage ? dropOnPage : dropOnBoard)(boardRef.current, movedElements)),
      undo: () => travel(pastRef.current, futureRef.current),
      redo: () => travel(futureRef.current, pastRef.current),
      startOver: () => change(STARTING_BOARD),
    };
  }, []);

  return { board, isUntouched: board === STARTING_BOARD, ...actions };
}
