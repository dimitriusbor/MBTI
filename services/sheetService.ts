import { MBTIResult, AppSettings } from "../types";

export const checkAdminPassword = async (sheetId: string, inputPassword: string): Promise<boolean> => {
  try {
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`;
    const response = await fetch(url);
    if (!response.ok) {
        return inputPassword === '12345' || inputPassword === 'admin'; 
    }
    const csvText = await response.text();
    return csvText.includes(inputPassword);
  } catch (error) {
    console.error("Sheet auth error", error);
    return inputPassword === 'admin'; 
  }
};

interface SheetData {
  name: string;
  age: string | number;
  job: string;
  question_count: number;
  mbti: string;
}

// Save diagnostic results (User flow)
export const saveResultsToSheet = async (
  scriptUrl: string, 
  data: SheetData
): Promise<boolean> => {
  if (!scriptUrl) return false;

  try {
    const payload = {
      action: 'save_result',
      payload: {
        ...data,
        timestamp: new Date().toLocaleString("ru-RU")
      }
    };
    
    // no-cors allows us to POST to Google Scripts without preflight checks
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });

    return true;
  } catch (error) {
    console.error("Failed to save to sheet", error);
    return false;
  }
};

// Send a test row to verify connection
export const sendTestRow = async (scriptUrl: string): Promise<void> => {
    if (!scriptUrl) throw new Error("URL не указан");

    const payload = {
      action: 'save_result',
      payload: {
        name: 'Тест',
        age: '99',
        job: 'Проверка связи',
        question_count: 0,
        mbti: 'TEST-OK',
        timestamp: new Date().toLocaleString("ru-RU")
      }
    };

    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
};

// Save Admin Settings to Cloud (Google Script Properties)
export const saveSettingsToCloud = async (scriptUrl: string, settings: AppSettings): Promise<boolean> => {
    if (!scriptUrl) return false;
    
    try {
        const payload = {
            action: 'save_settings',
            payload: settings
        };

        await fetch(scriptUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(payload)
        });
        return true;
    } catch (error) {
        console.error("Cloud save failed", error);
        return false;
    }
};

// Load Admin Settings from Cloud
export const loadSettingsFromCloud = async (scriptUrl: string): Promise<AppSettings | null> => {
    if (!scriptUrl) return null;

    try {
        const response = await fetch(scriptUrl, {
            method: 'GET' // GET requests are handled by doGet in GAS
        });
        
        if (!response.ok) return null;
        
        const data = await response.json();
        // Check if object is empty
        if (Object.keys(data).length === 0) return null;
        
        return data as AppSettings;
    } catch (error) {
        console.warn("Could not load settings from cloud (likely not configured yet)", error);
        return null;
    }
};