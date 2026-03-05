import { AppSettings, DEFAULT_SYSTEM_PROMPT } from './types';

// ВАЖНО: Вставьте сюда URL вашего веб-приложения Google Apps Script (который вы получили после Deploy скрипта).
// Это ОБЯЗАТЕЛЬНО для того, чтобы настройки (ключи, промпты) сохранялись и загружались для всех пользователей.
// Пример: 'https://script.google.com/macros/s/pK.../exec'
export const GOOGLE_SCRIPTS_BACKEND_URL = 'https://script.google.com/macros/s/AKfycbz_TRu_OpebrVac6QEolDHqN9IoavJq4EcQnHRzn64u8aKVn3rTs2sk5e-qh5OkuII/exec'; 

// Таблица с паролями (для входа в админку)
export const AUTH_SHEET_ID = '18XcFWC20af_d1nsnwAVSmZuNZap2yr5TI2iD6_yJeHk';

// Таблица для записи результатов (по умолчанию)
export const DEFAULT_RESULTS_SHEET_ID = '1eK_kOqg2yiV0NqduOBI137gJ9a-JBlCD0s6Ipkhb854';

export const OPENAI_MODELS = [
  { value: 'gpt-5.2', label: 'GPT-5.2' },
  { value: 'gpt-5.1', label: 'GPT-5.1' },
  { value: 'gpt-5', label: 'GPT-5' },
  { value: 'gpt-5-mini', label: 'GPT-5 Mini' },
  { value: 'gpt-5-nano', label: 'GPT-5 Nano' },
  { value: 'gpt-4.1', label: 'GPT-4.1' },
  { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
  { value: 'gpt-4.1-nano', label: 'GPT-4.1 Nano' },
  { value: 'gpt-4o', label: 'GPT-4o' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
];

export const GEMINI_MODELS = [
  { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash (Fast & Free Tier)' },
  { value: 'gemini-2.0-flash-lite-preview-02-05', label: 'Gemini 2.0 Flash Lite' },
  { value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' },
  { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  provider: 'openai',
  apiKey: '', 
  model: 'gpt-4o',
  temperature: 0.7,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  // Отделяем ID таблицы результатов от паролей
  resultsSheetId: DEFAULT_RESULTS_SHEET_ID,
  sheetsScriptUrl: '', 
};

export const LOCAL_STORAGE_KEY = 'mbti_app_settings';
export const CHAT_STORAGE_KEY = 'mbti_chat_state_v1';