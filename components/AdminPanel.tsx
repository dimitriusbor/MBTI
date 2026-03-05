import React, { useState, useEffect } from 'react';
import { AppSettings } from '../types';
import { OPENAI_MODELS, GEMINI_MODELS, DEFAULT_SETTINGS, LOCAL_STORAGE_KEY, GOOGLE_SCRIPTS_BACKEND_URL, DEFAULT_RESULTS_SHEET_ID } from '../constants';
import { saveSettingsToCloud, sendTestRow } from '../services/sheetService';

interface AdminPanelProps {
  onLogout: () => void;
  onSettingsChange: (settings: AppSettings) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onLogout, onSettingsChange }) => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [saveStatus, setSaveStatus] = useState<string>('');
  const [testStatus, setTestStatus] = useState<string>('');
  // Auto-open help if no URL is configured globally or locally
  const [showScriptHelp, setShowScriptHelp] = useState(!GOOGLE_SCRIPTS_BACKEND_URL);
  const [copyFeedback, setCopyFeedback] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (!parsed.provider) parsed.provider = 'openai';
      
      // Ensure resultsSheetId exists if migrating from old version
      if (!parsed.resultsSheetId) parsed.resultsSheetId = DEFAULT_RESULTS_SHEET_ID;
      
      setSettings(parsed);
      
      if (parsed.sheetsScriptUrl) setShowScriptHelp(false);
    }
  }, []);

  const handleChange = (field: keyof AppSettings, value: any) => {
    setSettings(prev => {
        const newSettings = { ...prev, [field]: value };
        if (field === 'provider') {
            newSettings.model = value === 'openai' ? OPENAI_MODELS[0].value : GEMINI_MODELS[0].value;
        }
        return newSettings;
    });
  };

  const handleSave = async () => {
    // 1. Save locally
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings));
    onSettingsChange(settings);
    
    setSaveStatus('Сохранение...');

    // 2. Save to Cloud if URL is present (either in constants or settings)
    const targetUrl = GOOGLE_SCRIPTS_BACKEND_URL || settings.sheetsScriptUrl;
    
    if (targetUrl) {
        const success = await saveSettingsToCloud(targetUrl, settings);
        if (success) {
            setSaveStatus('Настройки сохранены в облаке и локально!');
        } else {
            setSaveStatus('Сохранено локально (Ошибка облака)');
        }
    } else {
        setSaveStatus('Сохранено только локально (нет URL скрипта)');
    }
    
    setTimeout(() => setSaveStatus(''), 3000);
  };

  const handleTestConnection = async () => {
      const url = GOOGLE_SCRIPTS_BACKEND_URL || settings.sheetsScriptUrl;
      if (!url) {
          setTestStatus('Ошибка: URL не введен');
          return;
      }
      setTestStatus('Отправка теста...');
      try {
          await sendTestRow(url);
          setTestStatus('Отправлено! Если в таблице пусто - проверьте ID таблицы в коде скрипта.');
      } catch (e) {
          setTestStatus('Ошибка отправки');
      }
  };

  // UPDATED SCRIPT CODE FOR STANDALONE MODE
  // Uses resultsSheetId from settings or defaults
  const scriptCode = `// Версия 6.0: Автономный скрипт (Correct IDs)

// --- НАСТРОЙКИ ---
// ID таблицы, куда скрипт будет записывать РЕЗУЛЬТАТЫ диагностики
// Берется из поля настроек "ID Таблицы Результатов"
var SHEET_ID = '${settings.resultsSheetId || DEFAULT_RESULTS_SHEET_ID}'; 
// -----------------

function doPost(e) {
  // Защита от ошибки при ручном запуске
  if (!e || !e.postData) {
    return ContentService.createTextOutput("Ошибка: Вы нажали 'Выполнить' вручную. Этот скрипт работает только автоматически.");
  }

  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action;
    
    // 1. Сохранение настроек (Хранятся внутри самого Скрипта, таблица не нужна)
    if (action === 'save_settings') {
      var props = PropertiesService.getScriptProperties();
      props.setProperty('APP_SETTINGS', JSON.stringify(data.payload));
      return ContentService.createTextOutput("Settings Saved");
    }
    
    // 2. Сохранение результатов диагностики (Подключаемся к таблице по ID)
    if (action === 'save_result') {
      if (!SHEET_ID || SHEET_ID.includes("ВНИМАНИЕ")) {
         return ContentService.createTextOutput("Error: SHEET_ID is invalid");
      }

      var ss = SpreadsheetApp.openById(SHEET_ID);
      
      // Пытаемся найти лист 'Results', если нет - создаем
      var sheet = ss.getSheetByName('Results');
      if (!sheet) {
        sheet = ss.insertSheet('Results');
        // Добавляем заголовки, если лист новый
        sheet.appendRow(['Дата', 'Имя', 'Возраст', 'Профессия', 'Кол-во вопросов', 'Тип MBTI']);
      }
      
      var p = data.payload;
      sheet.appendRow([p.timestamp, p.name, p.age, p.job, p.question_count, p.mbti]);
      return ContentService.createTextOutput("Result Saved");
    }
    
    return ContentService.createTextOutput("Unknown Action");
  } catch (error) {
    console.error(error);
    return ContentService.createTextOutput("Error: " + error.toString());
  }
}

function doGet(e) {
  // Загрузка настроек из памяти Скрипта
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty('APP_SETTINGS');
  return ContentService.createTextOutput(saved || '{}')
    .setMimeType(ContentService.MimeType.JSON);
}`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(scriptCode);
    setCopyFeedback('Скопировано!');
    setTimeout(() => setCopyFeedback(''), 2000);
  };

  const currentModels = settings.provider === 'google' ? GEMINI_MODELS : OPENAI_MODELS;

  return (
    <div className="max-w-4xl mx-auto p-6 bg-slate-800 rounded-xl shadow-sm border border-slate-700 my-8">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-semibold text-white">Настройки администратора</h2>
        <button 
          onClick={onLogout}
          className="text-sm text-red-400 hover:text-red-300 font-medium"
        >
          Выйти
        </button>
      </div>

      {!GOOGLE_SCRIPTS_BACKEND_URL && !settings.sheetsScriptUrl && (
        <div className="bg-indigo-900/30 border border-indigo-700 p-4 rounded-lg mb-6 animate-pulse">
            <p className="text-indigo-200 text-sm flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
                <b>Настройка:</b> Проверьте ID таблицы результатов, скопируйте новый код скрипта и сделайте Deploy.
            </p>
        </div>
      )}

      <div className="space-y-6">
        {/* Provider Selection */}
        <div className="p-4 bg-slate-700/50 rounded-lg border border-slate-600">
             <label className="block text-sm font-medium text-slate-300 mb-3">
                Выберите провайдера AI
             </label>
             <div className="flex gap-4">
                 <label className={`flex-1 cursor-pointer border rounded-lg p-3 transition-all ${settings.provider === 'openai' ? 'bg-indigo-600/20 border-indigo-500 ring-1 ring-indigo-500' : 'bg-slate-700 border-slate-600 hover:bg-slate-600'}`}>
                     <div className="flex items-center gap-3">
                         <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${settings.provider === 'openai' ? 'border-indigo-400' : 'border-slate-400'}`}>
                             {settings.provider === 'openai' && <div className="w-2 h-2 bg-indigo-400 rounded-full" />}
                         </div>
                         <span className="font-medium text-white">OpenAI</span>
                     </div>
                     <p className="text-xs text-slate-400 mt-2 ml-7">Платные модели GPT-4. Требуется баланс на счете.</p>
                     <input type="radio" name="provider" className="hidden" checked={settings.provider === 'openai'} onChange={() => handleChange('provider', 'openai')} />
                 </label>

                 <label className={`flex-1 cursor-pointer border rounded-lg p-3 transition-all ${settings.provider === 'google' ? 'bg-indigo-600/20 border-indigo-500 ring-1 ring-indigo-500' : 'bg-slate-700 border-slate-600 hover:bg-slate-600'}`}>
                     <div className="flex items-center gap-3">
                         <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${settings.provider === 'google' ? 'border-indigo-400' : 'border-slate-400'}`}>
                             {settings.provider === 'google' && <div className="w-2 h-2 bg-indigo-400 rounded-full" />}
                         </div>
                         <span className="font-medium text-white">Google Gemini</span>
                     </div>
                     <p className="text-xs text-slate-400 mt-2 ml-7">Модели Gemini. Есть бесплатный тариф.</p>
                     <input type="radio" name="provider" className="hidden" checked={settings.provider === 'google'} onChange={() => handleChange('provider', 'google')} />
                 </label>
             </div>
        </div>

        {/* API Key Section */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">
            API Ключ {settings.provider === 'google' ? '(Google AI Studio)' : '(OpenAI)'}
          </label>
          <input
            type="password"
            value={settings.apiKey}
            onChange={(e) => handleChange('apiKey', e.target.value)}
            placeholder={settings.provider === 'google' ? "AIzaSy..." : "sk-..."}
            className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:outline-none text-white placeholder-slate-400"
          />
          <p className="text-xs text-slate-400 mt-1">
            {settings.provider === 'google' 
                ? <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline">Получить бесплатный ключ в Google AI Studio</a> 
                : "Необходим для работы нейросети."}
          </p>
        </div>

        {/* Model Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">
              Модель AI
            </label>
            <select
              value={settings.model}
              onChange={(e) => handleChange('model', e.target.value)}
              className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:outline-none text-white"
            >
              {currentModels.map(m => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">
              Креативность (Temperature): {settings.temperature}
            </label>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={settings.temperature}
              onChange={(e) => handleChange('temperature', parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-600 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-slate-400 mt-1">
              <span>Точно (0)</span>
              <span>Креативно (2)</span>
            </div>
          </div>
        </div>

        {/* Prompt Editor */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">
            Системный промпт
          </label>
          <textarea
            value={settings.systemPrompt}
            onChange={(e) => handleChange('systemPrompt', e.target.value)}
            rows={10}
            className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:outline-none font-mono text-sm text-white placeholder-slate-400"
          />
        </div>

         {/* Google Sheets Config */}
         <div className="bg-slate-700/30 p-4 rounded-xl border border-slate-600">
          <h3 className="text-lg font-medium text-white mb-4">Настройка Google Таблиц</h3>
          
          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-1">
               1. ID Таблицы РЕЗУЛЬТАТОВ (куда сохранять ответы)
            </label>
            <input
                type="text"
                value={settings.resultsSheetId || ''}
                onChange={(e) => handleChange('resultsSheetId', e.target.value)}
                placeholder="1eK_kOqg2yiV0NqduOBI137gJ9a-JBlCD0s6Ipkhb854"
                className="w-full p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:outline-none text-white placeholder-slate-400 font-mono text-sm"
            />
            <p className="text-xs text-slate-400 mt-1">
               Скопируйте ID из адресной строки таблицы с результатами: https://docs.google.com/spreadsheets/d/<b className="text-white">ЭТОТ_ID</b>/edit
            </p>
          </div>

          <label className="block text-sm font-medium text-slate-300 mb-1">
             2. URL Скрипта (Web App URL)
          </label>
          <div className="flex gap-2">
            <input
                type="text"
                value={settings.sheetsScriptUrl || ''}
                onChange={(e) => handleChange('sheetsScriptUrl', e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:outline-none text-white placeholder-slate-400"
            />
            <button
                onClick={handleTestConnection}
                className="px-4 py-2 bg-slate-600 hover:bg-slate-500 text-white rounded-md transition-colors text-sm font-medium whitespace-nowrap"
            >
                Тестовая запись
            </button>
          </div>
          <div className="flex items-center justify-between mt-2">
             <div className="flex flex-col">
                 {testStatus && (
                     <p className={`text-xs font-bold mt-1 ${testStatus.includes('Ошибка') ? 'text-red-400' : 'text-green-400'}`}>
                         {testStatus}
                     </p>
                 )}
             </div>
             <button 
                onClick={() => setShowScriptHelp(!showScriptHelp)}
                className="text-xs text-indigo-400 hover:text-indigo-300 underline whitespace-nowrap ml-4"
             >
                {showScriptHelp ? 'Скрыть код скрипта' : 'Показать код скрипта'}
             </button>
          </div>

          {showScriptHelp && (
            <div className="mt-4 p-4 bg-slate-900/80 rounded-lg border border-slate-600 animate-fade-in">
                <p className="text-xs text-slate-300 mb-2 font-medium">
                    Инструкция:
                    <ol className="list-decimal list-inside mt-1 space-y-1 text-slate-400 font-normal">
                        <li>Убедитесь, что ID таблицы результатов указан верно (пункт 1).</li>
                        <li>Перейдите на <a href="https://script.google.com" target="_blank" className="text-indigo-400 underline">script.google.com</a>.</li>
                        <li>Вставьте код ниже (заменив всё содержимое).</li>
                        <li>Нажмите <b>Deploy &gt; New deployment</b>.</li>
                        <li>Тип: <b>Web app</b>. Access: <b>Anyone (Все)</b>.</li>
                        <li>Скопируйте полученный URL в поле "URL Скрипта".</li>
                    </ol>
                </p>
                <div className="relative group mt-2">
                    <button 
                      onClick={copyToClipboard}
                      className="absolute top-2 right-2 px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] rounded transition-colors z-10"
                    >
                      {copyFeedback || 'Копировать'}
                    </button>
                    <pre className="text-[10px] md:text-xs font-mono text-green-400 overflow-x-auto p-3 pt-8 bg-black rounded border border-slate-700 select-all whitespace-pre-wrap">
{scriptCode}
                    </pre>
                </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="pt-4 border-t border-slate-700 flex items-center gap-4">
          <button
            onClick={handleSave}
            className="px-6 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors font-medium shadow-sm"
          >
            Сохранить настройки
          </button>
          {saveStatus && (
            <span className="text-green-400 text-sm font-medium animate-pulse">
              {saveStatus}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};