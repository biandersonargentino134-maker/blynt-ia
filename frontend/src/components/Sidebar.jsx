import { NavLink } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { navItems } from '../config/navigation.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { setLanguage, SUPPORTED_LANGS } from '../i18n/index.js';

// Marca: um quadrado com o espectro roxo → ciano → verde (único lugar do site onde o gradiente aparece).
export function Logo() {
  const { t } = useTranslation();
  return (
    <NavLink to="/" className="flex items-center gap-2" aria-label={t('nav.logoAria')}>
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
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  const toLight = theme === 'dark';
  return (
    <button
      onClick={toggle}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-brand hover:text-fg hover:shadow-[0_0_14px_-6px_var(--color-brand)] active:translate-y-0 active:scale-90"
      aria-label={toLight ? t('nav.theme.toLight') : t('nav.theme.toDark')}
      title={toLight ? t('nav.theme.light') : t('nav.theme.dark')}
    >
      {toLight ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

// Alterna o idioma da interface (inglês ⇄ português), persistindo a escolha no localStorage.
// Mesmo padrão visual do ThemeToggle, para ficar ao lado dele no header.
export function LanguageToggle() {
  const { i18n } = useTranslation();
  const current = SUPPORTED_LANGS.includes(i18n.language) ? i18n.language : 'en';
  const next = current === 'en' ? 'pt' : 'en';
  return (
    <button
      onClick={() => setLanguage(next)}
      className="flex h-8 items-center justify-center rounded-lg border border-line px-2 text-xs font-semibold text-muted transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-brand hover:text-fg hover:shadow-[0_0_14px_-6px_var(--color-brand)] active:translate-y-0 active:scale-90"
      aria-label={`Switch language / Mudar idioma: ${next.toUpperCase()}`}
      title={next === 'en' ? 'English' : 'Português'}
    >
      {current.toUpperCase()}
    </button>
  );
}

// Abas de navegação no topo (telas grandes). Troca pra `lg` (não `md`): com as 7 abas + logo +
// ícones da direita, a faixa média (tablet/notebook com janela estreita) não tem espaço de sobra
// e os itens ficavam espremidos/estourando — em telas assim agora usamos a barra inferior, que
// rola horizontalmente em vez de quebrar.
export function TopNav() {
  const { t } = useTranslation();
  return (
    <nav className="hidden items-stretch gap-1 self-stretch lg:flex" aria-label={t('nav.sectionsLabel')}>
      {navItems.map(({ path, id }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            `flex items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors ${
              isActive ? 'border-brand text-fg' : 'border-transparent text-muted hover:text-fg'
            }`
          }
        >
          {t(`nav.${id}.label`)}
        </NavLink>
      ))}
    </nav>
  );
}

// Barra inferior (celular e telas médias, abaixo de `lg`). Rola horizontalmente em vez de
// espremer/quebrar os rótulos quando não cabem todos os 7 itens de uma vez (ex.: telefones
// estreitos) — por isso `overflow-x-auto` + `shrink-0` em cada item, com a barra de rolagem
// escondida visualmente (continua funcionando por toque/arraste).
export function MobileNav() {
  const { t } = useTranslation();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 flex gap-1 overflow-x-auto border-t border-line bg-surface/95 px-1 py-2 backdrop-blur [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden"
      aria-label={t('nav.sectionsLabel')}
    >
      {navItems.map(({ path, id, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            `flex shrink-0 flex-col items-center gap-1 whitespace-nowrap px-2 text-[11px] transition-all duration-200 ease-out active:scale-90 ${isActive ? 'text-brand' : 'text-muted hover:text-fg'}`
          }
        >
          <Icon size={18} />
          {t(`nav.${id}.label`)}
        </NavLink>
      ))}
    </nav>
  );
}
