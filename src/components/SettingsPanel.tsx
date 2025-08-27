// Enhanced Settings Panel with logging controls and existing test functionality

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { X, Settings, TestTube, Activity, Grid, Mouse, Brain } from 'lucide-react';
import { getSettingsManager, AppSettings, LoggingSettings, testLoggingStyles, buildOllamaUrl } from '@/lib/settings';

interface SettingsPanelProps {
  onClose: () => void;
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [testResults, setTestResults] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'logging' | 'canvas' | 'performance' | 'ollama' | 'tests'>('logging');
  const [connectionTestResult, setConnectionTestResult] = useState<string>('');

  useEffect(() => {
    const settingsManager = getSettingsManager();
    if (!settingsManager) return;
    
    setSettings(settingsManager.getSettings());
    const unsubscribe = settingsManager.subscribe(setSettings);
    return unsubscribe;
  }, []);

  const updateLoggingSetting = (key: keyof LoggingSettings, value: any) => {
    const settingsManager = getSettingsManager();
    if (!settingsManager) return;
    settingsManager.updateLoggingSettings({ [key]: value });
  };

  const updateLoggingCategory = (category: keyof LoggingSettings['categories'], enabled: boolean) => {
    const settingsManager = getSettingsManager();
    if (!settingsManager) return;
    settingsManager.updateLoggingCategory(category, enabled);
  };

  const updateCanvasSetting = (key: keyof AppSettings['canvas'], value: any) => {
    const settingsManager = getSettingsManager();
    if (!settingsManager || !settings) return;
    settingsManager.updateSettings({
      canvas: { ...settings.canvas, [key]: value }
    });
  };

  const updatePerformanceSetting = (key: keyof AppSettings['performance'], value: any) => {
    const settingsManager = getSettingsManager();
    if (!settingsManager || !settings) return;
    settingsManager.updateSettings({
      performance: { ...settings.performance, [key]: value }
    });
  };

  const updateOllamaSetting = (key: keyof AppSettings['ollama'], value: any) => {
    const settingsManager = getSettingsManager();
    if (!settingsManager || !settings) return;
    settingsManager.updateSettings({
      ollama: { ...settings.ollama, [key]: value }
    });
  };

  const resetToDefaults = () => {
    getSettingsManager()?.reset();
  };

