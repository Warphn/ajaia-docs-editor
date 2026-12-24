import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useCurrentUser } from '../auth/use-current-user';
import { AccountMenu } from './AccountMenu';
import { Wordmark } from './Wordmark';

/** Top bar shared by all signed-in pages. `children` fills the middle (e.g. the document title). */
export function AppHeader({ children }: { children?: ReactNode }) {
  const { data: currentUser } = useCurrentUser();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-sheet">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
        <Link to="/documents" aria-label="All documents" className="shrink-0 rounded-md">
          <Wordmark compactOnMobile />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">{children}</div>
        {currentUser && (
          // With a title in the header (editor), small screens need the room: the account stays on the list.
          <div className={children ? 'hidden sm:block' : undefined}>
            <AccountMenu user={currentUser} />
          </div>
        )}
      </div>
    </header>
  );
}
