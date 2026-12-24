import { useState } from 'react';
import { DiagramPreview } from '../editor/mermaid/DiagramPreview';
import { useMermaidSvg } from '../editor/mermaid/use-mermaid-svg';
import { useIsClose } from '../hooks/use-is-close';

const STARTING_SOURCE = [
  'flowchart LR',
  '  shop[Checkout] --> queue[(Orders)]',
  '  queue --> worker[Worker]',
  '  worker -- charge --> bank[Bank]',
  '  worker -- retry --> queue',
].join('\n');

function LiveDiagram({ source }: { source: string }) {
  return <DiagramPreview {...useMermaidSvg(source, 250)} />;
}

export function DiagramFromText() {
  const [source, setSource] = useState(STARTING_SOURCE);
  // The diagram library is heavy, so it is only loaded when this part of the page gets close.
  const { ref, isClose } = useIsClose();
  return (
    <div ref={ref} className="overflow-hidden rounded-lg border border-line">
      <textarea
        aria-label="Diagram source"
        value={source}
        spellCheck={false}
        rows={5}
        wrap="off"
        onChange={(event) => setSource(event.target.value)}
        className="block w-full resize-none overflow-x-auto bg-code-background p-5 font-mono text-[13px] leading-6 text-code-text outline-offset-[-2px]"
      />
      <div className="always-light flex min-h-56 items-center justify-center bg-sheet p-5">{isClose && <LiveDiagram source={source} />}</div>
    </div>
  );
}
