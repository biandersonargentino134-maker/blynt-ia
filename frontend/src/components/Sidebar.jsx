import { NavLink } from 'react-router-dom';
import { navItems } from '../config/navigation.js';

export function Logo() {
  return (
    <div className="text-xl font-semibold tracking-tight">
      Blynt <span className="text-neon">IA</span>
    </div>
  );
}

export default function Sidebar() {
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col gap-8 border-r border-line bg-surface px-4 py-6">
      <Logo />
      <nav className="flex flex-col gap-1">
        {navItems.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                isActive
                  ? 'bg-surface-2 text-neon'
                  : 'text-muted hover:bg-surface-2 hover:text-white'
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

export function MobileNav() {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-10 flex justify-around border-t border-line bg-surface py-2">
      {navItems.map(({ path, label, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 px-2 text-[11px] ${isActive ? 'text-neon' : 'text-muted'}`
          }
        >
          <Icon size={20} />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
