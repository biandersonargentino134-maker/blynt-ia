import { NavLink } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { navItems } from '../config/navigation.js';
import { useTheme } from '../context/ThemeContext.jsx';

// Marca: um quadrado com o espectro roxo → ciano → verde (único lugar do site onde o gradiente aparece).
export function Logo() {
  return (
    <NavLink to="/" className="flex items-center gap-2" aria-label="Blynt IA, ir para Mercado">
      <span
        aria-hidden="true"
        className="h-6 w-6 rounded-[7px]"
        style={{ background: 'linear-gradient(135deg, #9945ff 0%, #3bd4f5 55%, #14f195 100%)' }}
      />
      <span className="font-display text-lg font-bold tracking-tight">
        Blynt <span className="font-semibold text-muted">IA</span>
      </span>
    </NavLink>
  );
}

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const toLight = theme === 'dark';
  return (
    <button
      onClick={toggle}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-brand hover:text-fg hover:shadow-[0_0_14px_-6px_var(--color-brand)] active:translate-y-0 active:scale-90"
      aria-label={toLight ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'}
      title={toLight ? 'Tema claro' : 'Tema escuro'}
    >
      {toLight ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

// Abas de navegação no topo (telas médias e grandes).
export function TopNav() {
  return (
    <nav className="hidden items-stretch gap-1 self-stretch md:flex" aria-label="Seções">
      {navItems.map(({ path, label }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            `flex items-center border-b-2 px-3 text-sm font-medium transition-colors ${
              isActive ? 'border-brand text-fg' : 'border-transparent text-muted hover:text-fg'
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

// Barra inferior no celular.
export function MobileNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-line bg-surface/95 py-2 backdrop-blur md:hidden" aria-label="Seções">
      {navItems.map(({ path, label, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 px-2 text-[11px] transition-all duration-200 ease-out active:scale-90 ${isActive ? 'text-brand' : 'text-muted hover:text-fg'}`
          }
        >
          <Icon size={20} />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
