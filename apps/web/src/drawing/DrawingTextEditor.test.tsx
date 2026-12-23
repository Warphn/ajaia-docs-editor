import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DrawingTextEditor } from './DrawingTextEditor';
import { shape } from './model/test-elements';

function openTextBox() {
  const onFinish = vi.fn();
  const view = render(
    <StrictMode>
      <DrawingTextEditor element={shape('box')} onFinish={onFinish} />
    </StrictMode>,
  );
  return { ...view, onFinish, textBox: screen.getByRole('textbox') as HTMLTextAreaElement };
}

describe('DrawingTextEditor', () => {
  it('stays open after mounting, also under StrictMode', async () => {
    const { onFinish } = openTextBox();
    await Promise.resolve();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('hands over the text when it is removed while typing', async () => {
    const { onFinish, textBox, unmount } = openTextBox();
    await userEvent.type(textBox, 'Client');
    unmount();
    await Promise.resolve();
    expect(onFinish).toHaveBeenCalledExactlyOnceWith('Client');
  });

  it('hands over the text before the browser goes back to another page', async () => {
    const { onFinish, textBox } = openTextBox();
    await userEvent.type(textBox, 'Client');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(onFinish).toHaveBeenCalledExactlyOnceWith('Client');
  });

  it('does not accept more text than the API does', () => {
    expect(openTextBox().textBox.maxLength).toBe(10_000);
  });
});
