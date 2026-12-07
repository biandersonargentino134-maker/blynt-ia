import { LayoutDashboard, Wallet, ShieldAlert, Bot, Bell, ScanSearch, Radar } from 'lucide-react';

export const navItems = [
  { path: '/', label: 'Mercado', module: 'Módulo 01', icon: LayoutDashboard,
    description: 'Preços, variações, volume e relatórios de mercado com dados da CoinGecko.' },
  { path: '/wallet', label: 'Carteira', module: 'Módulo 02', icon: Wallet,
    description: 'Conexão com a Phantom e análise do portfólio Solana (somente leitura).' },
  { path: '/risk', label: 'Riscos', module: 'Módulo 03', icon: ShieldAlert,
    description: 'Detecção de quedas, volatilidade e concentração, com critério e período explicados.' },
  { path: '/token', label: 'Raio-X', module: 'Módulo 06', icon: ScanSearch,
    description: 'Análise de qualquer token da Solana: autoridades, holders, liquidez e sinais da CoinGecko.' },
  { path: '/radar', label: 'Radar', module: 'Módulo 07', icon: Radar,
    description: 'Pools em alta ou recém-criadas na Solana, via GeckoTerminal/CoinGecko.' },
  { path: '/agent', label: 'Agente', module: 'Módulo 04', icon: Bot,
    description: 'Converse com o agente de IA, que consulta dados reais por meio de ferramentas.' },
  { path: '/alerts', label: 'Alertas', module: 'Módulo 05', icon: Bell,
    description: 'Monitoramento de mercado e carteira, com histórico de alertas novos, agravados e resolvidos.' },
];
