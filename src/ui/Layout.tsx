import { NavLink, Outlet } from 'react-router';
import { SyncBadge } from './SyncBadge';
import { UpdateBanner } from './UpdateBanner';

const NAV = [
  { to: '/zadania', label: 'Zadania', icon: 'M4 6h16M4 12h16M4 18h10' },
  { to: '/ustawienia', label: 'Ustawienia', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z' },
];

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-md px-3 py-2 text-sm ${isActive ? 'bg-surface font-medium text-fg' : 'text-muted hover:bg-surface hover:text-fg'}`;

export function Layout() {
  return (
    <div className="flex min-h-full">
      <a href="#tresc" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Przejdź do treści
      </a>
      <aside className="hidden w-56 shrink-0 flex-col border-r border-border p-3 md:flex">
        <div className="px-3 py-2 text-sm font-semibold">Life OS · Daily 1%</div>
        <nav aria-label="Główna" className="mt-2 flex flex-col gap-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={linkClass}>
              <Icon d={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto px-3 py-2">
          <SyncBadge />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <UpdateBanner />
        <header className="flex items-center justify-between border-b border-border px-4 py-3 md:hidden">
          <span className="text-sm font-semibold">Life OS · Daily 1%</span>
          <SyncBadge />
        </header>
        <main id="tresc" className="mx-auto w-full max-w-3xl flex-1 px-4 pb-24 pt-6 md:pb-10">
          <Outlet />
        </main>
        <nav aria-label="Główna (mobilna)" className="fixed inset-x-0 bottom-0 flex border-t border-border bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) => `flex flex-1 flex-col items-center gap-1 py-2 text-xs ${isActive ? 'text-fg' : 'text-muted'}`}
            >
              <Icon d={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
