import { useLogin } from '../auth/use-current-user';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type DemoAccount } from '../auth/demo-accounts';
import { ElementView } from '../drawing/ElementView';
import { DEFAULT_STYLE } from '../drawing/model/create-element';
import type { ShapeElement } from '../drawing/model/types';

const PORTRAIT = { width: 110, height: 124 };
const PORTRAIT_MARGIN = 4;

function Portrait({ account: { name, email, color } }: { account: DemoAccount }) {
  const figure: ShapeElement = {
    ...DEFAULT_STYLE,
    ...PORTRAIT,
    id: email,
    type: 'person',
    x: 0,
    y: 0,
    angle: 0,
    fill: color,
    seed: name.length,
    label: name.split(' ')[0]!,
  };
  const viewBox = [-PORTRAIT_MARGIN, -PORTRAIT_MARGIN, PORTRAIT.width + 2 * PORTRAIT_MARGIN, PORTRAIT.height + 2 * PORTRAIT_MARGIN];
  return (
    <svg viewBox={viewBox.join(' ')} aria-hidden="true" className="h-28 w-auto shrink-0">
      <ElementView element={figure} />
    </svg>
  );
}

/** The three people of the demo, drawn with the app's own figures. One click signs in. */
export function DemoPeople({ onSignedIn }: { onSignedIn: () => void }) {
  const login = useLogin();
  return (
    <>
      <ul className="demo-people">
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.email}>
            <button
              type="button"
              disabled={login.isPending}
              aria-label={`Sign in as ${account.name}`}
              onClick={() => login.mutate({ email: account.email, password: DEMO_PASSWORD }, { onSuccess: onSignedIn })}
              className="demo-person"
            >
              <Portrait account={account} />
              <span className="min-w-0">
                <span className="block font-medium">{account.name}</span>
                <span className="demo-person-hint block text-sm">{account.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="demo-person-hint mt-3 min-h-5 text-sm">
        {login.isPending && 'Signing in…'}
      </p>
      {login.isError && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
          {login.error.message}
        </p>
      )}
    </>
  );
}
