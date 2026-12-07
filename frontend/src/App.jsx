import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { WalletProvider } from './context/WalletContext.jsx';
import { MonitorProvider } from './context/MonitorContext.jsx';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Wallet from './pages/Wallet.jsx';
import Risk from './pages/Risk.jsx';
import TokenXray from './pages/TokenXray.jsx';
import SolanaRadar from './pages/SolanaRadar.jsx';
import Agent from './pages/Agent.jsx';
import Alerts from './pages/Alerts.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <WalletProvider>
        <MonitorProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/wallet" element={<Wallet />} />
                <Route path="/risk" element={<Risk />} />
                <Route path="/token" element={<TokenXray />} />
                <Route path="/radar" element={<SolanaRadar />} />
                <Route path="/agent" element={<Agent />} />
                <Route path="/alerts" element={<Alerts />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </MonitorProvider>
      </WalletProvider>
    </ThemeProvider>
  );
}
