'use client';

import React, { useState, useRef } from 'react';
import { BaseNode, Workflow } from '@/lib/types';
import { ExecutionEngine } from '@/lib/ExecutionEngine';
import { TextInputNodeExecutor } from '@/lib/nodes/TextInputNode';
import { TextOutputNodeExecutor } from '@/lib/nodes/TextOutputNode';
import { TextNodeExecutor } from '@/lib/nodes/TextNode';
import { CombineNodeExecutor } from '@/lib/nodes/CombineNode';
import { OllamaNodeExecutor } from '@/lib/nodes/OllamaNode';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Settings, Play, Trash2, Plus, Sun, Moon, Brain, Type, Combine, MessageSquare } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';

interface NodeDefinition {
  type: string;
  label: string;
  description: string;
  executor: any;
  icon: React.ComponentType<{ className?: string }>;
  category: 'input' | 'output' | 'transform' | 'ai';
}

const NODE_DEFINITIONS: NodeDefinition[] = [
  {
    type: 'text-input',
    label: 'Text Input',
    description: 'Static text input',
    executor: TextInputNodeExecutor,
    icon: Type,
    category: 'input'
  },
  {
    type: 'text-output',
    label: 'Text Output',
    description: 'Display text results',
    executor: TextOutputNodeExecutor,
    icon: MessageSquare,
    category: 'output'
  },
  {
    type: 'text',
    label: 'Text Node',
    description: 'Unified text input/output node',
    executor: TextNodeExecutor,
    icon: Type,
    category: 'input'
  },
  {
    type: 'combine',
    label: 'Combine Text',
    description: 'Merge multiple text inputs',
    executor: CombineNodeExecutor,
    icon: Combine,
    category: 'transform'
  },
  {
    type: 'ollama',
    label: 'Ollama AI',
    description: 'Local AI model processing',
    executor: OllamaNodeExecutor,
    icon: Brain,
    category: 'ai'
  }
];

