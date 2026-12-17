import { useEffect, useRef, useState } from 'react';
import { canViewScorecard } from '../shared/permissions.ts';
import { ROLE_LABELS, ROLES, type MetaResponse, type Role } from '../shared/types.ts';
import { getJson } from './api.ts';
import { DeliveryDetail } from './DeliveryDetail.tsx';
import { Loading } from './Loading.tsx';
import { href, useLoad, useRoute, useStoredRole, useStoredString, useTheme } from './hooks.ts';
import { TodayBoard } from './TodayBoard.tsx';
import { Alert } from './ui/components/Alert/Alert';
import { Button } from './ui/components/Button/Button';
import { ToastProvider } from './ui/components/Toast/Toast';
import { announce } from './ui/lib/announce';
import { VendorScorecard } from './VendorScorecard.tsx';

export function App() {
  const [role, setRole] = useStoredRole();
  const [theme, toggleTheme] = useTheme();
  const route = useRoute();
  const meta = useLoad(() => getJson<MetaResponse>('/meta', role), 'meta');
  const [warehouseId, setWarehouseId] = useStoredString('rtp-warehouse', 'wh-alder');
  const [date, setDate] = useState<string | null>(null);
  const main = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  // Move focus to the new page's heading on navigation, so screen reader and keyboard users start at the top.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    window.setTimeout(() => main.current?.querySelector<HTMLElement>('h1')?.focus(), 0);
    // `route` is the trigger, not an input, so the rule about extra dependencies is off for this line.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [route]);

  function changeRole(next: Role) {
    setRole(next);
    announce(`Now viewing as ${ROLE_LABELS[next]}.`);
  }

  const scorecard = canViewScorecard(role).allowed;
  const page = route.page;

  return (
    <ToastProvider>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar__inner">
          <p className="brand">
            <span className="brand__name">Northfield Provisions</span>
            <span className="brand__app">Delivery tracker</span>
          </p>
          <nav aria-label="Main" className="nav">
            <a href={href({ page: 'today' })} aria-current={page === 'today' ? 'page' : undefined}>
              Today
            </a>
            {scorecard && (
              <a href={href({ page: 'scorecard' })} aria-current={page === 'scorecard' ? 'page' : undefined}>
                Scorecard
              </a>
            )}
          </nav>
          <div className="topbar__tools">
            <label className="role-switch">
              <span>Viewing as</span>
              <select value={role} onChange={(e) => changeRole(e.target.value as Role)}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" variant="quiet" onClick={toggleTheme} aria-pressed={theme === 'dark'}>
              Dark theme
            </Button>
          </div>
        </div>
        <p className="demo-note">
          <strong>Demo.</strong> Northfield Provisions, its people and all data are invented for a portfolio project. The role
          switcher stands in for sign-in and is not security.
        </p>
      </header>

      <main id="main" ref={main} tabIndex={-1} className="main">
        {meta.state === 'error' && !meta.data && (
          <Alert tone="error" title="The app couldn't reach its server." action={<Button onClick={() => void meta.reload()}>Try again</Button>}>
            {meta.error}
          </Alert>
        )}
        {!meta.data && meta.state === 'loading' && (
          <Loading>Loading…</Loading>
        )}
        {meta.data && page === 'today' && (
          <TodayBoard
            role={role}
            meta={meta.data}
            warehouseId={meta.data.warehouses.some((w) => w.id === warehouseId) ? warehouseId : meta.data.warehouses[0].id}
            onWarehouseChange={setWarehouseId}
            date={date ?? meta.data.today}
            onDateChange={setDate}
          />
        )}
        {page === 'delivery' && <DeliveryDetail id={route.id} role={role} />}
        {page === 'scorecard' && <VendorScorecard role={role} />}
      </main>
      <footer className="footer">
        <p>
          A portfolio prototype: one vague request taken to a working app. Fictional company, synthetic data.{' '}
          <a href="https://github.com/kkindt/Request-to-Prototype">Read the case study</a>
        </p>
      </footer>
    </ToastProvider>
  );
}
