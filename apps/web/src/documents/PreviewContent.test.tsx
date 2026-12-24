import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { shape } from '../drawing/model/test-elements';
import { PreviewContent } from './PreviewContent';

function show(html: string): HTMLElement {
  return render(<PreviewContent html={html} />).container;
}

describe('PreviewContent', () => {
  it('shows the text with its structure', () => {
    const html = '<h1>Plan</h1><p>Ship <strong>today</strong></p><ul><li><p>One</p></li></ul>';
    expect(show(html).innerHTML).toBe(html);
  });

  it('draws the drawings of the document', () => {
    const block = document.createElement('div');
    block.dataset.type = 'drawing';
    block.dataset.drawing = JSON.stringify([shape('queue', { label: 'Orders' })]);
    show(block.outerHTML);
    expect(screen.getByRole('img').textContent).toContain('Orders');
  });

  it('shows the text of a diagram until it is drawn', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    expect(show('<div data-type="mermaid" data-source="A --&gt; B"></div>').textContent).toBe('A --> B');
  });

  it('does not put a link inside the link of the card', () => {
    const container = show('<p><a href="https://example.com">Guide</a></p>');
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toBe('Guide');
  });

  it('ignores tags and attributes it does not know', () => {
    const container = show('<p onclick="alert(1)">Hi<script>alert(2)</script></p><img src="https://example.com/pixel.png">');
    expect(container.querySelector('script, img, [onclick]')).toBeNull();
  });
});
