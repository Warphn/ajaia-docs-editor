import { createContext, useContext, useSyncExternalStore } from 'react';
import { DEFAULT_STYLE } from './model/create-element';
import type { DrawingStyle, FigureType } from './model/types';

export const DRAWING_TOOLS = [
  'select',
  'hand',
  'rectangle',
  'diamond',
  'ellipse',
  'arrow',
  'line',
  'pencil',
  'text',
  'eraser',
] as const;
export type BasicDrawingTool = (typeof DRAWING_TOOLS)[number];
/** Figures are picked in the library instead of having a button and a shortcut each. */
export type DrawingTool = BasicDrawingTool | FigureType;

export const TOOL_SHORTCUTS: Record<BasicDrawingTool, string> = {
  select: 'V',
  hand: 'H',
  rectangle: 'R',
  diamond: 'D',
  ellipse: 'O',
  arrow: 'A',
  line: 'L',
  pencil: 'P',
  text: 'T',
  eraser: 'E',
};

export function toolForKey(key: string): BasicDrawingTool | undefined {
  return DRAWING_TOOLS.find((tool) => TOOL_SHORTCUTS[tool] === key.toUpperCase());
}

export interface DrawingToolsState {
  tool: DrawingTool;
  /** Style of the next element drawn. */
  style: DrawingStyle;
  /** Style of the selected elements, while there is a selection. */
  selectionStyle: DrawingStyle | null;
  /** Whether the font means something for the selection. */
  doesSelectionHoldText: boolean;
  /** Surface (canvas or document block) that holds the current selection. */
  selectionOwner: string | null;
}

type StyleListener = (change: Partial<DrawingStyle>) => void;
/** Where a pointer is and which one it is; a React or a browser event. */
export type PointerPress = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>;
type FigureDragListener = (figure: FigureType, press: PointerPress) => void;

/** Active tool and style, shared by the toolbar, the canvas and the drawings inside the document. */
export function createDrawingTools() {
  let state: DrawingToolsState = {
    tool: 'select',
    style: DEFAULT_STYLE,
    selectionStyle: null,
    doesSelectionHoldText: false,
    selectionOwner: null,
  };
  const listeners = new Set<() => void>();
  const styleListeners = new Set<StyleListener>();
  const figureDragListeners = new Set<FigureDragListener>();

  function setState(change: Partial<DrawingToolsState>) {
    state = { ...state, ...change };
    listeners.forEach((notify) => notify());
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    selectTool(tool: DrawingTool) {
      if (tool !== state.tool) {
        setState({ tool });
      }
    },
    /** Picked by the user: also restyles the selection of whichever surface owns it. */
    applyStyle(change: Partial<DrawingStyle>) {
      setState({
        style: { ...state.style, ...change },
        selectionStyle: state.selectionStyle && { ...state.selectionStyle, ...change },
      });
      styleListeners.forEach((notify) => notify(change));
    },
    onStyleApplied(listener: StyleListener) {
      styleListeners.add(listener);
      return () => void styleListeners.delete(listener);
    },
    /** A surface selected something: the toolbar shows that style, and other surfaces deselect. */
    claimSelection(owner: string, selectionStyle: DrawingStyle, doesSelectionHoldText: boolean) {
      setState({ selectionOwner: owner, selectionStyle, doesSelectionHoldText });
    },
    releaseSelection(owner: string) {
      if (state.selectionOwner === owner) {
        setState({ selectionOwner: null, selectionStyle: null, doesSelectionHoldText: false });
      }
    },
    /** A figure is being dragged out of the library: the canvas follows the pointer from here. */
    startFigureDrag(figure: FigureType, press: PointerPress) {
      figureDragListeners.forEach((notify) => notify(figure, press));
    },
    onFigureDragStarted(listener: FigureDragListener) {
      figureDragListeners.add(listener);
      return () => void figureDragListeners.delete(listener);
    },
  };
}

export type DrawingTools = ReturnType<typeof createDrawingTools>;

export const DrawingToolsContext = createContext<DrawingTools | null>(null);

export function useDrawingToolsState(tools: DrawingTools): DrawingToolsState {
  return useSyncExternalStore(tools.subscribe, tools.getState);
}

/** Null where drawing is not available (small screens show documents without the canvas). */
export function useOptionalDrawingTools(): DrawingTools | null {
  return useContext(DrawingToolsContext);
}
