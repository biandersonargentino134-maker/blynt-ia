import { Router } from 'express';
import { getAiProvider, AIError } from '../services/ai/index.js';
import { listToolDeclarations, executeTool } from '../services/agent/tools.js';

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

export default router;
