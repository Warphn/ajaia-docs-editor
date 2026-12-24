import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { AccountMenu } from './AccountMenu';

describe('AccountMenu', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/documents']}>
          <Routes>
            <Route path="/documents" element={<AccountMenu user={{ id: 'alice', name: 'Alice Martins', email: 'alice@example.com' }} />} />
            <Route path="/login" element={<p>Sign-in page</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Account: Alice Martins' }));
  });

  it('says who is signed in', () => {
    expect(screen.getByRole('menu').textContent).toContain('alice@example.com');
  });

  it('changes the theme and offers the way back', () => {
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dark mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Light mode' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('signs out and goes to the sign-in page', async () => {
    const logout = vi.spyOn(api, 'logout').mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByText('Sign-in page')).toBeTruthy();
    expect(logout).toHaveBeenCalled();
  });

  it('closes on a press outside', () => {
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
