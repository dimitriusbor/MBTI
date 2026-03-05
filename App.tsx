import React, { useState, useEffect } from 'react';
import { ChatInterface } from './components/ChatInterface';
import { AdminPanel } from './components/AdminPanel';
import { Login } from './components/Login';
import { AppSettings } from './types';
import { DEFAULT_SETTINGS, LOCAL_STORAGE_KEY, GOOGLE_SCRIPTS_BACKEND_URL } from './constants';
import { loadSettingsFromCloud } from './services/sheetService';

const App: React.FC = () => {
  const [view, setView] = useState<'client' | 'admin'>('client');
  const [showLogin, setShowLogin] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);

  // Load settings on mount
  useEffect(() => {
    const initApp = async () => {
        // 1. Try loading from Cloud
        if (GOOGLE_SCRIPTS_BACKEND_URL) {
            try {
                const cloudSettings = await loadSettingsFromCloud(GOOGLE_SCRIPTS_BACKEND_URL);
                if (cloudSettings) {
                    setSettings({ ...DEFAULT_SETTINGS, ...cloudSettings });
                    setIsInitializing(false);
                    return; 
                }
            } catch (e) {
                console.error("Cloud load error", e);
            }
        }

        // 2. Fallback to LocalStorage
        const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
            setSettings(JSON.parse(saved));
        } else {
            // 3. Defaults (ensure script URL is set if constant exists)
            if (GOOGLE_SCRIPTS_BACKEND_URL) {
                setSettings(prev => ({ ...prev, sheetsScriptUrl: GOOGLE_SCRIPTS_BACKEND_URL }));
            }
        }
        
        setIsInitializing(false);
    };

    initApp();
  }, []);

  const handleSettingsChange = (newSettings: AppSettings) => {
    setSettings(newSettings);
  };

  const handleLogout = () => {
    setIsAdminAuthenticated(false);
    setView('client');
  };

  if (isInitializing) {
     return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
             <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        </div>
     );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col relative">
      
      {/* Navigation Bar */}
      <nav className="bg-white shadow-sm border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex-shrink-0 flex items-center">
              <span className="text-xl font-bold text-indigo-600 tracking-tight">MBTI <span className="text-slate-800">Диагностика</span></span>
            </div>
            <div>
              {view === 'client' ? (
                <button
                  onClick={() => setShowLogin(true)}
                  className="text-sm text-slate-500 hover:text-indigo-600 transition-colors font-medium px-4 py-2 rounded-lg hover:bg-slate-50"
                >
                  Кабинет админа
                </button>
              ) : (
                <button
                  onClick={() => setView('client')}
                  className="text-sm text-slate-500 hover:text-indigo-600 transition-colors font-medium px-4 py-2 rounded-lg hover:bg-slate-50"
                >
                  Вернуться к чату
                </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        {view === 'client' ? (
          <ChatInterface settings={settings} />
        ) : (
          isAdminAuthenticated ? (
            <AdminPanel onLogout={handleLogout} onSettingsChange={handleSettingsChange} />
          ) : (
            // Fallback
            <div className="text-center mt-20 text-slate-400">Доступ запрещен</div>
          )
        )}
      </main>

      {/* Login Modal */}
      {showLogin && (
        <Login
          settings={settings}
          onLoginSuccess={() => {
            setIsAdminAuthenticated(true);
            setView('admin');
            setShowLogin(false);
          }}
          onCancel={() => setShowLogin(false)}
        />
      )}
    </div>
  );
};

export default App;