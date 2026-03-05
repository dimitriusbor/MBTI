import React, { useState } from 'react';
import { checkAdminPassword } from '../services/sheetService';
import { AppSettings } from '../types';
import { AUTH_SHEET_ID } from '../constants';

interface LoginProps {
  settings: AppSettings;
  onLoginSuccess: () => void;
  onCancel: () => void;
}

export const Login: React.FC<LoginProps> = ({ settings, onLoginSuccess, onCancel }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (username.toLowerCase() !== 'root') {
      setError('Неверное имя пользователя');
      setLoading(false);
      return;
    }

    try {
      // Always use the hardcoded AUTH_SHEET_ID to prevent settings corruption from locking users out
      const isValid = await checkAdminPassword(
        AUTH_SHEET_ID, 
        password
      );
      
      if (isValid) {
        onLoginSuccess();
      } else {
        setError('Неверный пароль');
      }
    } catch (err) {
      setError('Ошибка аутентификации');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 rounded-xl shadow-2xl p-8 max-w-md w-full animate-fade-in-up border border-slate-700">
        <h2 className="text-2xl font-bold text-white mb-6 text-center">Вход в админку</h2>
        
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Логин</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none text-white placeholder-slate-400"
              placeholder="root"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Пароль</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none text-white placeholder-slate-400"
              placeholder="••••••"
            />
          </div>

          {error && (
            <div className="text-red-400 text-sm text-center bg-red-900/30 border border-red-800 p-2 rounded">
              {error}
            </div>
          )}

          <div className="flex gap-3 mt-6">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-3 text-slate-300 bg-slate-700 hover:bg-slate-600 rounded-lg font-medium transition-colors"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-3 text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg font-medium transition-colors disabled:opacity-70"
            >
              {loading ? 'Проверка...' : 'Войти'}
            </button>
          </div>
        </form>
        <div className="mt-4 text-xs text-center text-slate-500">
           Пароль сверяется с Google Таблицей
        </div>
      </div>
    </div>
  );
};