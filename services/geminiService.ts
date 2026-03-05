import { GoogleGenAI, Type } from "@google/genai";
import { AppSettings, AIResponse, ChatMessage } from "../types";

// Define the schema for structured output to ensure valid JSON
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    answer: { type: Type.STRING, description: "The response text to show to the user." },
    options: { 
      type: Type.ARRAY, 
      items: { type: Type.STRING }, 
      description: "Suggested answer options for the user." 
    },
    reasoning: { type: Type.STRING, description: "Internal reasoning about the diagnosis state." },
    name: { type: Type.STRING, description: "User's name if known." },
    age: { type: Type.STRING, description: "User's age if known." },
    job: { type: Type.STRING, description: "User's job if known." },
    question_count: { type: Type.INTEGER, description: "Number of diagnostic questions asked." },
    mbti: {
      type: Type.OBJECT,
      description: "Final MBTI result. Only present when diagnosis is complete.",
      properties: {
        type: { type: Type.STRING, description: "The 4-letter MBTI code (e.g. ENTP)." },
        text: { type: Type.STRING, description: "Detailed description of the personality type." },
        breakdown: {
          type: Type.OBJECT,
          description: "Percentage breakdown by axis (E, N, T, P, etc).",
          properties: {
             E: { type: Type.STRING },
             I: { type: Type.STRING },
             N: { type: Type.STRING },
             S: { type: Type.STRING },
             T: { type: Type.STRING },
             F: { type: Type.STRING },
             J: { type: Type.STRING },
             P: { type: Type.STRING }
          }
        }
      }
    }
  },
  required: ["answer"]
};

// Helper to wait
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class GeminiService {
  private client: GoogleGenAI | null = null;
  private chatSession: any = null;
  private systemPrompt: string = '';

  initialize(apiKey: string) {
    if (!apiKey) return;
    this.client = new GoogleGenAI({ apiKey });
  }

  // Restore session from UI messages
  async resumeChat(settings: AppSettings, previousMessages: ChatMessage[]) {
    if (!this.client && settings.apiKey) {
        this.initialize(settings.apiKey);
    }
    if (!this.client) return;

    this.systemPrompt = settings.systemPrompt;

    // Convert UI messages to Gemini History format
    // Format: { role: 'user' | 'model', parts: [{ text: '...' }] }
    const history = previousMessages
      .filter(m => m.id !== 'system-no-key')
      .map(msg => ({
        role: msg.sender === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text }]
      }));

    this.chatSession = this.client.chats.create({
      model: settings.model,
      history: history,
      config: {
        temperature: settings.temperature,
        systemInstruction: this.systemPrompt,
        responseMimeType: "application/json",
        responseSchema: responseSchema, 
      },
    });
  }

  async startChat(settings: AppSettings, initialMessage?: string): Promise<AIResponse> {
    if (!this.client) throw new Error("Google API Key not set");

    try {
      this.systemPrompt = settings.systemPrompt;

      this.chatSession = this.client.chats.create({
        model: settings.model,
        config: {
          temperature: settings.temperature,
          systemInstruction: this.systemPrompt,
          responseMimeType: "application/json",
          responseSchema: responseSchema, 
        },
      });

      // Gemini needs a user prompt to start generating. 
      const msg = initialMessage || "Начни диагностику. Познакомься со мной.";
      return await this.sendMessage(msg);
    } catch (error) {
      console.error("Gemini Init Error:", error);
      throw error;
    }
  }

  async sendMessage(message: string): Promise<AIResponse> {
    if (!this.chatSession) throw new Error("Chat not initialized");

    let attempts = 0;
    const maxRetries = 5;
    let currentDelay = 2000; // Start with 2 seconds

    while (attempts < maxRetries) {
        try {
          const response = await this.chatSession.sendMessage({
            message: message
          });
          
          const text = response.text;
          if (!text) throw new Error("Empty response from AI");

          // Gemini with responseSchema usually returns valid JSON, but we safeguard
          try {
            return JSON.parse(text) as AIResponse;
          } catch (e) {
            // Fallback cleanup if somehow markdown leaks through
            const cleanJson = text.replace(/```json\n?|\n?```/g, "").trim();
            return JSON.parse(cleanJson) as AIResponse;
          }
        } catch (error) {
           attempts++;
           console.warn(`Gemini Connection Attempt ${attempts} failed. Retrying in ${currentDelay}ms...`, error);
   
           if (attempts >= maxRetries) {
              console.error("Gemini Final Failure:", error);
              return {
                answer: "Связь с Google AI нестабильна. Я пытался восстановить соединение, но не вышло. Пожалуйста, проверьте интернет.",
                reasoning: String(error)
              };
           }
   
           // Wait before retrying
           await delay(currentDelay);
           currentDelay *= 1.5; 
        }
    }

    return { answer: "Неизвестная ошибка" };
  }
}

export const geminiService = new GeminiService();