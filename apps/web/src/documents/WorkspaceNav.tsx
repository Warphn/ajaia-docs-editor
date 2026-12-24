import { FileText, Plus, Share2, Users, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import type { Team } from '../api/types';

interface WorkspaceNavProps {
  teams: readonly Team[];
  /** `mine`, `shared` or the id of a team. */
  current: string;
  ownedCount: number | undefined;
  sharedCount: number | undefined;
  onCreateTeam: () => void;
}

/** Where documents are: one's own, shared by others, and one place per team. */
export function WorkspaceNav({ teams, current, ownedCount, sharedCount, onCreateTeam }: WorkspaceNavProps) {
  return (
    <nav aria-label="Workspaces" className="workspace-nav">
      <ul>
        <WorkspaceLink to="/documents" icon={FileText} label="My documents" count={ownedCount} isCurrent={current === 'mine'} />
        <WorkspaceLink to="/documents?tab=shared" icon={Share2} label="Shared with me" count={sharedCount} isCurrent={current === 'shared'} />
      </ul>
      <h2 className="workspace-nav-heading">Teams</h2>
      <ul>
        {teams.map((team) => (
          <WorkspaceLink key={team.id} to={`/documents?team=${team.id}`} icon={Users} label={team.name} isCurrent={current === team.id} />
        ))}
        <li>
          <button type="button" onClick={onCreateTeam} className="workspace-link">
            <Plus size={16} aria-hidden="true" />
            New team
          </button>
        </li>
      </ul>
    </nav>
  );
}

function WorkspaceLink(props: { to: string; icon: LucideIcon; label: string; count?: number | undefined; isCurrent: boolean }) {
  const { to, icon: Icon, label, count, isCurrent } = props;
  return (
    <li>
      <Link to={to} aria-current={isCurrent ? 'page' : undefined} className="workspace-link">
        <Icon size={16} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count !== undefined && <span className="text-xs text-ink-muted">{count}</span>}
      </Link>
    </li>
  );
}
