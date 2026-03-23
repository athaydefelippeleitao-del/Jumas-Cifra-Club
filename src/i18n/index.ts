import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import ptLocale from './locales/pt.json';
import esLocale from './locales/es.json';

const resources = {
  pt: {
    translation: ptLocale
  },
  es: {
    translation: esLocale
  }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'pt',
    interpolation: {
      escapeValue: false 
    }
  });

export default i18n;
