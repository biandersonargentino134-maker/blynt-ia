import { AGENT_LIMITS, buildSystemPrompt } from '../../config/agent.js';
import { AIError } from '../ai/errors.js';
import { listToolDeclarations, executeTool } from './tools.js';
import { isValidAddress } from '../solana.js';

export class AgentInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AgentInputError';
  }
}

// Valida o corpo da requisição e devolve dados limpos.
export function parseAgentRequest(body) {
  const L = AGENT_LIMITS;
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AgentInputError('Corpo da requisição inválido.');
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) throw new AgentInputError('Informe a pergunta em "message".');
  if (message.length > L.maxMessageChars) throw new AgentInputError(`A pergunta deve ter no máximo ${L.maxMessageChars} caracteres.`);

  let address = null;
  if (body.address !== undefined && body.address !== null && body.address !== '') {
    if (typeof body.address !== 'string' || !isValidAddress(body.address.trim())) throw new AgentInputError('"address" deve ser um endereço público Solana válido.');
    address = body.address.trim();
  }

  let history = [];
  if (body.history !== undefined && body.history !== null) {
    if (!Array.isArray(body.history)) throw new AgentInputError('"history" deve ser uma lista.');
    history = body.history.slice(-L.maxHistoryItems).map((h) => {
      const okRole = h && (h.role === 'user' || h.role === 'assistant');
      if (!okRole || typeof h.text !== 'string' || !h.text.trim()) throw new AgentInputError('Cada item de "history" precisa de role ("user" ou "assistant") e text.');
      return { role: h.role === 'assistant' ? 'model' : 'user', text: h.text.trim().slice(0, L.maxHistoryItemChars) };
    });
  }

  // Idioma em que a IA deve responder (controlado pelo seletor de idioma do frontend, não pelo texto da pergunta).
  const language = body.language === 'en' ? 'en' : 'pt';

  return { message, address, history, language };
}

function serializeResult(result) {
  let json = JSON.stringify(result);
  if (json.length > AGENT_LIMITS.maxToolResultChars) {
    json = JSON.stringify({ ok: false, error: { code: 'RESULT_TOO_LARGE', message: 'O resultado era grande demais para ser analisado. Peça uma consulta mais específica.' } });
  }
  return json;
}

// Laço do agente: o modelo pede ferramentas, o backend as executa e devolve os resultados,
// até o modelo responder em texto. Independente de provedor: usa provider.runTurn().
export async function runAgent({ message, address = null, history = [], language = 'pt' }, { provider, tools, limits = AGENT_LIMITS, now = Date.now } = {}) {
  const declarations = listToolDeclarations(tools);
  const system = buildSystemPrompt({ address, language });
  const messages = [...history, { role: 'user', text: message }];
  const toolsUsed = [];
  const usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  const started = now();
  let modelCalls = 0;

  while (modelCalls < limits.maxModelCalls) {
    if (now() - started > limits.deadlineMs) throw new AIError('A resposta demorou demais. Tente uma pergunta mais simples.', { status: 504, code: 'AI_TIMEOUT' });
    modelCalls += 1;
    const lastChance = modelCalls === limits.maxModelCalls;
    const turn = await provider.runTurn({
      system,
      messages,
      tools: lastChance ? [] : declarations,
      maxOutputTokens: limits.maxOutputTokens,
    });
    for (const k of Object.keys(usage)) usage[k] += turn.usage?.[k] ?? 0;

    if (turn.toolCalls.length === 0 || lastChance) {
      if (!turn.text) throw new AIError('O agente não conseguiu montar uma resposta. Tente reformular a pergunta.', { status: 502, code: 'AI_EMPTY_RESPONSE' });
      return { answer: turn.text, toolsUsed, usage, modelCalls, provider: provider.name, model: provider.model };
    }

    messages.push({ role: 'model', text: turn.text, native: turn.native, toolCalls: turn.toolCalls });
    const results = [];
    for (const call of turn.toolCalls.slice(0, limits.maxToolCallsPerTurn)) {
      const result = await executeTool(call.name, call.args, tools);
      toolsUsed.push({ name: call.name, args: call.args, ok: result.ok, ...(result.ok ? {} : { errorCode: result.error.code }) });
      results.push({ callId: call.id, name: call.name, output: serializeResult(result) });
    }
    // Chamadas além do limite recebem erro explícito, para o modelo não ficar esperando resposta.
    for (const call of turn.toolCalls.slice(limits.maxToolCallsPerTurn)) {
      results.push({ callId: call.id, name: call.name, output: JSON.stringify({ ok: false, error: { code: 'TOO_MANY_CALLS', message: 'Limite de ferramentas por rodada atingido.' } }) });
    }
    messages.push({ role: 'tool', results });
  }
  throw new AIError('O agente não terminou a resposta.', { status: 502, code: 'AI_EMPTY_RESPONSE' });
}
