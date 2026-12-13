import { LayoutDashboard, Wallet, ShieldAlert, Bot, Bell, ScanSearch, Radar } from 'lucide-react';

// Rótulos e descrições vêm de i18n (chave `nav.<id>.*`); isto só define estrutura/ordem/ícone.
export const navItems = [
  { id: 'market', path: '/', icon: LayoutDashboard },
  { id: 'wallet', path: '/wallet', icon: Wallet },
  { id: 'risk', path: '/risk', icon: ShieldAlert },
  { id: 'tokenXray', path: '/token', icon: ScanSearch },
  { id: 'radar', path: '/radar', icon: Radar },
  { id: 'agent', path: '/agent', icon: Bot },
  { id: 'alerts', path: '/alerts', icon: Bell },
];
