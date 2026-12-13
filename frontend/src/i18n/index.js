import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
// Atributo de import (`with { type: 'json' }`) é exigido pelo runner de testes (`node --test`
// carrega os módulos direto, sem bundler) nesta versão do Node; o Vite também entende essa sintaxe.
import en from './locales/en.json' with { type: 'json' };
import pt from './locales/pt.json' with { type: 'json' };

// Inglês é o idioma original/padrão do projeto; português é o alternativo. A escolha do usuário
// fica salva no localStorage e tem prioridade sobre o padrão nas próximas visitas.
export const SUPPORTED_LANGS = ['en', 'pt'];
const STORAGE_KEY = 'blynt-lang';

function initialLanguage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (SUPPORTED_LANGS.includes(stored)) return stored;
  } catch {
    // localStorage indisponível (modo privado, etc.) — segue com o padrão.
  }
  return 'en';
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, pt: { translation: pt } },
  lng: initialLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export function setLanguage(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return;
  i18n.changeLanguage(lang);
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignora — só não persiste entre sessões.
  }
}

export default i18n;
