import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import type { DocumentDetail, DocumentSummary } from '../api/types';
import { DocumentsPage } from './DocumentsPage';

const alice = { id: 'alice', name: 'Alice Martins', email: 'alice@example.com' };
const bob = { id: 'bob', name: 'Bob Chen', email: 'bob@example.com' };
const platform = { id: 'platform', name: 'Platform', members: [alice, bob] };

function documentCalled(title: string, overrides: Partial<DocumentSummary> = {}): DocumentSummary {
  return { id: title, title, access: 'owner', owner: alice, teamId: null, updatedAt: new Date().toISOString(), ...overrides };
}

function openPage(address = '/documents') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/documents/:documentId" element={<p>One document</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('DocumentsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // Nothing is ever close to the screen, so no preview is asked for.
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    vi.spyOn(api, 'getCurrentUser').mockResolvedValue({ user: alice });
    vi.spyOn(api, 'listDocuments').mockResolvedValue({
      owned: [documentCalled('Launch plan'), documentCalled('Incident review', { teamId: 'platform' })],
      sharedWithMe: [documentCalled('RFC: Webhooks', { access: 'viewer', owner: bob })],
    });
    vi.spyOn(api, 'listTeams').mockResolvedValue({ teams: [platform] });
    vi.spyOn(api, 'listTeamDocuments').mockResolvedValue({ documents: [documentCalled('Team charter', { teamId: 'platform' })] });
    vi.spyOn(api, 'listTemplates').mockResolvedValue({
      templates: [{ id: 'feature-spec', name: 'Feature spec', description: 'Plan a feature', audience: 'Product', contentHtml: '<h1>Spec</h1>' }],
    });
  });

  it('opens on the documents of the person', async () => {
    openPage();
    expect(await screen.findByRole('link', { name: /Launch plan/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /RFC: Webhooks/ })).toBeNull();
    expect(screen.getByRole('link', { name: /My documents/ }).getAttribute('aria-current')).toBe('page');
  });

  it('goes to the documents shared by others, with their access and no way to delete them', async () => {
    openPage();
    fireEvent.click(await screen.findByRole('link', { name: /Shared with me/ }));
    expect((await screen.findByRole('link', { name: /RFC: Webhooks/ })).textContent).toContain('View only');
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull();
  });

  it('filters by title and says when nothing matches', async () => {
    openPage();
    const search = await screen.findByRole('searchbox', { name: 'Search titles' });
    fireEvent.change(search, { target: { value: 'incident' } });
    expect(screen.queryByRole('link', { name: /Launch plan/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Incident review/ })).toBeTruthy();
    fireEvent.change(search, { target: { value: 'invoice' } });
    expect(screen.getByText('No title here has “invoice”.')).toBeTruthy();
  });

  it('goes to the search with "/", except while typing', async () => {
    openPage();
    const search = await screen.findByRole('searchbox');
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(search);
    expect(fireEvent.keyDown(search, { key: '/' })).toBe(true);
  });

  it('creates from a template in the team that is open', async () => {
    const createDocument = vi.spyOn(api, 'createDocument').mockResolvedValue({ ...documentCalled('New'), id: '42' } as DocumentDetail);
    openPage('/documents?team=platform');
    await screen.findByRole('link', { name: /Team charter/ });
    fireEvent.click(await screen.findByRole('button', { name: /Feature spec/ }));
    expect(await screen.findByText('One document')).toBeTruthy();
    expect(createDocument.mock.calls[0]![0]).toEqual({ teamId: 'platform', templateId: 'feature-spec' });
  });

  it('asks before deleting', async () => {
    const deleteDocument = vi.spyOn(api, 'deleteDocument').mockResolvedValue(undefined);
    openPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Launch plan' }));
    expect(deleteDocument).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete', hidden: true }));
    await waitFor(() => expect(deleteDocument.mock.calls[0]![0]).toBe('Launch plan'));
  });
});
