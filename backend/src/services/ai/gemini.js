import { AIError } from './errors.js';
import { AI_DEFAULTS } from '../../config/ai.js';

// Provedor Gemini (API REST generateContent). A chave vai no cabeçalho, nunca na URL,
// e nunca aparece em mensagens de erro.
export function createGeminiProvider({ apiKey, model, baseUrl }) {
  return {
    name: 'gemini',
    model,
    isConfigured: () => Boolean(apiKey),

    // Turno de conversa com ferramentas (Interactions API, sem estado: store=false).
    runTurn: (args) => runInteractionTurn({ apiKey, model, baseUrl }, args),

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
      const data = await post(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, body, apiKey);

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

async function post(url, body, apiKey) {
  if (!apiKey) {
    throw new AIError('Chave do Gemini não configurada. Defina GEMINI_API_KEY no backend/.env.', { status: 503, code: 'AI_NOT_CONFIGURED' });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_DEFAULTS.timeoutMs);
  let res;
  try {
    res = await fetch(url, {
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
  return data;
}

// Converte as mensagens neutras do agente em "steps" da Interactions API.
// Mensagens do modelo com `native` são reenviadas exatamente como recebidas (inclui os passos de raciocínio).
export function toSteps(messages) {
  const steps = [];
  for (const m of messages) {
    if (m.role === 'user') {
      steps.push({ type: 'user_input', content: m.text });
    } else if (m.role === 'model') {
      if (m.native) steps.push(...m.native);
      else steps.push({ type: 'model_output', content: [{ type: 'text', text: m.text }] });
    } else if (m.role === 'tool') {
      for (const r of m.results) {
        steps.push({ type: 'function_result', name: r.name, call_id: r.callId, result: [{ type: 'text', text: r.output }] });
      }
    }
  }
  return steps;
}

async function runInteractionTurn({ apiKey, model, baseUrl }, { system, messages, tools = [], maxOutputTokens = AI_DEFAULTS.maxOutputTokens }) {
  const body = { model, store: false, input: toSteps(messages), generation_config: { max_output_tokens: maxOutputTokens } };
  if (system) body.system_instruction = system;
  if (tools.length > 0) body.tools = tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters }));

  const data = await post(`${baseUrl}/interactions`, body, apiKey);
  if (data?.status === 'failed') {
    throw new AIError('O Gemini não conseguiu concluir a resposta.', { status: 502, code: 'AI_UPSTREAM_ERROR' });
  }
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  const toolCalls = steps
    .filter((st) => st.type === 'function_call')
    .map((st) => ({ id: st.id, name: st.name, args: st.arguments && typeof st.arguments === 'object' ? st.arguments : {} }));
  const text = steps
    .filter((st) => st.type === 'model_output')
    .flatMap((st) => (Array.isArray(st.content) ? st.content : []))
    .filter((part) => part.type === 'text')
    .map((part) => part.text ?? '')
    .join('')
    .trim();
  if (!text && toolCalls.length === 0) {
    throw new AIError('O Gemini não retornou texto.', { status: 502, code: 'AI_EMPTY_RESPONSE' });
  }
  const u = data.usage ?? {};
  return {
    text,
    toolCalls,
    native: steps,
    usage: { inputTokens: u.total_input_tokens ?? null, outputTokens: u.total_output_tokens ?? null, totalTokens: u.total_tokens ?? null },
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
