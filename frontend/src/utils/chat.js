// Utilitário puro (sem componente React): usa a instância i18next diretamente, assim como
// hooks/usePhantom.js, para refletir sempre o idioma selecionado no momento da chamada.
import i18n from '../i18n/index.js';

export const MAX_MESSAGE_CHARS = 1000;
export const MAX_HISTORY_ITEMS = 10;
export const MAX_STORED_MESSAGES = 60;

// Nomes das ferramentas que o agente pode chamar — o rótulo exibido vem de i18n (chave
// `agent.tools.<name>`); se uma ferramenta nova aparecer sem tradução, cai no próprio nome.
export const TOOL_NAMES = [
  'get_market_prices',
  'get_market_risks',
  'get_wallet_portfolio',
  'check_token_safety',
  'get_wallet_risks',
  'simulate_wallet_swap',
  'get_price_history',
  'get_trending',
  'get_category_market',
];

export function toolLabel(name) {
  return i18n.t(`agent.tools.${name}`, { defaultValue: name });
}

// Histórico enviado ao backend: só perguntas e respostas, as últimas 10, sem a pergunta atual.
// Uma pergunta que terminou em erro é descartada junto com o erro, para não deixar dois turnos "user" seguidos.
export function buildHistory(messages) {
  const kept = [];
  for (const m of messages) {
    if (m.error) {
      if (kept.at(-1)?.role === 'user') kept.pop();
      continue;
    }
    if ((m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim()) {
      kept.push({ role: m.role, text: m.text });
    }
  }
  const recent = kept.slice(-MAX_HISTORY_ITEMS);
  while (recent[0]?.role === 'assistant') recent.shift(); // a conversa sempre começa por uma pergunta
  return recent;
}

// Mensagem amigável para os erros mais comuns do backend.
export function describeAgentError(err) {
  if (err?.code === 'AI_NOT_CONFIGURED') return i18n.t('agent.errors.notConfigured');
  if (err?.code === 'NETWORK') return err.message;
  return err?.message || i18n.t('agent.errors.generic');
}
