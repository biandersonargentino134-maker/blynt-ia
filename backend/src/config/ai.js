// Configuração do provedor de IA. Tudo vem de variáveis de ambiente (nunca do frontend).
export const AI_DEFAULTS = {
  provider: 'gemini',
  // Modelo estável de baixo custo listado na documentação do Gemini; pode ser trocado por GEMINI_MODEL.
  geminiModel: 'gemini-3.5-flash-lite',
  geminiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  timeoutMs: 30000,
  maxOutputTokens: 1024,
};

export function getAiConfig(env = process.env) {
  return {
    provider: (env.AI_PROVIDER || AI_DEFAULTS.provider).toLowerCase(),
    gemini: {
      apiKey: env.GEMINI_API_KEY || env.AI_API_KEY || '',
      model: env.GEMINI_MODEL || AI_DEFAULTS.geminiModel,
      baseUrl: env.GEMINI_BASE_URL || AI_DEFAULTS.geminiBaseUrl,
    },
  };
}
