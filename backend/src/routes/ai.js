import { Router } from 'express';
import { getAiProvider, AIError } from '../services/ai/index.js';
import { listToolDeclarations, executeTool } from '../services/agent/tools.js';
import { runAgent, parseAgentRequest, AgentInputError } from '../services/agent/agent.js';
import { explainAlert, parseExplainAlertRequest, ExplainAlertInputError } from '../services/ai/explainAlert.js';
import { AGENT_LIMITS } from '../config/agent.js';

const router = Router();
const PING_COOLDOWN_MS = 5000;
let lastPing = 0;

// Diz se a IA está configurada, sem revelar a chave.
router.get('/status', (req, res, next) => {
  try {
    const provider = getAiProvider();
    res.json({ provider: provider.name, model: provider.model, configured: provider.isConfigured() });
  } catch (err) {
    next(err);
  }
});

// Teste de conectividade: usa um texto fixo (sem entrada do usuário) e tem intervalo mínimo,
// para não gastar a cota do plano gratuito.
router.post('/ping', async (req, res, next) => {
  try {
    const provider = getAiProvider();
    if (!provider.isConfigured()) {
      throw new AIError('Chave do Gemini não configurada. Defina GEMINI_API_KEY no backend/.env.', { status: 503, code: 'AI_NOT_CONFIGURED' });
    }
    const now = Date.now();
    if (now - lastPing < PING_COOLDOWN_MS) {
      throw new AIError('Aguarde alguns segundos antes de testar novamente.', { status: 429, code: 'AI_PING_COOLDOWN' });
    }
    lastPing = now;
    const started = Date.now();
    const result = await provider.generate({
      system: 'Você é um verificador de conexão. Responda em português, em no máximo 8 palavras.',
      messages: [{ role: 'user', text: 'Confirme que a conexão com a IA está funcionando.' }],
      maxOutputTokens: 60,
    });
    res.json({ provider: provider.name, model: provider.model, ok: true, latencyMs: Date.now() - started, reply: result.text, usage: result.usage, finishReason: result.finishReason });
  } catch (err) {
    next(err);
  }
});

// Lista as ferramentas que o agente poderá chamar (sem usar a IA).
router.get('/tools', (req, res) => {
  res.json({ tools: listToolDeclarations() });
});

// Executa uma ferramenta diretamente, para teste (sem IA, não gasta a cota do Gemini).
router.post('/tools/:name', async (req, res) => {
  const result = await executeTool(req.params.name, req.body);
  const status = result.ok ? 200 : result.error.code === 'TOOL_NOT_FOUND' ? 404 : result.error.code === 'INVALID_ARGS' ? 400 : 502;
  res.status(status).json(result);
});

// Limitador simples por IP (janela de 1 minuto) e de execuções simultâneas, para proteger a cota do plano gratuito.
const hits = new Map();
let running = 0;

export function resetAgentLimiter() {
  hits.clear();
  running = 0;
}

function checkRate(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60000);
  if (recent.length >= AGENT_LIMITS.rateLimitPerMinute) return false;
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

// POST /api/ai/agent  { message, address?, history? }
router.post('/agent', async (req, res, next) => {
  try {
    let input;
    try {
      input = parseAgentRequest(req.body);
    } catch (err) {
      if (err instanceof AgentInputError) return res.status(400).json({ error: err.message, code: 'INVALID_REQUEST' });
      throw err;
    }
    const provider = getAiProvider();
    if (!provider.isConfigured()) {
      throw new AIError('Chave do Gemini não configurada. Defina GEMINI_API_KEY no backend/.env.', { status: 503, code: 'AI_NOT_CONFIGURED' });
    }
    if (!checkRate(req.ip)) {
      throw new AIError('Muitas perguntas em pouco tempo. Aguarde um minuto.', { status: 429, code: 'AGENT_RATE_LIMIT' });
    }
    if (running >= AGENT_LIMITS.maxConcurrentRuns) {
      throw new AIError('O agente está ocupado. Tente novamente em instantes.', { status: 429, code: 'AGENT_BUSY' });
    }
    running += 1;
    try {
      const started = Date.now();
      const result = await runAgent(input, { provider });
      res.json({ ...result, latencyMs: Date.now() - started });
    } finally {
      running -= 1;
    }
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/explain-alert  { alert }
// Explica um alerta já estruturado (vindo do histórico de alertas do frontend) em linguagem simples.
// Não usa ferramentas: é uma única chamada à IA com os dados do próprio alerta.
router.post('/explain-alert', async (req, res, next) => {
  try {
    let alert;
    try {
      alert = parseExplainAlertRequest(req.body);
    } catch (err) {
      if (err instanceof ExplainAlertInputError) return res.status(400).json({ error: err.message, code: 'INVALID_REQUEST' });
      throw err;
    }
    const provider = getAiProvider();
    if (!checkRate(req.ip)) {
      throw new AIError('Muitas perguntas em pouco tempo. Aguarde um minuto.', { status: 429, code: 'AGENT_RATE_LIMIT' });
    }
    if (running >= AGENT_LIMITS.maxConcurrentRuns) {
      throw new AIError('O agente está ocupado. Tente novamente em instantes.', { status: 429, code: 'AGENT_BUSY' });
    }
    running += 1;
    try {
      const started = Date.now();
      const result = await explainAlert(alert, { provider });
      res.json({ ...result, latencyMs: Date.now() - started });
    } finally {
      running -= 1;
    }
  } catch (err) {
    next(err);
  }
});

export default router;
