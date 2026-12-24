import { useEffect, useState } from 'react';
import { DiagramPreview } from '../editor/mermaid/DiagramPreview';
import { useMermaidSvg } from '../editor/mermaid/use-mermaid-svg';
import { useMediaQuery } from '../hooks/use-media-query';

const LATEST_START_MILLISECONDS = 3000;
/** On phones the thumbnails are too small to tell a diagram from its text. */
const LARGE_THUMBNAILS_QUERY = '(min-width: 640px)';

/** True once the browser has nothing more urgent to do. */
function useIsIdle(): boolean {
  const [isIdle, setIsIdle] = useState(false);
  useEffect(() => {
    // Safari does not have it.
    if (!window.requestIdleCallback) {
      const timer = window.setTimeout(() => setIsIdle(true), 500);
      return () => window.clearTimeout(timer);
    }
    const request = window.requestIdleCallback(() => setIsIdle(true), { timeout: LATEST_START_MILLISECONDS });
    return () => window.cancelIdleCallback(request);
  }, []);
  return isIdle;
}

function RenderedDiagram({ source }: { source: string }) {
  const { svg } = useMermaidSvg(source);
  return svg ? <DiagramPreview svg={svg} error={undefined} isRendering={false} /> : <DiagramSource source={source} />;
}

function DiagramSource({ source }: { source: string }) {
  return <span className="block w-full whitespace-pre font-mono text-sm text-ink-muted">{source}</span>;
}

/**
 * A diagram in a thumbnail: its text first, then the picture. The diagram library is heavy, so the
 * list never waits for it and phones do without; once loaded, opening the document is faster.
 */
export function PreviewDiagram({ source }: { source: string }) {
  const isIdle = useIsIdle();
  const isLarge = useMediaQuery(LARGE_THUMBNAILS_QUERY);
  return (
    <div className="flex justify-center rounded-lg border border-line p-4">
      {isIdle && isLarge ? <RenderedDiagram source={source} /> : <DiagramSource source={source} />}
    </div>
  );
}
