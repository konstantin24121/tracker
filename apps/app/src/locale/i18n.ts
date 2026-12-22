import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { dictionaryEn } from './dictionary.en.js';

void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  defaultNS: 'translation',
  resources: {
    en: {
      translation: dictionaryEn,
    },
  },
  interpolation: {
    escapeValue: false,
  },
  returnNull: false,
});

export default i18n;
