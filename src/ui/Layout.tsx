import { NavLink, Outlet } from 'react-router';
import { Icon } from './controls';
import { ICONS } from './icons';
import { SyncBadge } from './SyncBadge';
import { UpdateBanner } from './UpdateBanner';
import { VoiceButton } from './VoiceButton';

const NAV = [
  { to: '/dzis', label: 'Dziś', icon: ICONS.today },
  { to: '/zadania', label: 'Zadania', icon: ICONS.tasks },
  { to: '/nawyki', label: 'Nawyki', icon: ICONS.habits },
  { to: '/tydzien', label: 'Tydzień', icon: ICONS.week },
  { to: '/ustawienia', label: 'Ustawienia', icon: ICONS.settings },
];

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-sm font-extrabold text-accent-fg">1%</span>
      <span className="leading-tight">
        <span className="block text-base font-bold">Life OS</span>
        <span className="block text-xs font-medium text-muted">Daily 1%</span>
      </span>
    </span>
  );
}

const sideLink = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-base ${isActive ? 'bg-accent-soft font-semibold text-fg' : 'font-medium text-muted hover:bg-surface-2 hover:text-fg'}`;

export function Layout() {
  return (
    <div className="flex min-h-full">
      <a href="#tresc" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3">
        Przejdź do treści
      </a>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">
        <div className="px-2 py-1"><Logo /></div>
        <nav aria-label="Główna" className="mt-6 flex flex-col gap-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={sideLink}>
              <Icon d={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto px-2 py-2">
          <SyncBadge />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <UpdateBanner />
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur md:hidden">
          <Logo />
          <SyncBadge />
        </header>
        <main id="tresc" className="mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-12 md:pt-10">
          <Outlet />
        </main>
        <VoiceButton />
        <nav
          aria-label="Główna (mobilna)"
          className="fixed inset-x-0 bottom-0 z-10 flex gap-1 border-t border-border bg-surface px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden"
        >
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[0.8125rem] ${isActive ? 'font-bold text-fg' : 'font-medium text-muted'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-8 w-14 place-items-center rounded-full ${isActive ? 'bg-accent-soft text-accent' : ''}`}>
                    <Icon d={n.icon} />
                  </span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
