import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createDrawingTools } from './drawing-tools';
import { FigureLibrary } from './FigureLibrary';
import { FIGURE_GROUPS } from './model/figures';
import { FIGURE_TYPES } from './model/types';

async function openLibrary() {
  const tools = createDrawingTools();
  render(<FigureLibrary tools={tools} />);
  await userEvent.click(screen.getByRole('button', { name: 'Figure library' }));
  return tools;
}

describe('FigureLibrary', () => {
  it('offers every figure once', () => {
    const offeredFigures = FIGURE_GROUPS.flatMap(({ figures }) => figures);
    expect([...offeredFigures].sort()).toEqual([...FIGURE_TYPES].sort());
  });

  it('turns the clicked figure into the active tool and closes', async () => {
    const tools = await openLibrary();
    await userEvent.click(screen.getByRole('button', { name: 'Database' }));
    expect(tools.getState().tool).toBe('database');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('hands a dragged figure over to the canvas', async () => {
    const tools = await openLibrary();
    const onFigureDragStarted = vi.fn();
    tools.onFigureDragStarted(onFigureDragStarted);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Queue' }), { button: 0 });
    expect(onFigureDragStarted).toHaveBeenCalledExactlyOnceWith('queue', expect.anything());
    fireEvent.pointerUp(window);
  });

  it('closes with Escape', async () => {
    await openLibrary();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
