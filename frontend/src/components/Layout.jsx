import { Outlet } from 'react-router-dom';
import Sidebar, { MobileNav, Logo } from './Sidebar.jsx';
import ApiStatus from './ApiStatus.jsx';
import MonitorBadge from './MonitorBadge.jsx';

export default function Layout() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-3">
          <div className="md:hidden"><Logo /></div>
          <div className="ml-auto flex items-center gap-2"><MonitorBadge /><ApiStatus /></div>
        </header>
        <main className="flex-1 px-5 py-8 pb-24 md:px-10 md:pb-8">
          <Outlet />
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
