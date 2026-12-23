import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { themeColor } from './model/palette';
import { DRAWING_FONT_FAMILY, labelMaxWidth, LINE_HEIGHT_RATIO, MAX_TEXT_LENGTH, measureTextBlock, wrapText } from './model/text-layout';
import type { ShapeElement, TextElement } from './model/types';

/** Room for the caret and for the character being typed. */
const CARET_SPACE = 24;

interface DrawingTextEditorProps {
  element: ShapeElement | TextElement;
  onFinish: (content: string) => void;
}

/** Text box over an element, with the same font and position as the text it edits. */
export function DrawingTextEditor({ element, onFinish }: DrawingTextEditorProps) {
  const isLabel = element.type !== 'text';
  const [content, setContent] = useState(isLabel ? element.label : element.text);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const contentRef = useRef(content);
  contentRef.current = content;
  const isFinishedRef = useRef(false);

  useLayoutEffect(() => {
    const textArea = textAreaRef.current;
    textArea?.focus({ preventScroll: true });
    textArea?.select();
  }, []);

  function finish() {
    // Removing a focused element also fires blur, which would finish twice.
    if (!isFinishedRef.current) {
      isFinishedRef.current = true;
      onFinish(contentRef.current);
    }
  }

  // The surface can close while typing (another block opened, the document left): keep the text.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const isMountedRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // In development, StrictMode runs this cleanup right after mounting and then mounts again.
      queueMicrotask(() => !isMountedRef.current && finishRef.current());
    };
  }, []);

  // Going back with the keyboard or a swipe leaves the page without taking the focus from the text box.
  // Capturing runs this before the router removes the surface the text belongs to.
  useEffect(() => {
    const finishBeforeLeaving = () => finishRef.current();
    window.addEventListener('popstate', finishBeforeLeaving, { capture: true });
    return () => window.removeEventListener('popstate', finishBeforeLeaving, { capture: true });
  }, []);

  const lineHeight = element.fontSize * LINE_HEIGHT_RATIO;
  const labelWidth = isLabel ? labelMaxWidth(element) : 0;
  const labelHeight = isLabel ? wrapText(content, labelWidth, element.fontSize).length * lineHeight : 0;
  const textSize = measureTextBlock(content, element.fontSize);
  const box = isLabel
    ? {
        left: element.x + (element.width - labelWidth) / 2,
        top: element.y + (element.height - labelHeight) / 2,
        width: labelWidth,
        height: labelHeight,
      }
    : { left: element.x, top: element.y, width: textSize.width + CARET_SPACE, height: textSize.height };

  return (
    <textarea
      ref={textAreaRef}
      aria-label={isLabel ? 'Shape label' : 'Drawing text'}
      value={content}
      maxLength={MAX_TEXT_LENGTH}
      onChange={(event) => setContent(event.target.value)}
      onBlur={finish}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
          event.preventDefault();
          // Back to the surface that opened the text box, so shortcuts keep working. Losing focus finishes.
          event.currentTarget.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
          finish();
        }
      }}
      spellCheck={false}
      className="drawing-text-editor"
      style={{
        ...box,
        fontFamily: DRAWING_FONT_FAMILY,
        fontSize: element.fontSize,
        lineHeight: LINE_HEIGHT_RATIO,
        textAlign: isLabel ? 'center' : 'left',
        whiteSpace: isLabel ? 'pre-wrap' : 'pre',
        color: themeColor(element.stroke === 'none' ? 'ink' : element.stroke, 'stroke'),
      }}
    />
  );
}