export default function WorkflowBuilder() {
  const [workflow, setWorkflow] = useState<Workflow>({ nodes: [], connections: [] });
  const [selectedNode, setSelectedNode] = useState<BaseNode | null>(null);
  const [executionResults, setExecutionResults] = useState<Map<string, any> | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const { theme, setTheme } = useTheme();

  const generateId = () => Math.random().toString(36).substr(2, 9);

  const createNodeFromDefinition = (definition: NodeDefinition, x: number, y: number): BaseNode => {
    const executor = new definition.executor();
    const nodeDefinition = executor.getNodeDefinition();
    
    return {
      id: generateId(),
      type: definition.type,
      position: { x, y },
      data: {
        ...nodeDefinition.data,
        label: definition.label
      }
    };
  };


  const handleNodeClick = (node: BaseNode) => {
    setSelectedNode(node);
  };

  const updateNodeConfig = (nodeId: string, config: any) => {
    setWorkflow(prev => ({
      ...prev,
      nodes: prev.nodes.map(node => 
        node.id === nodeId 
          ? { ...node, data: { ...node.data, config: { ...node.data.config, ...config } } }
          : node
      )
    }));
  };

  const deleteNode = (nodeId: string) => {
    setWorkflow(prev => ({
      nodes: prev.nodes.filter(node => node.id !== nodeId),
      connections: prev.connections.filter(connection => connection.source !== nodeId && connection.target !== nodeId)
    }));
    if (selectedNode?.id === nodeId) {
      setSelectedNode(null);
    }
  };

  const executeWorkflow = async () => {
    setIsExecuting(true);
    setExecutionResults(null);

    try {
      const engine = new ExecutionEngine();
      
      // Register node executors
      engine.registerNodeType('text-input', new TextInputNodeExecutor());
      engine.registerNodeType('text-output', new TextOutputNodeExecutor());
      engine.registerNodeType('text', new TextNodeExecutor());
      engine.registerNodeType('combine', new CombineNodeExecutor());
      engine.registerNodeType('ollama', new OllamaNodeExecutor());

      const results = await engine.executeWorkflow(workflow);
      setExecutionResults(results);
    } catch (error) {
      console.error('Execution failed:', error);
      alert('Execution failed: ' + String(error));
    } finally {
      setIsExecuting(false);
    }
  };

  const clearWorkflow = () => {
    setWorkflow({ nodes: [], connections: [] });
    setSelectedNode(null);
    setExecutionResults(null);
  };

  return (
    <div className="h-screen flex bg-background">
      {/* Node Palette */}
      <div className="w-64 border-r bg-card">
        <div className="p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Nodes</h2>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowSettings(!showSettings)}
              >
                <Settings className="h-4 w-4" />
              </Button>
            </div>
          </div>
          
          <div className="space-y-4">
            {(['input', 'output', 'transform', 'ai'] as const).map(category => {
              const categoryNodes = NODE_DEFINITIONS.filter(template => template.category === category);
              if (categoryNodes.length === 0) return null;
              
              return (
                <div key={category}>
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    {category}
                  </h3>
                  <div className="space-y-1">
                    {categoryNodes.map((template) => (
                      <Card
                        key={template.type}
                        className="cursor-pointer hover:bg-accent transition-colors group"
                      >
                        <CardContent className="p-3">
                          <div className="flex items-center gap-2">
                            <template.icon className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                            <div className="flex-1">
                              <div className="font-medium text-sm">{template.label}</div>
                              <div className="text-xs text-muted-foreground">{template.description}</div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 space-y-2">
            <Button
              onClick={executeWorkflow}
              disabled={isExecuting || workflow.nodes.length === 0}
              className="w-full"
            >
              <Play className="w-4 h-4 mr-2" />
              {isExecuting ? 'Executing...' : 'Execute Workflow'}
            </Button>
            
            <Button
              onClick={clearWorkflow}
              variant="destructive"
              className="w-full"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Clear All
            </Button>
          </div>
        </div>
      </div>

      {/* Main Canvas */}
      <div className="flex-1 flex">
        <div
          ref={canvasRef}
          className="flex-1 relative bg-muted/20 overflow-hidden"
        >
          {workflow.nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center text-muted-foreground">
                <Plus className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg">Canvas ready for new drag system</p>
                <p className="text-sm mt-2">New mouse/drag handlers will be implemented here</p>
              </div>
            </div>
          )}

          {/* Render Nodes */}
          {workflow.nodes.map((node) => {
            const template = NODE_DEFINITIONS.find(t => t.type === node.type);
            const Icon = template?.icon || Type;
            
            return (
              <Card
                key={node.id}
                className={`absolute cursor-pointer min-w-48 transition-all ${
                  selectedNode?.id === node.id 
                    ? 'ring-2 ring-primary shadow-lg' 
                    : 'hover:shadow-md'
                }`}
                style={{
                  left: node.position.x,
                  top: node.position.y,
                  transform: 'translate(-50%, -50%)'
                }}
                onClick={() => handleNodeClick(node)}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-sm">{node.data.label}</CardTitle>
                  </div>
                  <CardDescription className="text-xs">ID: {node.id.slice(0, 8)}...</CardDescription>
                </CardHeader>
                <CardContent className="pt-0 space-y-1">
                  {/* Input Ports */}
                  {node.data.inputPorts.map((port) => (
                    <div key={port.id} className="text-xs flex items-center">
                      <div className="w-2 h-2 rounded-full mr-2 border-2 border-chart-2"></div>
                      <span className="text-muted-foreground">{port.id}</span>
                      <span className="ml-1 text-xs text-chart-2">({port.type})</span>
                    </div>
                  ))}
                  
                  {/* Output Ports */}
                  {node.data.outputPorts.map((port) => (
                    <div key={port.id} className="text-xs flex items-center justify-end">
                      <span className="text-muted-foreground">{port.id}</span>
                      <span className="ml-1 text-xs text-chart-1">({port.type})</span>
                      <div className="w-2 h-2 rounded-full ml-2 border-2 border-chart-1"></div>
                    </div>
                  ))}

                  {executionResults && executionResults.has(node.id) && (
                    <div className="mt-2 px-2 py-1 bg-chart-4/20 text-chart-4 rounded text-xs font-medium">
                      ✓ Executed
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Properties Panel */}
        <div className="w-80 border-l bg-card">
          <div className="p-4 h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Properties</h2>
            </div>
            
            <div className="flex-1 space-y-4">
              {selectedNode ? (
                <>
                  <Card className="border-l-4 border-l-primary">
                    <CardHeader className="pb-2">
                      <div className="flex items-center gap-2">
                        {(() => {
                          const template = NODE_DEFINITIONS.find(t => t.type === selectedNode.type);
                          const Icon = template?.icon || Type;
                          return <Icon className="h-4 w-4 text-primary" />;
                        })()}
                        <CardTitle className="text-sm">{selectedNode.data.label}</CardTitle>
                      </div>
                      <CardDescription className="space-y-1">
                        <span className="block">Type: <span className="font-mono text-xs">{selectedNode.type}</span></span>
                        <span className="block">ID: <span className="font-mono text-xs">{selectedNode.id}</span></span>
                      </CardDescription>
                    </CardHeader>
                  </Card>

                  {/* Configuration Form */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Configuration</h3>
                    <NodeConfigForm
                      node={selectedNode}
                      onConfigChange={(config) => updateNodeConfig(selectedNode.id, config)}
                    />
                  </div>

                  <div className="pt-4 border-t">
                    <Button
                      onClick={() => deleteNode(selectedNode.id)}
                      variant="destructive"
                      size="sm"
                      className="w-full"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete Node
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center h-32 text-center">
                  <Settings className="h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-muted-foreground text-sm">Select a node to edit its properties</p>
                </div>
              )}
            </div>

            {/* Execution Results */}
            {executionResults && (
              <div className="pt-4 mt-4 border-t">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">Results</h3>
                <Card>
                  <CardContent className="p-3 max-h-40 overflow-y-auto">
                    <div className="text-xs space-y-2">
                      {Array.from(executionResults.entries()).map(([nodeId, result]) => (
                        <div key={nodeId} className="p-2 rounded bg-muted/50">
                          <div className="font-mono text-xs text-primary">{nodeId.slice(0, 8)}...</div>
                          <div className="text-muted-foreground">
                            {result.success ? '✓ Success' : '✗ Failed'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <SettingsPanel onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
}

interface NodeConfigFormProps {
  node: BaseNode;
  onConfigChange: (config: any) => void;
}

function NodeConfigForm({ node, onConfigChange }: NodeConfigFormProps) {
  const config = node.data.config;

  const handleChange = (key: string, value: any) => {
    onConfigChange({ [key]: value });
  };

  switch (node.type) {
    case 'text-input':
      return (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Text Content</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={config.text || ''}
              onChange={(e) => handleChange('text', e.target.value)}
              placeholder="Enter text content..."
              rows={3}
            />
          </CardContent>
        </Card>
      );

    case 'text':
      return (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Text Content</CardTitle>
            <CardDescription className="text-xs">
              Text to use when no input is connected
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              value={config.text || ''}
              onChange={(e) => handleChange('text', e.target.value)}
              placeholder="Enter text content (used when no input connected)..."
              rows={3}
            />
          </CardContent>
        </Card>
      );

    case 'ollama':
      return (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">AI Model Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Model</label>
              <Input
                value={config.model || 'llama3.2:latest'}
                onChange={(e) => handleChange('model', e.target.value)}
                placeholder="Model name"
              />
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">Temperature</label>
              <Input
                type="number"
                step="0.1"
                min="0"
                max="2"
                value={config.temperature || 0.7}
                onChange={(e) => handleChange('temperature', parseFloat(e.target.value))}
              />
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">Max Tokens</label>
              <Input
                type="number"
                min="1"
                value={config.max_tokens || 2000}
                onChange={(e) => handleChange('max_tokens', parseInt(e.target.value))}
              />
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">System Prompt</label>
              <Textarea
                value={config.system_prompt || ''}
                onChange={(e) => handleChange('system_prompt', e.target.value)}
                placeholder="System prompt..."
                rows={2}
              />
            </div>
          </CardContent>
        </Card>
      );

    case 'combine':
      return (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Combine Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Mode</label>
              <Select value={config.mode || 'join'} onValueChange={(value) => handleChange('mode', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="join">Join with Separator</SelectItem>
                  <SelectItem value="concat">Concatenate</SelectItem>
                  <SelectItem value="template">Template</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            {config.mode === 'join' && (
              <div>
                <label className="text-sm font-medium mb-2 block">Separator</label>
                <Input
                  value={config.separator || ' '}
                  onChange={(e) => handleChange('separator', e.target.value)}
                  placeholder="Separator"
                />
              </div>
            )}
          </CardContent>
        </Card>
      );

    default:
      return (
        <Card>
          <CardContent className="text-sm text-muted-foreground p-4">
            No configuration options for this node type.
          </CardContent>
        </Card>
      );
  }
}

interface SettingsPanelProps {
  onClose: () => void;
}

function SettingsPanel({ onClose }: SettingsPanelProps) {
  const [testResults, setTestResults] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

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

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <Card className="w-[600px] max-h-[80vh] overflow-hidden">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Developer Settings</CardTitle>
            <Button variant="ghost" size="icon" onClick={onClose}>
              ✕
            </Button>
          </div>
          <CardDescription>
            Test the node execution engine and workflow functionality
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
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
            >
              Dynamic Ports
            </Button>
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
        </CardContent>
      </Card>
    </div>
  );
}