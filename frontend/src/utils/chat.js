export const MAX_MESSAGE_CHARS = 1000;
export const MAX_HISTORY_ITEMS = 10;
export const MAX_STORED_MESSAGES = 60;

export const TOOL_LABELS = {
  get_market_prices: 'Preços de mercado',
  get_market_risks: 'Riscos de mercado',
  get_wallet_portfolio: 'Portfólio da carteira',
  check_token_safety: 'Segurança do token (on-chain)',
  get_wallet_risks: 'Riscos da carteira',
  simulate_wallet_swap: 'Simulação "e se" de troca',
  get_price_history: 'Histórico de preço',
  get_trending: 'Moedas em alta (trending)',
  get_category_market: 'Dados da categoria',
};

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
  if (err?.code === 'AI_NOT_CONFIGURED') return 'A IA ainda não está configurada no servidor. Defina GEMINI_API_KEY no backend/.env e reinicie o backend.';
  if (err?.code === 'NETWORK') return err.message;
  return err?.message || 'Não foi possível obter a resposta do agente.';
}
