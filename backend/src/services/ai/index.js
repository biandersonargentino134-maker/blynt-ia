import { getAiConfig } from '../../config/ai.js';
import { AIError } from './errors.js';
import { createGeminiProvider } from './gemini.js';

export { AIError } from './errors.js';

// Fábrica de provedores. Para adicionar outro (OpenAI, Anthropic, local...), crie um arquivo
// com a mesma interface { name, model, isConfigured(), generate({ system, messages, maxOutputTokens }) }
// e registre aqui. Os módulos existentes não precisam mudar.
const FACTORIES = {
  gemini: (cfg) => createGeminiProvider(cfg.gemini),
};

export function getAiProvider(env = process.env) {
  const cfg = getAiConfig(env);
  const factory = FACTORIES[cfg.provider];
  if (!factory) {
    throw new AIError(`Provedor de IA desconhecido: "${cfg.provider}". Disponíveis: ${Object.keys(FACTORIES).join(', ')}.`, { status: 500, code: 'AI_PROVIDER_UNKNOWN' });
  }
  return factory(cfg);
}
