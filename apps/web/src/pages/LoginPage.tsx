import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { api } from '../api/client';
import { DEMO_PASSWORD } from '../auth/demo-accounts';
import { useCurrentUser, useLogin } from '../auth/use-current-user';
import { Button } from '../components/Button';
import { DemoPeople } from '../components/DemoPeople';
import { Wordmark } from '../components/Wordmark';
import '../landing/landing.css';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = useCurrentUser();
  const demoSettings = useQuery({ queryKey: ['demo-settings'], queryFn: api.getDemoSettings, staleTime: Infinity });
  const resetIntervalHours = demoSettings.data?.resetIntervalHours;
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/documents';
  const openApp = () => navigate(redirectTo, { replace: true });

  if (currentUser.data) {
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <div className="blueprint flex min-h-screen flex-col">
      <header className="landing-width flex h-18 items-center">
        <Link to="/" aria-label="Dofa, home page" className="rounded-md">
          <Wordmark />
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16 pt-4">
        <div className="always-light w-full max-w-3xl rounded-sm bg-sheet p-6 shadow-[0_24px_60px_rgba(10,20,70,0.35)] sm:p-12">
          <h1 className="landing-title">Choose who to be</h1>
          <p className="mt-3 max-w-xl text-ink-muted">
            The demo has three people. Open two of them in different browsers to edit the same document.
            {resetIntervalHours && ` Anyone can use these accounts, so the examples are restored about every ${resetIntervalHours} hours.`}
          </p>
          <div className="mt-8">
            <DemoPeople onSignedIn={openApp} />
          </div>
          <details className="mt-4 border-t border-line pt-5">
            <summary className="w-fit cursor-pointer rounded text-sm font-medium text-primary">Sign in with email and password</summary>
            <EmailForm onSignedIn={openApp} />
          </details>
        </div>
      </main>
    </div>
  );
}

const FIELD_CLASSES = 'mt-1 block h-10 w-full rounded-md border border-line-strong bg-sheet px-3 text-sm focus:border-primary';

function EmailForm({ onSignedIn }: { onSignedIn: () => void }) {
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    login.mutate({ email, password }, { onSuccess: onSignedIn });
  }

  return (
    <form className="mt-4 max-w-sm space-y-4" onSubmit={handleSubmit} noValidate>
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={FIELD_CLASSES}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Password</span>
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={FIELD_CLASSES}
        />
      </label>
      <p className="text-sm text-ink-muted">
        The demo accounts use <code className="font-mono">{DEMO_PASSWORD}</code>.
      </p>
      {login.isError && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          {login.error.message}
        </p>
      )}
      <Button type="submit" disabled={login.isPending || !email || !password}>
        {login.isPending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
