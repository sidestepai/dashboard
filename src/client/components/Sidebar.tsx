/**
 * Left navigation for the authenticated shell. Links to the top-level panes;
 * the active pane is highlighted from the current route.
 */
import { NavLink } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Overview', end: true },
  { to: '/apis', label: 'APIs', end: false },
  { to: '/tables', label: 'Tables', end: false },
];

export function Sidebar() {
  return (
    <nav
      aria-label="Primary"
      className="w-48 shrink-0 border-r border-slate-800 bg-midnight/40 px-3 py-6"
    >
      <ul className="flex flex-col gap-1">
        {NAV.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                [
                  'block rounded-md px-3 py-2 text-sm font-medium transition',
                  isActive
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200',
                ].join(' ')
              }
            >
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
