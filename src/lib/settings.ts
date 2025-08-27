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
  ollama: {
    endpoint: string;
  };
}

// Default settings
const defaultSettings: AppSettings = {
  logging: {
    enabled: true,
    categories: {
      rawEvents: false,
      stateChanges: false,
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
  },
  ollama: {
    endpoint: 'localhost'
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

// Global settings instance - will be initialized in React component
let settingsManagerInstance: SettingsManager | null = null;

export function getSettingsManager(): SettingsManager | null {
  return settingsManagerInstance;
}

export function initializeSettingsManager(): SettingsManager {
  if (!settingsManagerInstance) {
    settingsManagerInstance = new SettingsManager();
  }
  return settingsManagerInstance;
}

// Logging utilities
export type LogCategory = keyof LoggingSettings['categories'];

export class Logger {
  static log(category: LogCategory, message: string, ...args: any[]): void {
    const manager = getSettingsManager();
    if (!manager) return; // Not initialized yet
    
    const settings = manager.getSettings().logging;
    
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
      case 'verbose':
        // Structured logging format with consistent object structure
        if (args.length > 0) {
          console.log(`${prefix} ${message}`, ...args);
        } else {
          console.log(`${prefix} ${message}`);
        }
        break;
    }
  }

  static group(category: LogCategory, title: string): void {
    const manager = getSettingsManager();
    if (!manager) return;
    
    const settings = manager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      const timestamp = new Date().toISOString().substr(11, 12); // HH:MM:SS.mmm
      console.group(`[${timestamp}] [${category.toUpperCase()}] ${title}`);
    }
  }

  static groupCollapsed(category: LogCategory, title: string): void {
    const manager = getSettingsManager();
    if (!manager) return;
    
    const settings = manager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      const timestamp = new Date().toISOString().substr(11, 12); // HH:MM:SS.mmm
      console.groupCollapsed(`[${timestamp}] [${category.toUpperCase()}] ${title}`);
    }
  }

  static groupEnd(category: LogCategory): void {
    const manager = getSettingsManager();
    if (!manager) return;
    
    const settings = manager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      console.groupEnd();
    }
  }

  static time(category: LogCategory, label: string): void {
    const manager = getSettingsManager();
    if (!manager) return;
    
    const settings = manager.getSettings().logging;
    if (settings.enabled && settings.categories[category]) {
      console.time(`[${category.toUpperCase()}] ${label}`);
    }
  }

  static timeEnd(category: LogCategory, label: string): void {
    const manager = getSettingsManager();
    if (!manager) return;
    
    const settings = manager.getSettings().logging;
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

// Test function to demonstrate different logging approaches
export const testLoggingStyles = () => {
  console.log('=== LOGGING STYLE COMPARISON ===\n');
  
  // Test data
  const testData = {
    nodeId: 'abc123def',
    finalPosition: { x: 651, y: 157 },
    snappedToGrid: true,
    nodeCount: 3,
    duration: 250,
    startTime: '01:41:20.714'
  };

  // Option 1: Single log with complex object
  console.log('📄 OPTION 1: Single log with expandable object');
  console.log(`[${testData.startTime}] [STATECHANGES] Drag completed`, {
    summary: `${testData.nodeCount} node(s) to (${testData.finalPosition.x}, ${testData.finalPosition.y})`,
    details: { 
      finalPosition: testData.finalPosition, 
      snappedToGrid: testData.snappedToGrid,
      nodeId: testData.nodeId 
    },
    metadata: { 
      nodeCount: testData.nodeCount, 
      duration: `${testData.duration}ms`,
      timestamp: testData.startTime
    }
  });

  // Option 2: Structured logging object
  console.log('\n📊 OPTION 2: Structured logging object');
  console.log(`[${testData.startTime}] [STATECHANGES] Drag Operation`, {
    action: "completed",
    summary: `${testData.nodeCount} node(s) to (${testData.finalPosition.x}, ${testData.finalPosition.y})`,
    position: testData.finalPosition,
    snapped: testData.snappedToGrid,
    nodeId: testData.nodeId,
    _meta: { 
      nodeCount: testData.nodeCount,
      startTime: testData.startTime, 
      duration: `${testData.duration}ms` 
    }
  });

  // Option 3: Console.table for structured data
  console.log('\n📋 OPTION 3: Console.table approach');
  console.log(`[${testData.startTime}] [STATECHANGES] Drag completed - ${testData.nodeCount} node(s)`);
  console.table({
    'Final Position': `(${testData.finalPosition.x}, ${testData.finalPosition.y})`,
    'Snapped to Grid': testData.snappedToGrid ? 'Yes' : 'No',
    'Node ID': testData.nodeId,
    'Duration': `${testData.duration}ms`,
    'Node Count': testData.nodeCount
  });

  console.log('\n=== END COMPARISON ===');
};

// Ollama URL utility
export function buildOllamaUrl(endpoint: string): string {
  const trimmed = endpoint.trim();
  
  // Return as-is if it already has protocol
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  
  // Check if it has a port
  const hasPort = trimmed.includes(':');
  const baseUrl = hasPort ? trimmed : `${trimmed}:11434`;
  
  return `http://${baseUrl}`;
}

// Get Ollama URL from current settings
export function getOllamaUrl(): string {
  const manager = getSettingsManager();
  if (!manager) {
    return 'http://localhost:11434'; // Fallback
  }
  
  const settings = manager.getSettings();
  return buildOllamaUrl(settings.ollama.endpoint);
}