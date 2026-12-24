import { LogOut, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router';
import type { User } from '../api/types';
import { useLogout } from '../auth/use-current-user';
import { useTheme } from '../theme/theme';
import { Avatar } from './Avatar';
import { Menu, MenuItem } from './Menu';

/** Who is signed in, and what belongs to them rather than to the document. */
export function AccountMenu({ user }: { user: User }) {
  const navigate = useNavigate();
  const logout = useLogout();
  const { theme, toggleTheme } = useTheme();

  function signOut() {
    logout.mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) });
  }

  return (
    <Menu label={`Account: ${user.name}`} trigger={<Avatar name={user.name} />} triggerClassName="block rounded-full">
      {() => (
        <>
          <div className="mb-1 border-b border-line px-2.5 pb-2.5 pt-1.5 text-sm">
            <p className="truncate font-medium">{user.name}</p>
            <p className="truncate text-ink-muted">{user.email}</p>
          </div>
          <MenuItem icon={theme === 'dark' ? Sun : Moon} onSelect={toggleTheme}>
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </MenuItem>
          <MenuItem icon={LogOut} onSelect={signOut}>
            Sign out
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
