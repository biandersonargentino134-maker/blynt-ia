import { AIError } from './errors.js';
import { AI_DEFAULTS } from '../../config/ai.js';

// Provedor Gemini (API REST generateContent). A chave vai no cabeçalho, nunca na URL,
// e nunca aparece em mensagens de erro.
export function createGeminiProvider({ apiKey, model, baseUrl }) {
  return {
    name: 'gemini',
    model,
    isConfigured: () => Boolean(apiKey),

    // messages: [{ role: 'user' | 'model', text }]
    async generate({ system, messages, maxOutputTokens = AI_DEFAULTS.maxOutputTokens }) {
      if (!apiKey) {
        throw new AIError('Chave do Gemini não configurada. Defina GEMINI_API_KEY no backend/.env.', { status: 503, code: 'AI_NOT_CONFIGURED' });
      }
      const body = {
        contents: messages.map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: m.text }] })),
        generationConfig: { maxOutputTokens },
      };
      if (system) body.systemInstruction = { parts: [{ text: system }] };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AI_DEFAULTS.timeoutMs);
      let res;
      try {
        res = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (err) {
        const timeout = err?.name === 'AbortError';
        throw new AIError(timeout ? 'O Gemini demorou demais para responder.' : 'Não foi possível conectar ao Gemini.', {
          status: timeout ? 504 : 502,
          code: timeout ? 'AI_TIMEOUT' : 'AI_NETWORK',
        });
      } finally {
        clearTimeout(timer);
      }

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!res.ok) throw mapHttpError(res.status, data);

      const block = data?.promptFeedback?.blockReason;
      if (block) throw new AIError('O Gemini recusou o pedido por política de segurança.', { status: 422, code: 'AI_BLOCKED' });

      const candidate = data?.candidates?.[0];
      const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
      if (!text) {
        throw new AIError('O Gemini não retornou texto.', { status: 502, code: 'AI_EMPTY_RESPONSE' });
      }
      const u = data.usageMetadata ?? {};
      return {
        text,
        finishReason: candidate.finishReason ?? null,
        usage: { inputTokens: u.promptTokenCount ?? null, outputTokens: u.candidatesTokenCount ?? null, totalTokens: u.totalTokenCount ?? null },
      };
    },
  };
}

function mapHttpError(status, data) {
  const detail = data?.error?.message ? String(data.error.message).slice(0, 200) : null;
  const log = () => console.warn(`[gemini] HTTP ${status}${detail ? `: ${detail}` : ''}`);
  log();
  if (status === 429) return new AIError('Limite de uso do Gemini atingido. Tente novamente em instantes.', { status: 429, code: 'AI_RATE_LIMIT' });
  if (status === 400 && /api key/i.test(detail ?? '')) return new AIError('Chave do Gemini inválida.', { status: 502, code: 'AI_AUTH' });
  if (status === 401 || status === 403) return new AIError('O Gemini recusou a chave (inválida, sem permissão ou região não suportada).', { status: 502, code: 'AI_AUTH' });
  if (status === 404) return new AIError('Modelo do Gemini não encontrado. Confira GEMINI_MODEL.', { status: 502, code: 'AI_MODEL_NOT_FOUND' });
  return new AIError(`O Gemini respondeu com erro (HTTP ${status}).`, { status: 502, code: 'AI_UPSTREAM_ERROR' });
}
