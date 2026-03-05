import React, { useState, useEffect, useRef } from 'react';
import { openaiService } from '../services/openaiService';
import { geminiService } from '../services/geminiService';
import { saveResultsToSheet } from '../services/sheetService';
import { ChatMessage, Sender, AppSettings, AIResponse } from '../types';
import { CHAT_STORAGE_KEY } from '../constants';

interface ChatInterfaceProps {
  settings: AppSettings;
}

export const ChatInterface: React.FC<ChatInterfaceProps> = ({ settings }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [finalResult, setFinalResult] = useState<AIResponse | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const hasRestored = useRef(false);

  const getActiveService = () => {
    return settings.provider === 'google' ? geminiService : openaiService;
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 1. Save State to LocalStorage on updates
  useEffect(() => {
    if (hasStarted) {
      const stateToSave = {
        messages,
        finalResult,
        hasStarted,
        timestamp: Date.now()
      };
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(stateToSave));
    }
  }, [messages, finalResult, hasStarted]);

  // 2. Load State from LocalStorage on mount
  useEffect(() => {
    const restoreSession = async () => {
        if (hasRestored.current) return;
        hasRestored.current = true;

        const saved = localStorage.getItem(CHAT_STORAGE_KEY);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                
                // Only restore if valid data exists
                if (parsed.hasStarted && parsed.messages.length > 0) {
                    setMessages(parsed.messages);
                    setHasStarted(true);
                    setFinalResult(parsed.finalResult || null);

                    // If the test was in progress (not finished), we need to reconnect the AI
                    if (!parsed.finalResult && settings.apiKey) {
                        const service = getActiveService();
                        // Reconstruct the hidden session in the service
                        await service.resumeChat(settings, parsed.messages);
                    }
                    console.log("Session restored from local storage");
                }
            } catch (e) {
                console.error("Failed to restore session", e);
                localStorage.removeItem(CHAT_STORAGE_KEY);
            }
        }
    };

    // We wait for settings to have an API key if possible, but basic restore can happen anytime
    restoreSession();
  }, [settings.apiKey]); // Re-check if apiKey becomes available later

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, hasStarted]);

  const startTest = async () => {
    setHasStarted(true);

    if (!settings.apiKey) {
      setMessages([{
          id: 'system-no-key',
          text: "Добро пожаловать! \n\nДля начала диагностики необходимо настроить систему. Пожалуйста, перейдите в Кабинет админа и укажите API ключ.",
          sender: Sender.Bot,
          timestamp: Date.now()
      }]);
      return;
    }

    const service = getActiveService();
    service.initialize(settings.apiKey);

    setIsLoading(true);
    try {
      const response = await service.startChat(settings);
      handleAIResponse(response);
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        text: `Не удалось подключиться к ${settings.provider === 'google' ? 'Google Gemini' : 'OpenAI'}. Проверьте настройки и ключ.`,
        sender: Sender.Bot,
        timestamp: Date.now()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAIResponse = (response: AIResponse) => {
    setMessages(prev => {
        const filtered = prev.filter(m => m.id !== 'system-no-key');
        
        if (response.mbti) {
             return filtered;
        }
        
        const newMessage: ChatMessage = {
            id: Date.now().toString(),
            text: response.answer,
            sender: Sender.Bot,
            options: response.options,
            timestamp: Date.now(),
        };
        return [...filtered, newMessage];
    });

    if (response.mbti) {
      setFinalResult(response);
      
      if (settings.sheetsScriptUrl) {
        saveResultsToSheet(settings.sheetsScriptUrl, {
            name: response.name || 'Нет информации',
            age: response.age || 'Нет информации',
            job: response.job || 'Нет информации',
            question_count: response.question_count || 0,
            mbti: response.mbti.text
        });
      }

      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 500);
    }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;

    if (!settings.apiKey) {
         setMessages(prev => [...prev, {
            id: Date.now().toString(),
            text: text,
            sender: Sender.User,
            timestamp: Date.now()
         }, {
            id: (Date.now() + 1).toString(),
            text: "API ключ отсутствует. Пожалуйста, настройте его в панели администратора.",
            sender: Sender.Bot,
            timestamp: Date.now()
         }]);
         setInputValue('');
         return;
    }

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      text: text,
      sender: Sender.User,
      timestamp: Date.now(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInputValue('');
    setIsLoading(true);

    try {
      const service = getActiveService();
      const response = await service.sendMessage(text);
      handleAIResponse(response);
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        text: "Извините, произошла ошибка. Попробуйте еще раз.",
        sender: Sender.Bot,
        timestamp: Date.now()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  // Layout Logic:
  // Mobile + No Result: Fixed Height (screen - nav) to prevent collapse.
  // Mobile + Result: Auto Height to allow scrolling to result.
  // Desktop: Always Fixed Height (internal scroll).
  const containerHeightClass = !finalResult 
    ? 'h-[calc(100vh-100px)] lg:h-[calc(100vh-80px)]' // Mobile fixed
    : 'h-auto lg:h-[calc(100vh-80px)]';               // Mobile auto (scrollable)

  return (
    <div className={`flex flex-col lg:flex-row ${containerHeightClass} max-w-7xl mx-auto gap-6 p-4`}>
      
      {/* LEFT: Chat Block */}
      <div className={`flex-1 flex flex-col bg-white shadow-lg rounded-2xl overflow-hidden border border-slate-100 relative 
        ${!finalResult ? 'h-full' : 'min-h-[500px] lg:h-full'} 
      `}>
          {/* Header */}
          <div className="bg-slate-50/80 backdrop-blur-sm border-b border-slate-100 p-4 flex items-center justify-between z-10 sticky top-0">
            <div className="flex items-center gap-2">
               <div className={`w-2 h-2 rounded-full ${isLoading ? 'bg-yellow-400 animate-bounce' : 'bg-green-500 animate-pulse'}`}></div>
               <h1 className="text-sm font-bold text-slate-700 uppercase tracking-wider">Чат диагностики</h1>
            </div>
          </div>

          {/* Messages List Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar bg-slate-50/30 relative">
            {!hasStarted ? (
               // Start Screen - Now centered properly because container has height
               <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-white/50 backdrop-blur-[2px]">
                    <div className="w-24 h-24 bg-white rounded-3xl shadow-lg shadow-indigo-100 border border-indigo-50 flex items-center justify-center mb-8 transform hover:scale-105 transition-transform duration-300">
                        <span className="text-5xl animate-pulse">✨</span>
                    </div>
                    <h2 className="text-3xl font-extrabold text-slate-800 mb-4 tracking-tight">
                        Узнайте свой тип личности
                    </h2>
                    <p className="text-slate-500 max-w-md mb-10 leading-relaxed text-lg">
                        Пройдите профессиональную MBTI-диагностику в формате живого диалога с AI-психологом.
                    </p>
                    <button
                        onClick={startTest}
                        className="group relative inline-flex items-center justify-center px-10 py-4 font-bold text-white transition-all duration-200 bg-indigo-600 rounded-2xl hover:bg-indigo-700 hover:shadow-xl hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-600 active:scale-95"
                    >
                        <span className="mr-3 text-lg">Начать тест</span>
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 transition-transform group-hover:translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                    </button>
               </div>
            ) : (
                // Chat Messages
                <>
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.sender === Sender.User ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[85%] px-6 py-4 rounded-2xl text-base leading-relaxed shadow-sm whitespace-pre-wrap ${
                            msg.sender === Sender.User
                              ? 'bg-indigo-600 text-white rounded-tr-none'
                              : 'bg-white text-slate-800 border border-slate-100 rounded-tl-none'
                          }`}
                        >
                          {msg.text}
                        </div>

                        {/* Options Buttons */}
                        {msg.sender === Sender.Bot && 
                         msg.options && 
                         msg.options.length > 0 && 
                         msg.id === messages[messages.length - 1].id && 
                         !finalResult && (
                          <div className="mt-4 flex flex-col sm:flex-row gap-3 w-full max-w-[85%] animate-fade-in-up">
                            {msg.options.map((option, idx) => (
                              <button
                                key={idx}
                                onClick={() => sendMessage(option)}
                                disabled={isLoading}
                                className="flex-1 px-5 py-3 bg-white border border-indigo-100 text-indigo-600 rounded-xl hover:bg-indigo-50 hover:border-indigo-200 transition-all text-sm font-semibold shadow-sm hover:shadow-md text-left"
                              >
                               {option}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    
                    {isLoading && (
                      <div className="flex items-start">
                         <div className="bg-white px-5 py-4 rounded-2xl rounded-tl-none border border-slate-100 shadow-sm flex gap-1">
                            <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{animationDelay: '0s'}}></div>
                            <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                            <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{animationDelay: '0.4s'}}></div>
                         </div>
                      </div>
                    )}
                </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          {hasStarted && (!messages.length || !messages[messages.length - 1].options || messages[messages.length - 1].options?.length === 0) && !finalResult && (
            <div className="p-4 bg-white border-t border-slate-100">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(inputValue);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Введите ваш ответ"
                  disabled={isLoading}
                  className="flex-1 px-5 py-4 bg-slate-50 rounded-2xl focus:outline-none text-slate-700 placeholder-slate-400 transition-all"
                />
                <button
                  type="submit"
                  disabled={isLoading || !inputValue.trim()}
                  className="px-5 py-4 bg-[#8B8BF5] text-white rounded-2xl hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                  </svg>
                </button>
              </form>
            </div>
          )}
      </div>

      {/* RIGHT: Result Block */}
      <div 
        ref={resultRef}
        className={`
            lg:w-[400px] xl:w-[450px] shrink-0
            bg-white shadow-lg rounded-2xl overflow-hidden border border-slate-100
            transition-all duration-700 ease-in-out
            ${!finalResult ? 'hidden lg:flex' : 'flex'} 
            flex-col
            ${finalResult ? 'opacity-100 ring-2 ring-indigo-500/30' : 'opacity-100'}
        `}
      >
         {/* HEADER */}
         <div className="bg-white border-b border-slate-100 p-5">
            <h2 className="text-sm font-bold text-slate-700 uppercase tracking-widest flex items-center gap-3">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 text-slate-700">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
                </svg>
                 ИТОГОВЫЙ РЕЗУЛЬТАТ
            </h2>
         </div>

         <div className="flex-1 overflow-y-auto p-6 custom-scrollbar relative bg-white">
            {finalResult ? (
                <div className="animate-fade-in space-y-6">
                     {/* MBTI Type */}
                     <div className="text-center p-4 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl border border-indigo-100">
                        <h3 className="text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600 mb-2">
                            {finalResult.mbti?.type}
                        </h3>
                         <div className="w-12 h-1 bg-indigo-200 mx-auto rounded-full mb-3"></div>
                        <div className="text-slate-700 text-sm leading-relaxed whitespace-pre-wrap">
                            {finalResult.mbti?.text}
                        </div>
                     </div>

                     {/* Breakdown */}
                     {finalResult.mbti?.breakdown && (
                        <div className="bg-white rounded-xl border border-slate-100 p-4 shadow-sm">
                            <h4 className="text-xs font-bold text-slate-400 uppercase mb-4 tracking-wider">Шкалы личности</h4>
                            <div className="space-y-4">
                                {Object.entries(finalResult.mbti.breakdown).map(([key, val]) => {
                                    const value = String(val);
                                    return (
                                        <div key={key}>
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="font-bold text-slate-700 text-sm">{key}</span>
                                                <span className="text-xs font-mono text-indigo-600 font-medium bg-indigo-50 px-2 py-0.5 rounded">{value}</span>
                                            </div>
                                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                                <div 
                                                    className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-1000" 
                                                    style={{width: value.includes('%') ? value : '50%'}}
                                                ></div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                     )}
                </div>
            ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-8">
                    {/* Animated Placeholder */}
                    <div className="relative w-32 h-32 mb-6 flex items-center justify-center group">
                         {/* Background Glow */}
                         <div className="absolute inset-0 bg-indigo-100/50 rounded-full blur-2xl animate-pulse"></div>
                         
                         {/* Floating Document */}
                         <div className="relative animate-float">
                              <div className="w-20 h-24 bg-white rounded-2xl border-2 border-indigo-50 shadow-lg shadow-indigo-100/50 flex flex-col p-4 gap-3 transform -rotate-3 transition-transform group-hover:rotate-0">
                                   {/* Content lines */}
                                   <div className="w-8 h-2 bg-indigo-100 rounded-full"></div>
                                   <div className="space-y-2">
                                       <div className="w-full h-1.5 bg-slate-50 rounded-full animate-[pulse_2s_infinite]"></div>
                                       <div className="w-5/6 h-1.5 bg-slate-50 rounded-full animate-[pulse_2s_infinite_200ms]"></div>
                                       <div className="w-full h-1.5 bg-slate-50 rounded-full animate-[pulse_2s_infinite_400ms]"></div>
                                   </div>
                                   {/* Bottom graphic */}
                                   <div className="mt-auto flex justify-end">
                                       <div className="w-6 h-6 rounded-full bg-indigo-50 flex items-center justify-center">
                                            <div className="w-2 h-2 bg-indigo-400 rounded-full animate-ping"></div>
                                       </div>
                                   </div>
                              </div>
                              
                              {/* Decorative elements behind */}
                              <div className="absolute -z-10 top-2 -right-2 w-20 h-24 bg-indigo-50 rounded-2xl border border-indigo-100 transform rotate-6 opacity-50"></div>
                         </div>
                    </div>

                    <h3 className="text-lg font-medium text-[#8B8BF5] mb-2">Итоговый результат</h3>
                    <p className="text-slate-400 text-sm">
                        Появится здесь после завершения диалога
                    </p>
                </div>
            )}
         </div>
      </div>

    </div>
  );
};