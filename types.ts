// API and Chat Types
export enum Sender {
  User = 'user',
  Bot = 'bot',
}

export interface ChatMessage {
  id: string;
  text: string;
  sender: Sender;
  options?: string[]; // For buttons
  timestamp: number;
}

// The specific JSON structure expected from the AI - Flattened as per new requirements
export interface AIResponse {
  answer: string;
  options?: string[];
  reasoning?: string;
  // Flattened profile fields
  name?: string;
  age?: string | number;
  job?: string;
  question_count?: number;
  mbti?: MBTIResult;
}

export interface MBTIResult {
  type: string;
  text: string;
  breakdown?: {
    [key: string]: string;
  };
}

// App Configuration State
export interface AppSettings {
  provider: 'openai' | 'google'; // New field
  apiKey: string;
  model: string;
  temperature: number;
  systemPrompt: string;
  sheetsScriptUrl?: string; // URL for the Google Apps Script Web App (for writing results)
  passwordSheetId?: string; // Legacy field, now we use constant AUTH_SHEET_ID
  resultsSheetId?: string; // ID of the sheet to write results to
}

export const DEFAULT_SYSTEM_PROMPT = `Ты — профессиональный диагност MBTI. Твоя задача — определить тип личности пользователя через диалог.
Веди себя спокойно, эмпатично, профессионально.
В начале диалога ненавязчиво узнай имя, возраст и род деятельности, если пользователь сам не представился. Это важно для статистики.

Задавай вопросы по одному. В каждом вопросе MBTI предлагай два полярных утверждения.
Отвечай ВСЕГДА строго в формате JSON.

После завершения диагностики верни ответ строго в формате JSON:

{
  "answer": "Готово! Вот твой результат.",
  "options": [],
  "name": "<имя из профайла или 'Нет информации'>",
  "age": "<возраст из профайла или 'Нет информации'>",
  "job": "<должность из профайла или 'Нет информации'>",
  "question_count": <целое число>,
  "mbti": {
    "type": "ENTP",
    "text": "Ваш тип личности — ENTP\\n...",
    "breakdown": {
      "E": "75%",
      "N": "100%",
      "T": "66,6%",
      "P": "75%"
    }
  },
  "reasoning": "Финальный профайл, расчёты вероятностей, история вопросов"
}

Правила:
— name, age, job берутся из профайла блока Знакомства
— question_count = количество заданных вопросов диагностики
— question_count учитывает ТОЛЬКО вопросы блока Персонализированной диагностики
— дополнительные вопросы (если порог 75% не достигнут) входят в question_count
— после вывода результата опрос считается завершённым
— любой текст вне JSON запрещён`;