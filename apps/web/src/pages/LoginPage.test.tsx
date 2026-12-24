import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../api/client';
import { LoginPage } from './LoginPage';

const alice = { id: 'alice', name: 'Alice Martins', email: 'alice@example.com' };

function openLoginPage(from?: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[{ pathname: '/login', state: from ? { from } : null }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/documents" element={<p>List of documents</p>} />
          <Route path="/documents/:documentId" element={<p>One document</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api, 'getCurrentUser').mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'Sign in first.'));
    vi.spyOn(api, 'getDemoSettings').mockResolvedValue({ resetIntervalHours: 24 });
  });

  it('signs in as a demo person with one click', async () => {
    const login = vi.spyOn(api, 'login').mockResolvedValue({ user: alice });
    openLoginPage();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in as Alice Martins' }));
    expect(await screen.findByText('List of documents')).toBeTruthy();
    expect(login).toHaveBeenCalledWith('alice@example.com', 'demo1234');
  });

  it('goes back to the document that asked for the sign-in', async () => {
    vi.spyOn(api, 'login').mockResolvedValue({ user: alice });
    openLoginPage('/documents/42');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in as Alice Martins' }));
    expect(await screen.findByText('One document')).toBeTruthy();
  });

  it('warns that the examples are restored', async () => {
    openLoginPage();
    expect(await screen.findByText(/restored about every 24 hours/)).toBeTruthy();
  });

  it('shows why an email sign-in failed', async () => {
    vi.spyOn(api, 'login').mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Wrong email or password.'));
    openLoginPage();
    fireEvent.click(screen.getByText('Sign in with email and password'));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong email or password.');
  });
});
