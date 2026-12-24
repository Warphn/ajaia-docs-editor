import { createElement, Fragment, useMemo, type ReactNode } from 'react';
import { parseDrawingElements } from '../drawing/model/parse-elements';
import { StaticDrawing } from '../drawing/StaticDrawing';
import { PreviewDiagram } from './PreviewDiagram';

/** Tags shown as they are. Anything else only contributes its text. */
const PLAIN_TAGS = new Set([
  'p', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'strong', 'em', 'u', 's', 'br', 'hr',
]);
const TAGS_WITHOUT_CONTENT = new Set(['br', 'hr']);

function renderChildren(node: Node): ReactNode[] {
  return Array.from(node.childNodes, (child, childIndex) => <Fragment key={childIndex}>{renderNode(child)}</Fragment>);
}

function renderBlockWrapper(element: Element): ReactNode {
  if (element.getAttribute('data-type') === 'drawing') {
    return (
      <div className="drawing-block">
        <StaticDrawing elements={parseDrawingElements(element.getAttribute('data-drawing'))} />
      </div>
    );
  }
  if (element.getAttribute('data-type') === 'mermaid') {
    return <PreviewDiagram source={element.getAttribute('data-source') ?? ''} />;
  }
  return renderChildren(element);
}

function renderNode(node: Node): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (!(node instanceof Element)) {
    return null;
  }
  const tagName = node.tagName.toLowerCase();
  if (tagName === 'div') {
    return renderBlockWrapper(node);
  }
  if (tagName === 'img') {
    const source = node.getAttribute('src') ?? '';
    return source.startsWith('data:image/') ? <img src={source} alt="" className="document-image" /> : null;
  }
  if (tagName === 'a') {
    // The whole thumbnail is a link already.
    return <span className="text-primary underline">{renderChildren(node)}</span>;
  }
  if (!PLAIN_TAGS.has(tagName)) {
    return renderChildren(node);
  }
  return TAGS_WITHOUT_CONTENT.has(tagName) ? createElement(tagName) : createElement(tagName, null, renderChildren(node));
}

/**
 * Stored HTML as React elements. The editor would show the same, but it is the heaviest part of the
 * app, and a thumbnail only needs these few tags.
 */
export function PreviewContent({ html }: { html: string }) {
  return useMemo(() => renderChildren(new DOMParser().parseFromString(html, 'text/html').body), [html]);
}
