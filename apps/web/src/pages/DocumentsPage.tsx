import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { DocumentSummary, Team } from '../api/types';
import { AppHeader } from '../components/AppHeader';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CreateTeamDialog, TeamMembersDialog } from '../components/TeamDialogs';
import { DocumentCard } from '../documents/DocumentCard';
import { matchesTitle } from '../documents/matches-title';
import { StartRow } from '../documents/StartRow';
import { TitleSearch } from '../documents/TitleSearch';
import { WorkspaceNav } from '../documents/WorkspaceNav';
import { useCreateDocument, useDeleteDocument, useDocumentList, useImportDocument } from '../hooks/use-documents';
import { useTeamDocuments, useTeams } from '../hooks/use-teams';

const TAB_TITLES = { mine: 'My documents', shared: 'Shared with me' } as const;

type DocumentTab = keyof typeof TAB_TITLES;

export function DocumentsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab: DocumentTab = searchParams.get('tab') === 'shared' ? 'shared' : 'mine';

  const teams = useTeams();
  const teamList = teams.data ?? [];
  // The selected workspace lives in the URL (?team=<id>), so it survives reloads and can be linked.
  const selectedTeam = teamList.find((team) => team.id === searchParams.get('team')) ?? null;
  const teamNamesById = new Map(teamList.map((team) => [team.id, team.name]));

  const [search, setSearch] = useState('');
  const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);
  const [isMembersDialogOpen, setIsMembersDialogOpen] = useState(false);
  const [documentPendingDeletion, setDocumentPendingDeletion] = useState<DocumentSummary | null>(null);
  const documentList = useDocumentList();
  const teamDocuments = useTeamDocuments(selectedTeam?.id ?? null);
  const createDocument = useCreateDocument();
  const importDocument = useImportDocument();
  const deleteDocument = useDeleteDocument();

  const openDocument = (documentId: string) => navigate(`/documents/${documentId}`);
  const openTeam = (team: Team) => navigate(`/documents?team=${team.id}`);
  // New, template and imported documents land in the selected team.
  const teamScope = selectedTeam ? { teamId: selectedTeam.id } : {};
  // Delete errors are shown inside the confirmation dialog instead.
  const actionError = createDocument.error ?? importDocument.error;

  const ownedDocuments = documentList.data?.owned ?? [];
  const sharedDocuments = documentList.data?.sharedWithMe ?? [];
  const visibleQuery = selectedTeam ? teamDocuments : documentList;
  const workspaceDocuments = selectedTeam
    ? (teamDocuments.data ?? [])
    : activeTab === 'mine'
      ? ownedDocuments
      : sharedDocuments;
  const visibleDocuments = workspaceDocuments.filter(({ title }) => matchesTitle(title, search));

  function requestDelete(document: DocumentSummary) {
    deleteDocument.reset();
    setDocumentPendingDeletion(document);
  }

  function confirmDelete() {
    if (!documentPendingDeletion) {
      return;
    }
    deleteDocument.mutate(documentPendingDeletion.id, { onSuccess: () => setDocumentPendingDeletion(null) });
  }

  return (
    <div className="min-h-screen bg-sheet">
      <AppHeader />
      <div className="documents-layout">
        <WorkspaceNav
          teams={teamList}
          current={selectedTeam?.id ?? activeTab}
          ownedCount={documentList.data?.owned.length}
          sharedCount={documentList.data?.sharedWithMe.length}
          onCreateTeam={() => setIsCreateTeamOpen(true)}
        />

        <main className="w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
          <StartRow
            isBusy={createDocument.isPending || importDocument.isPending}
            onStart={(templateId) =>
              createDocument.mutate(
                { ...teamScope, ...(templateId && { templateId }) },
                { onSuccess: (document) => openDocument(document.id) },
              )
            }
            onImport={(file) =>
              importDocument.mutate({ file, ...teamScope }, { onSuccess: (document) => openDocument(document.id) })
            }
          />
          {importDocument.isPending && (
            <p role="status" className="mt-4 text-sm text-ink-muted">
              Importing file…
            </p>
          )}
          {actionError && (
            <p role="alert" className="mt-4 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
              {actionError.message}
            </p>
          )}

          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="page-title min-w-0 truncate">{selectedTeam?.name ?? TAB_TITLES[activeTab]}</h1>
              {selectedTeam && <TeamMembersButton team={selectedTeam} onOpen={() => setIsMembersDialogOpen(true)} />}
            </div>
            {workspaceDocuments.length > 0 && <TitleSearch value={search} onChange={setSearch} />}
          </div>
          {selectedTeam && (
            <p className="mt-1 text-sm text-ink-muted">Everyone in this team can open and edit these documents.</p>
          )}

          <div className="mt-6">
            {visibleQuery.isPending && <p className="py-10 text-center text-sm text-ink-muted">Loading documents…</p>}
            {visibleQuery.isError && (
              <div className="py-10 text-center text-sm">
                <p className="text-danger">{visibleQuery.error.message}</p>
                <Button variant="secondary" className="mt-3" onClick={() => void visibleQuery.refetch()}>
                  Try again
                </Button>
              </div>
            )}
            {visibleQuery.isSuccess && workspaceDocuments.length === 0 && (
              <EmptyState view={selectedTeam ? 'team' : activeTab} />
            )}
            {workspaceDocuments.length > 0 && visibleDocuments.length === 0 && (
              <p role="status" className="py-10 text-center text-sm text-ink-muted">
                No title here has “{search.trim()}”.
              </p>
            )}
            {visibleDocuments.length > 0 && (
              <ul className="document-grid">
                {visibleDocuments.map((document) => (
                  <DocumentCard
                    key={document.id}
                    document={document}
                    isTeamView={selectedTeam !== null}
                    // In the personal list, owned team documents are labelled with their team.
                    teamName={selectedTeam || !document.teamId ? undefined : teamNamesById.get(document.teamId)}
                    onDelete={document.access === 'owner' ? () => requestDelete(document) : undefined}
                  />
                ))}
              </ul>
            )}
          </div>
        </main>
      </div>

      <CreateTeamDialog
        isOpen={isCreateTeamOpen}
        onClose={() => setIsCreateTeamOpen(false)}
        onCreated={(team) => {
          setIsCreateTeamOpen(false);
          openTeam(team);
        }}
      />
      <ConfirmDialog
        isOpen={documentPendingDeletion !== null}
        title="Delete document?"
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        isPending={deleteDocument.isPending}
        errorMessage={deleteDocument.error?.message}
        onConfirm={confirmDelete}
        onCancel={() => setDocumentPendingDeletion(null)}
      >
        <p>
          <span className="font-medium text-ink">“{documentPendingDeletion?.title}”</span> will be permanently
          deleted. Everyone it is shared with will lose access too. This cannot be undone.
        </p>
      </ConfirmDialog>
      {selectedTeam && (
        <TeamMembersDialog
          team={selectedTeam}
          isOpen={isMembersDialogOpen}
          onClose={() => setIsMembersDialogOpen(false)}
        />
      )}
    </div>
  );
}

function TeamMembersButton({ team, onOpen }: { team: Team; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex items-center gap-2 rounded-md px-1 py-1 text-sm text-ink-muted hover:text-ink"
    >
      <span className="flex -space-x-1.5">
        {team.members.slice(0, 5).map((member) => (
          <Avatar key={member.id} name={member.name} size="sm" />
        ))}
      </span>
      {team.members.length} {team.members.length === 1 ? 'member' : 'members'}
      <UserPlus size={15} aria-hidden="true" />
    </button>
  );
}

function EmptyState({ view }: { view: DocumentTab | 'team' }) {
  const messages = {
    mine: { title: 'No documents yet', hint: 'Start with a blank sheet or a template above, or import a file.' },
    shared: {
      title: 'Nothing shared with you yet',
      hint: 'When a teammate shares a document with you, it shows up here.',
    },
    team: {
      title: 'No team documents yet',
      hint: 'Documents you create, import or start from a template here are editable by the whole team.',
    },
  } as const;
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-6 py-14 text-center">
      <p className="font-medium">{messages[view].title}</p>
      <p className="mt-1 text-sm text-ink-muted">{messages[view].hint}</p>
    </div>
  );
}
