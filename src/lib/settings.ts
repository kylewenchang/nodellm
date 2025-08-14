// Centralized settings and logging system for NodeLLM

export interface LoggingSettings {
  enabled: boolean;
  categories: {
    rawEvents: boolean;
    stateChanges: boolean;
    performance: boolean;
  };
  verbosity: 'minimal' | 'normal' | 'verbose';
}

export interface AppSettings {
  logging: LoggingSettings;
  canvas: {
    snapToGrid: boolean;
    gridSize: number;
    showGrid: boolean;
  };
  performance: {
    enableThrottling: boolean;
  };
}

// Default settings
const defaultSettings: AppSettings = {
  logging: {
    enabled: true,
    categories: {
      rawEvents: false,
      stateChanges: true,
      performance: false,
    },
    verbosity: 'normal'
  },
  canvas: {
    snapToGrid: true,
    gridSize: 20,
    showGrid: false,
  },
  performance: {
    enableThrottling: true, // Keep for potential future use
  }
};

// Settings manager
class SettingsManager {
  private settings: AppSettings;
  private listeners: Set<(settings: AppSettings) => void> = new Set();

  constructor() {
    // Load from localStorage if available, otherwise use defaults
    this.settings = this.loadSettings();
  }

  private loadSettings(): AppSettings {
    try {
      const stored = localStorage.getItem('nodellm-settings');
      if (stored) {
        const parsed = JSON.parse(stored);
        // Merge with defaults to handle new settings
        return { ...defaultSettings, ...parsed };
      }
    } catch (error) {
      console.warn('Failed to load settings from localStorage:', error);
    }
    return { ...defaultSettings };
  }

  private saveSettings(): void {
    try {
      localStorage.setItem('nodellm-settings', JSON.stringify(this.settings));
    } catch (error) {
      console.warn('Failed to save settings to localStorage:', error);
    }
  }

  getSettings(): AppSettings {
    return { ...this.settings };
  }

  updateSettings(updates: Partial<AppSettings>): void {
    this.settings = { ...this.settings, ...updates };
    this.saveSettings();
    this.notifyListeners();
  }

  updateLoggingSettings(updates: Partial<LoggingSettings>): void {
    this.settings.logging = { ...this.settings.logging, ...updates };
    this.saveSettings();
    this.notifyListeners();
  }

  updateLoggingCategory(category: keyof LoggingSettings['categories'], enabled: boolean): void {
    this.settings.logging.categories[category] = enabled;
    this.saveSettings();
    this.notifyListeners();
  }

  subscribe(listener: (settings: AppSettings) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => listener(this.getSettings()));
  }

  reset(): void {
    this.settings = { ...defaultSettings };
    this.saveSettings();
    this.notifyListeners();
  }
}

// Global settings instance
export const settingsManager = new SettingsManager();

// Logging utilities
export type LogCategory = keyof LoggingSettings['categories'];

export class Logger {
  static log(category: LogCategory, message: string, ...args: any[]): void {
    const settings = settingsManager.getSettings().logging;
    
    if (!settings.enabled || !settings.categories[category]) {
      return;
    }

    const timestamp = new Date().toISOString().substr(11, 12); // HH:MM:SS.mmm
    const prefix = `[${timestamp}] [${category.toUpperCase()}]`;
    
    switch (settings.verbosity) {
      case 'minimal':
        console.log(`${prefix} ${message}`);
        break;
      case 'normal':
        console.log(`${prefix} ${message}`, ...args);
        break;
      case 'verbose':
        console.log(`${prefix} ${message}`, ...args);
        if (args.length > 0) {
          console.log('  └─ Details:', args);
        }
        break;
    }
  }

  static group(category: LogCategory, title: string): void {
    const settings = settingsManager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      console.group(`[${category.toUpperCase()}] ${title}`);
    }
  }

  static groupCollapsed(category: LogCategory, title: string): void {
    const settings = settingsManager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      console.groupCollapsed(`[${category.toUpperCase()}] ${title}`);
    }
  }

  static groupEnd(category: LogCategory): void {
    const settings = settingsManager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      console.groupEnd();
    }
  }

  static time(category: LogCategory, label: string): void {
    const settings = settingsManager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      console.time(`[${category.toUpperCase()}] ${label}`);
    }
  }

  static timeEnd(category: LogCategory, label: string): void {
    const settings = settingsManager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      console.timeEnd(`[${category.toUpperCase()}] ${label}`);
    }
  }
}

// Convenience logging functions
export const logRawEvent = (message: string, ...args: any[]) => Logger.log('rawEvents', message, ...args);
export const logState = (message: string, ...args: any[]) => Logger.log('stateChanges', message, ...args);
export const logPerformance = (message: string, ...args: any[]) => Logger.log('performance', message, ...args);

// Legacy aliases for backward compatibility (will be removed)
export const logDrag = (message: string, ...args: any[]) => Logger.log('stateChanges', message, ...args);
export const logMouse = (message: string, ...args: any[]) => Logger.log('rawEvents', message, ...args);
export const logConnection = (message: string, ...args: any[]) => Logger.log('stateChanges', message, ...args);
export const logViewport = (message: string, ...args: any[]) => Logger.log('stateChanges', message, ...args);