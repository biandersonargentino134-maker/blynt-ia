import { Router } from 'express';
import { getAiProvider, AIError } from '../services/ai/index.js';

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

export default router;
