import { memo } from 'react';
import { useDrawingFont } from './drawing-font';
import { fontFamilyOf, fontOf } from './model/fonts';
import { themeColor } from './model/palette';
import { cachedShapePaths, dashPattern, type ShapePath } from './model/shape-paths';
import { placeText } from './model/text-layout';
import { isShape, type DrawingElement, type ShapeElement, type TextElement } from './model/types';

interface ElementViewProps {
  element: DrawingElement;
  /** Shown while the eraser is about to delete the element. */
  isFaded?: boolean;
  /** The text is being edited, so the text box shows it instead. */
  isTextHidden?: boolean;
}

function PathView({ path, element }: { path: ShapePath; element: DrawingElement }) {
  if (path.paint === 'fill') {
    return <path d={path.d} fill={themeColor(element.fill, 'fill')} stroke="none" />;
  }
  if (path.paint === 'solid-stroke') {
    return <path d={path.d} fill={themeColor(element.stroke, 'stroke')} stroke="none" />;
  }
  return (
    <path
      d={path.d}
      fill="none"
      stroke={themeColor(element.stroke, 'stroke')}
      strokeWidth={element.strokeWidth}
      strokeDasharray={dashPattern(element)}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function TextView({ element }: { element: ShapeElement | TextElement }) {
  useDrawingFont(fontOf(element));
  const { lines, anchor, x, firstBaseline, lineHeight } = placeText(element);
  return (
    <text
      fontFamily={fontFamilyOf(element)}
      fontSize={element.fontSize}
      textAnchor={anchor}
      fill={themeColor(element.stroke === 'none' ? 'ink' : element.stroke, 'stroke')}
      // Spaces typed by the author are part of the text.
      style={{ whiteSpace: 'pre' }}
    >
      {lines.map((line, lineIndex) => (
        <tspan key={lineIndex} x={x} y={firstBaseline + lineIndex * lineHeight}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/** Draws one element. Memoized: an edit renders only the elements it changed. */
export const ElementView = memo(function ElementView({ element, isFaded = false, isTextHidden = false }: ElementViewProps) {
  const rotation = element.angle === 0 ? '' : ` rotate(${element.angle} ${element.width / 2} ${element.height / 2})`;
  const hasText = element.type === 'text' || (isShape(element) && element.label !== '');
  return (
    <g
      data-element-id={element.id}
      transform={`translate(${element.x} ${element.y})${rotation}`}
      opacity={isFaded ? 0.3 : undefined}
    >
      {element.type === 'image' && (
        <image href={element.source} width={element.width} height={element.height} preserveAspectRatio="none" />
      )}
      {cachedShapePaths(element).map((path, pathIndex) => (
        <PathView key={pathIndex} path={path} element={element} />
      ))}
      {hasText && !isTextHidden && <TextView element={element as ShapeElement | TextElement} />}
    </g>
  );
});
