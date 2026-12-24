import type { CSSProperties } from 'react';
import { ElementView } from '../drawing/ElementView';
import type { Bounds, DrawingElement } from '../drawing/model/types';
import { PreviewContent } from './PreviewContent';

interface CanvasMiniatureProps {
  html: string;
  canvasElements?: readonly DrawingElement[];
  /** Part of the canvas to show, measured from the page's top-left corner. */
  frame: Bounds;
}

/** The page and the drawings around it, seen from afar. Decorative: the title next to it names the document. */
export function CanvasMiniature({ html, canvasElements = [], frame }: CanvasMiniatureProps) {
  const style = { width: frame.width, height: frame.height, '--natural-width': frame.width } as CSSProperties;
  return (
    <div aria-hidden="true" className="miniature-world scaled-to-fit" style={style}>
      <div style={{ transform: `translate(${-frame.x}px, ${-frame.y}px)` }}>
        <div className="document-sheet document-content miniature-sheet">
          <PreviewContent html={html} />
        </div>
        <svg className="drawing-layer">
          {canvasElements.map((element) => (
            <ElementView key={element.id} element={element} />
          ))}
        </svg>
      </div>
    </div>
  );
}
