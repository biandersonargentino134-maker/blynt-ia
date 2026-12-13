// Traduz uma ApiError (services/api.js) usando o `code` estruturado que o backend já devolve,
// nunca traduzindo o texto bruto em si. Códigos sem tradução conhecida caem na mensagem original
// do backend (hoje em português) — é a única lacuna aceita no modo bilíngue, combinada com o
// usuário: traduzir o backend inteiro ficaria fora do escopo desta etapa.
export function translateApiError(t, error) {
  if (!error) return t('errors.UNKNOWN');
  const code = error.code;
  if (code) {
    const translated = t(`errors.${code}`, { defaultValue: '' });
    if (translated) return translated;
  }
  return error.message || t('errors.UNKNOWN');
}
