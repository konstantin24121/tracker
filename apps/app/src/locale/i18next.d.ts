import { dictionaryEn } from './dictionary.en.js';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    returnNull: false;
    resources: {
      translation: typeof dictionaryEn;
    };
  }
}
