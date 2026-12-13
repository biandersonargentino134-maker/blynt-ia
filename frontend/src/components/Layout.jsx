import { Outlet, useLocation } from 'react-router-dom';
import { Logo, TopNav, MobileNav, ThemeToggle, LanguageToggle } from './Sidebar.jsx';
import ApiStatus from './ApiStatus.jsx';
import MonitorBadge from './MonitorBadge.jsx';
import MarketSpectrum from './MarketSpectrum.jsx';
import MeshBackground from './MeshBackground.jsx';

export default function Layout() {
  const location = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <MeshBackground />
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div aria-hidden="true" className="h-[3px]" style={{ background: 'linear-gradient(90deg, #9945ff, #00d4ff 50%, #14f195)' }} />
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 md:px-8">
          <Logo />
          <TopNav />
          <div className="ml-auto flex items-center gap-2">
            <MonitorBadge />
            <ApiStatus />
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <MarketSpectrum />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 md:px-8 lg:pb-12">
        {/* key no pathname: remonta esse div a cada navegação, pra tocar a animação de entrada
            uma vez por página — um único momento orquestrado, não um fade por seção/card. */}
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <MobileNav />
    </div>
  );
}