  const testOllamaConnection = async () => {
    setConnectionTestResult('Testing connection...');
    try {
      const ollamaUrl = buildOllamaUrl(settings?.ollama.endpoint || 'localhost');
      const response = await fetch(`${ollamaUrl}/api/tags`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const modelCount = data.models?.length || 0;
      setConnectionTestResult(`✅ Connected! Found ${modelCount} model(s)`);
    } catch (error) {
      setConnectionTestResult(`❌ Connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const runTest = async (testType: 'simple' | 'combine' | 'textnode' | 'ollama' | 'dynamic-ports') => {
    setIsLoading(true);
    setTestResults(`Running ${testType} workflow test...\n`);
    
    try {
      const { testSimpleWorkflow, testCombineWorkflow, testOllamaWorkflow, testTextNodeWorkflow } = await import('@/lib/test-workflow');
      const { testDynamicPorts } = await import('@/lib/test-dynamic-ports');
      
      // Capture console output
      const originalLog = console.log;
      const originalError = console.error;
      let output = '';
      
      console.log = (...args) => {
        output += args.join(' ') + '\n';
        originalLog(...args);
      };
      
      console.error = (...args) => {
        output += 'ERROR: ' + args.join(' ') + '\n';
        originalError(...args);
      };

      if (testType === 'simple') {
        await testSimpleWorkflow();
      } else if (testType === 'combine') {
        await testCombineWorkflow();
      } else if (testType === 'textnode') {
        await testTextNodeWorkflow();
      } else if (testType === 'dynamic-ports') {
        await testDynamicPorts();
      } else {
        await testOllamaWorkflow();
      }
      
      // Restore console
      console.log = originalLog;
      console.error = originalError;
      
      setTestResults(output + '\n✅ Test completed successfully!');
    } catch (error) {
      setTestResults(prev => prev + '\n❌ Test failed: ' + String(error));
    } finally {
      setIsLoading(false);
    }
  };

  const renderLoggingSettings = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium">Enable Logging</div>
          <div className="text-sm text-muted-foreground">Global logging on/off switch</div>
        </div>
        <Switch
          checked={settings.logging.enabled}
          onCheckedChange={(checked) => updateLoggingSetting('enabled', checked)}
        />
      </div>

      <Separator />

      <div>
        <div className="font-medium mb-2">Verbosity Level</div>
        <Select
          value={settings.logging.verbosity}
          onValueChange={(value) => updateLoggingSetting('verbosity', value)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="minimal">Minimal - Messages only</SelectItem>
            <SelectItem value="normal">Normal - Messages + data</SelectItem>
            <SelectItem value="verbose">Verbose - Full details</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Separator />

      <div>
        <div className="font-medium mb-3">Logging Categories</div>
        <div className="space-y-3">
          {Object.entries(settings.logging.categories).map(([category, enabled]) => (
            <div key={category} className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium capitalize">
                  {category.replace(/([A-Z])/g, ' $1').toLowerCase()}
                </div>
                <div className="text-xs text-muted-foreground">
                  {getCategoryDescription(category as keyof LoggingSettings['categories'])}
                </div>
              </div>
              <Switch
                checked={enabled}
                onCheckedChange={(checked) => updateLoggingCategory(category as keyof LoggingSettings['categories'], checked)}
                disabled={!settings.logging.enabled}
              />
            </div>
          ))}
        </div>
      </div>

      <Separator />

      <div>
        <div className="font-medium mb-2">Logging Style Test</div>
        <Button
          onClick={testLoggingStyles}
          variant="outline"
          size="sm"
          className="w-full"
        >
          Test Different Logging Styles
        </Button>
        <div className="text-xs text-muted-foreground mt-1">
          Compare expandable object vs structured vs table formats in console
        </div>
      </div>
    </div>
  );

  const renderCanvasSettings = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium">Snap to Grid</div>
          <div className="text-sm text-muted-foreground">Automatically align nodes to grid</div>
        </div>
        <Switch
          checked={settings.canvas.snapToGrid}
          onCheckedChange={(checked) => updateCanvasSetting('snapToGrid', checked)}
        />
      </div>

      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium">Show Grid</div>
          <div className="text-sm text-muted-foreground">Display grid lines on canvas</div>
        </div>
        <Switch
          checked={settings.canvas.showGrid}
          onCheckedChange={(checked) => updateCanvasSetting('showGrid', checked)}
        />
      </div>

      <div>
        <div className="font-medium mb-2">Grid Size</div>
        <Input
          type="number"
          min="10"
          max="50"
          value={settings.canvas.gridSize}
          onChange={(e) => updateCanvasSetting('gridSize', parseInt(e.target.value))}
          className="w-20"
        />
        <div className="text-xs text-muted-foreground mt-1">Pixels between grid lines</div>
      </div>
    </div>
  );

  const renderPerformanceSettings = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium">Enable Throttling</div>
          <div className="text-sm text-muted-foreground">Limit mouse event frequency for performance</div>
        </div>
        <Switch
          checked={settings.performance.enableThrottling}
          onCheckedChange={(checked) => updatePerformanceSetting('enableThrottling', checked)}
        />
      </div>

      <div>
        <div className="text-sm text-muted-foreground">
          Mouse events now use requestAnimationFrame for optimal performance
        </div>
      </div>
    </div>
  );

  const renderOllamaSettings = () => (
    <div className="space-y-4">
      <div>
        <div className="font-medium mb-2">Ollama Host</div>
        <Input
          value={settings.ollama.endpoint}
          onChange={(e) => updateOllamaSetting('endpoint', e.target.value)}
          placeholder="localhost or 192.168.1.100 or 192.168.1.100:8080"
          className="mb-2"
        />
        <div className="text-xs text-muted-foreground space-y-1">
          <p><strong>Examples:</strong></p>
          <p>• <code>localhost</code> - Local Ollama (default port 11434)</p>
          <p>• <code>192.168.1.100</code> - Remote IP (default port 11434)</p>
          <p>• <code>192.168.1.100:8080</code> - Remote IP with custom port</p>
        </div>
      </div>

      <div>
        <div className="font-medium mb-2">Connection Test</div>
        <Button
          onClick={testOllamaConnection}
          variant="outline"
          size="sm"
          className="w-full mb-2"
        >
          Test Connection
        </Button>
        {connectionTestResult && (
          <div className="text-xs p-2 rounded bg-muted">
            {connectionTestResult}
          </div>
        )}
      </div>

      <Separator />

      <div className="space-y-2">
        <div className="font-medium">Setup Instructions</div>
        <div className="text-xs text-muted-foreground space-y-1">
          <p><strong>For Local Development:</strong></p>
          <p>• Use &ldquo;localhost&rdquo; as the host</p>
          <p>• Start Ollama: <code>ollama serve</code></p>
          
          <p className="pt-2"><strong>For Remote Access:</strong></p>
          <p>• Enable &ldquo;Expose Ollama to the network&rdquo; in Ollama settings</p>
          <p>• Use your computer's IP address as the host</p>
          <p>• May need to set OLLAMA_ORIGINS environment variable</p>
        </div>
      </div>

      <div>
        <div className="text-xs text-muted-foreground">
          <strong>Generated URL:</strong> {buildOllamaUrl(settings.ollama.endpoint)}
        </div>
      </div>
    </div>
  );

  const renderTestSettings = () => (
    <div className="space-y-4">
      <div>
        <div className="font-medium mb-3">Workflow Tests</div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            onClick={() => runTest('simple')}
            disabled={isLoading}
            variant="outline"
            size="sm"
          >
            Simple Test
          </Button>
          <Button
            onClick={() => runTest('combine')}
            disabled={isLoading}
            variant="outline"
            size="sm"
          >
            Combine Test
          </Button>
          <Button
            onClick={() => runTest('textnode')}
            disabled={isLoading}
            variant="outline"
            size="sm"
          >
            TextNode Test
          </Button>
          <Button
            onClick={() => runTest('ollama')}
            disabled={isLoading}
            variant="outline"
            size="sm"
          >
            Ollama Test
          </Button>
          <Button
            onClick={() => runTest('dynamic-ports')}
            disabled={isLoading}
            variant="outline"
            size="sm"
            className="col-span-2"
          >
            Dynamic Ports Test
          </Button>
        </div>
      </div>

      {testResults && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Test Output</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="text-xs whitespace-pre-wrap max-h-60 overflow-y-auto bg-muted p-2 rounded">
              {testResults}
            </pre>
          </CardContent>
        </Card>
      )}
      
      <div className="text-xs text-muted-foreground space-y-1">
        <p><strong>Simple Test:</strong> TextInput → TextOutput</p>
        <p><strong>Combine Test:</strong> TextInput1 + TextInput2 → CombineNode → TextOutput</p>
        <p><strong>Ollama Test:</strong> TextInput → OllamaAI → TextOutput (requires Ollama running)</p>
        <p><strong>Dynamic Ports:</strong> Tests adding/removing ports on nodes and execution</p>
      </div>
    </div>
  );

  if (!settings) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <Card className="w-full max-w-4xl max-h-[80vh] mx-4">
          <CardContent className="p-6 flex items-center justify-center">
            <div className="text-center">
              <Settings className="h-8 w-8 mx-auto mb-2 animate-spin" />
              <p>Loading settings...</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <Card className="w-[700px] max-h-[85vh] overflow-hidden">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              <CardTitle>NodeLLM Settings</CardTitle>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <CardDescription>
            Configure logging, canvas behavior, Ollama connection, and run tests
          </CardDescription>
        </CardHeader>

        <div className="flex">
          {/* Tab Navigation */}
          <div className="w-48 border-r bg-muted/30 p-2">
            <div className="space-y-1">
              {[
                { id: 'logging', label: 'Logging', icon: Activity },
                { id: 'canvas', label: 'Canvas', icon: Grid },
                { id: 'performance', label: 'Performance', icon: Mouse },
                { id: 'ollama', label: 'Ollama', icon: Brain },
                { id: 'tests', label: 'Tests', icon: TestTube },
              ].map(({ id, label, icon: Icon }) => (
                <Button
                  key={id}
                  variant={activeTab === id ? 'secondary' : 'ghost'}
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => setActiveTab(id as any)}
                >
                  <Icon className="h-4 w-4 mr-2" />
                  {label}
                </Button>
              ))}
            </div>

            <Separator className="my-4" />

            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={resetToDefaults}
            >
              Reset to Defaults
            </Button>
          </div>

          {/* Tab Content */}
          <div className="flex-1 p-6 max-h-[70vh] overflow-y-auto">
            {activeTab === 'logging' && renderLoggingSettings()}
            {activeTab === 'canvas' && renderCanvasSettings()}
            {activeTab === 'performance' && renderPerformanceSettings()}
            {activeTab === 'ollama' && renderOllamaSettings()}
            {activeTab === 'tests' && renderTestSettings()}
          </div>
        </div>
      </Card>
    </div>
  );
}

function getCategoryDescription(category: keyof LoggingSettings['categories']): string {
  const descriptions = {
    rawEvents: 'Mouse clicks, drags, and raw input events',
    stateChanges: 'Drag started/ended, connections made, node selection, etc.',
    performance: 'Performance timing and optimization metrics',
  };
  
  return descriptions[category] || 'System logging';
}