import { Trash2, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { DocumentSummary } from '../api/types';
import { AccessBadge } from '../components/AccessBadge';
import { Avatar } from '../components/Avatar';
import { formatRelativeTime } from '../lib/format-relative-time';
import { DocumentThumbnail } from './DocumentThumbnail';

interface DocumentCardProps {
  document: DocumentSummary;
  isTeamView: boolean;
  teamName?: string | undefined;
  onDelete?: (() => void) | undefined;
}

export function DocumentCard({ document, isTeamView, teamName, onDelete }: DocumentCardProps) {
  const isOwnedByOther = document.access !== 'owner';
  return (
    <li className="group relative">
      <Link to={`/documents/${document.id}`} className="document-card">
        <DocumentThumbnail document={document} />
        <span className={`min-w-0 flex-1 sm:mt-3 sm:block ${onDelete ? 'pr-9' : ''}`}>
          <span className="line-clamp-2 font-medium">{document.title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            <span>Edited {formatRelativeTime(document.updatedAt)}</span>
            {isOwnedByOther && (
              <span className="inline-flex items-center gap-1.5">
                <Avatar name={document.owner.name} size="sm" />
                {document.owner.name}
              </span>
            )}
            {isOwnedByOther && !isTeamView && <AccessBadge access={document.access} />}
            {teamName && (
              <span className="inline-flex items-center gap-1">
                <Users size={12} aria-hidden="true" />
                {teamName}
              </span>
            )}
          </span>
        </span>
      </Link>
      {onDelete && (
        <button type="button" onClick={onDelete} aria-label={`Delete ${document.title}`} title="Delete" className="document-card-delete">
          <Trash2 size={16} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
