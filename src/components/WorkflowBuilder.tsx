'use client';

import React, { useState, useRef, useEffect, useLayoutEffect, useReducer } from 'react';
import { BaseNode, Workflow, NodeExecutor } from '@/lib/types';
import { ExecutionEngine, ProgressUpdate, WorkflowEvent } from '@/lib/ExecutionEngine';
import { TextInputNodeExecutor } from '@/lib/nodes/TextInputNode';
import { TextOutputNodeExecutor } from '@/lib/nodes/TextOutputNode';
import { TextNodeExecutor } from '@/lib/nodes/TextNode';
import { CombineNodeExecutor } from '@/lib/nodes/CombineNode';
import { OllamaNodeExecutor } from '@/lib/nodes/OllamaNode';
import { CanvasController } from '@/lib/canvas/CanvasController';
import { MouseHelper } from '@/lib/canvas/MouseHelper';
import { initializeSettingsManager, getSettingsManager, logState, logRawEvent, AppSettings } from '@/lib/settings';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Settings, Play, Trash2, Plus, Sun, Moon, Brain, Type, Combine, MessageSquare } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { SettingsPanel } from '@/components/SettingsPanel';

interface NodeDefinition {
  type: string;
  label: string;
  description: string;
  createExecutor: () => NodeExecutor;
  icon: React.ComponentType<{ className?: string }>;
  category: 'input' | 'output' | 'transform' | 'ai';
}


const NODE_DEFINITIONS: NodeDefinition[] = [
  {
    type: 'text-input',
    label: 'Text Input',
    description: 'Static text input',
    createExecutor: () => new TextInputNodeExecutor(),
    icon: Type,
    category: 'input'
  },
  {
    type: 'text-output',
    label: 'Text Output',
    description: 'Display text results',
    createExecutor: () => new TextOutputNodeExecutor(),
    icon: MessageSquare,
    category: 'output'
  },
  {
    type: 'text',
    label: 'Text Node',
    description: 'Unified text input/output node',
    createExecutor: () => new TextNodeExecutor(),
    icon: Type,
    category: 'input'
  },
  {
    type: 'combine',
    label: 'Combine Text',
    description: 'Merge multiple text inputs',
    createExecutor: () => new CombineNodeExecutor(),
    icon: Combine,
    category: 'transform'
  },
  {
    type: 'ollama',
    label: 'Ollama AI',
    description: 'Local AI model processing',
    createExecutor: () => new OllamaNodeExecutor(),
    icon: Brain,
    category: 'ai'
  }
];

export default function WorkflowBuilder() {
  // Create ExecutionEngine and CanvasController with proper dependencies
  const [executionEngine] = useState(() => new ExecutionEngine());
  const [canvasController] = useState(() => new CanvasController(executionEngine));
  const [, forceRender] = useReducer(x => x + 1, 0);
  const [selectedNode, setSelectedNode] = useState<BaseNode | null>(null);
  const [executionResults, setExecutionResults] = useState<Map<string, any> | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const mouseHelperRef = useRef<MouseHelper | null>(null);
  const { theme, setTheme } = useTheme();

  // Initialize settings manager on client side
  useEffect(() => {
    const settingsManager = initializeSettingsManager();
    setSettings(settingsManager.getSettings());
    
    // Listen for settings changes
    const unsubscribe = settingsManager.subscribe((newSettings) => {
      setSettings(newSettings);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Get current state from canvas controller
  const canvasState = canvasController.getState();
  const workflow = canvasController.getWorkflow();
  
  // Update mouse helper whenever state changes (after any render)
  useEffect(() => {
    if (mouseHelperRef.current) {
      mouseHelperRef.current.updateNodes(canvasState.nodes);
    }
  });

  // Update selected node when workflow changes
  useEffect(() => {
    if (selectedNode) {
      const currentWorkflow = canvasController.getWorkflow();
      const updatedNode = currentWorkflow.nodes.find(n => n.id === selectedNode.id);
      if (updatedNode && JSON.stringify(updatedNode) !== JSON.stringify(selectedNode)) {
        setSelectedNode(updatedNode);
      }
    }
  }, [workflow, selectedNode]);

  // Force re-render when execution results change to update connection line positions
  // This ensures connection lines update when node bounds change due to execution status badges
  // Use useLayoutEffect to ensure DOM has been updated before recalculating connection positions
  useLayoutEffect(() => {
    forceRender();
  }, [executionResults]);

  // Initialize canvas controller and mouse helper
  useEffect(() => {
    if (!canvasRef.current || !settings) return;

    // Set up render callback
    canvasController.setRenderCallback(() => {
      forceRender();
    });

    // Set up selection callback to sync selected node with properties panel
    canvasController.setSelectionCallback((nodeId) => {
      if (nodeId) {
        const node = canvasController.getWorkflow().nodes.find(n => n.id === nodeId);
        if (node) {
          setSelectedNode(node);
        }
      } else {
        setSelectedNode(null);
      }
    });

    // Set canvas bounds
    const rect = canvasRef.current.getBoundingClientRect();
    canvasController.setViewportBounds({
      x: 0,
      y: 0,
      width: rect.width,
      height: rect.height,
    });

    // Sync canvas config with current settings
    if (!settings) return; // Wait for settings to load
    canvasController.updateConfig({
      snapToGrid: settings.canvas.snapToGrid,
      gridSize: settings.canvas.gridSize,
      showGrid: settings.canvas.showGrid
    });
    const transform = {
      zoom: canvasState.viewport.zoom,
      pan: canvasState.viewport.pan,
      screenToCanvas: (screenPoint: { x: number; y: number }) => ({
        x: (screenPoint.x - canvasState.viewport.pan.x) / canvasState.viewport.zoom,
        y: (screenPoint.y - canvasState.viewport.pan.y) / canvasState.viewport.zoom,
      }),
      canvasToScreen: (canvasPoint: { x: number; y: number }) => ({
        x: canvasPoint.x * canvasState.viewport.zoom + canvasState.viewport.pan.x,
        y: canvasPoint.y * canvasState.viewport.zoom + canvasState.viewport.pan.y,
      }),
      scaleValue: (value: number) => value * canvasState.viewport.zoom,
    };

    const mouseHelper = new MouseHelper(
      canvasRef.current,
      (interaction) => {
        // Log interactions handled by CanvasController for debugging only
        // (Actual state changes are logged within CanvasController methods)
        canvasController.handleInteraction(interaction);
      },
      transform,
      5
    );

    mouseHelper.updateNodes(canvasState.nodes);
    mouseHelperRef.current = mouseHelper;
    
    logState('MouseHelper initialized', {
      summary: `${canvasState.nodes.length} nodes`,
      nodeCount: canvasState.nodes.length,
      action: "initialized"
    });

    return () => {
      mouseHelper.destroy();
      mouseHelperRef.current = null;
    };
  }, [settings]); // Depend on settings loading

  const generateId = () => Math.random().toString(36).substr(2, 9);

  const createNodeFromDefinition = (definition: NodeDefinition, x: number, y: number): BaseNode => {
    // Don't log here - log will happen in CanvasController.addNode() based on ExecutionEngine success
    
    if (typeof definition.createExecutor !== 'function') {
      console.error('❌ createExecutor is not a function:', definition);
      throw new Error(`Invalid node definition for ${definition.type}: createExecutor is not a function`);
    }
    
    const executor = definition.createExecutor();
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

  const handleNodeCreate = (definition: NodeDefinition) => {
    // Create node at center of canvas
    const rect = canvasRef.current?.getBoundingClientRect();
    const centerX = rect ? rect.width / 2 : 400;
    const centerY = rect ? rect.height / 2 : 300;
    
    const node = createNodeFromDefinition(definition, centerX, centerY);
    canvasController.addNode(node);
    
    // Auto-select the newly created node
    canvasController.selectNode(node.id);
    setSelectedNode(node);
  };

  const handleNodeClick = (node: BaseNode) => {
    console.log('🎯 Node clicked:', node.id);
    setSelectedNode(node);
    canvasController.selectNode(node.id);
  };

  const handlePaletteDragStart = (e: React.DragEvent, template: NodeDefinition) => {
    // Don't serialize the template - just the type, we'll look it up later
    e.dataTransfer.setData('application/json', JSON.stringify({
      type: 'node-template',
      nodeType: template.type
    }));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    
    try {
      const data = JSON.parse(e.dataTransfer.getData('application/json'));
      if (data.type === 'node-template' && data.nodeType) {
        // Look up the template from NODE_DEFINITIONS
        const template = NODE_DEFINITIONS.find(t => t.type === data.nodeType);
        if (template) {
          const rect = canvasRef.current?.getBoundingClientRect();
          if (rect) {
            // Get drop position relative to canvas
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
            const node = createNodeFromDefinition(template, x, y);
            canvasController.addNode(node);
            
            // Auto-select the newly dropped node
            canvasController.selectNode(node.id);
            setSelectedNode(node);
          }
        }
      }
    } catch (error) {
      console.error('Failed to handle canvas drop:', error);
    }
  };

  const updateNodeConfig = (nodeId: string, config: any) => {
    const currentNode = canvasState.nodes.find(n => n.id === nodeId);
    if (currentNode) {
      const updatedNode = {
        ...currentNode,
        data: {
          ...currentNode.data,
          config: {
            ...currentNode.data.config,
            ...config
          }
        }
      };
      canvasController.updateNode(nodeId, updatedNode);
    }
  };

  const deleteNode = (nodeId: string) => {
    canvasController.removeNode(nodeId);
    if (selectedNode?.id === nodeId) {
      setSelectedNode(null);
    }
  };

  // Initialize ExecutionEngine with node executors
  useEffect(() => {
    // Register node executors with the engine
    executionEngine.registerNodeType('text-input', new TextInputNodeExecutor());
    executionEngine.registerNodeType('text-output', new TextOutputNodeExecutor());
    executionEngine.registerNodeType('text', new TextNodeExecutor());
    executionEngine.registerNodeType('combine', new CombineNodeExecutor());
    executionEngine.registerNodeType('ollama', new OllamaNodeExecutor());
    
    // Subscribe to progress updates
    const unsubscribeProgress = executionEngine.onProgress((update: ProgressUpdate) => {
      console.log('Execution progress:', update);
      // Future: Update UI with progress
    });
    
    return () => {
      unsubscribeProgress();
    };
  }, [executionEngine]);

  const executeWorkflow = async () => {
    setIsExecuting(true);
    setExecutionResults(null);

    try {
      // Execute the workflow stored in the engine
      const results = await executionEngine.executeWorkflow();
      setExecutionResults(results);
    } catch (error) {
      console.error('Execution failed:', error);
      alert('Execution failed: ' + String(error));
    } finally {
      setIsExecuting(false);
    }
  };

  const clearWorkflow = () => {
    executionEngine.clearWorkflow(); // Clear from engine, canvas will sync automatically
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
                        draggable
                        onClick={() => handleNodeCreate(template)}
                        onDragStart={(e) => handlePaletteDragStart(e, template)}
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
          style={{ cursor: canvasState.interaction.dragOperation ? 'grabbing' : 'default' }}
          onDragOver={handleCanvasDragOver}
          onDrop={handleCanvasDrop}
        >
          {/* Grid background (if enabled) */}
          {settings?.canvas.showGrid && (
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage: `
                  linear-gradient(to right, #000 1px, transparent 1px),
                  linear-gradient(to bottom, #000 1px, transparent 1px)
                `,
                backgroundSize: `${settings?.canvas.gridSize || 20}px ${settings?.canvas.gridSize || 20}px`,
              }}
            />
          )}
          
          {/* Selection Box */}
          {canvasState.interaction.selectionBox && (
            <div
              className="absolute border-2 border-primary bg-primary/10 pointer-events-none"
              style={{
                left: canvasState.interaction.selectionBox.x,
                top: canvasState.interaction.selectionBox.y,
                width: canvasState.interaction.selectionBox.width,
                height: canvasState.interaction.selectionBox.height,
              }}
            />
          )}

          {/* Connection Preview - Line from port to cursor */}
          {canvasState.interaction.connectionPreview && (() => {
            const preview = canvasState.interaction.connectionPreview;
            
            // Calculate line properties
            const dx = preview.currentPosition.x - preview.sourcePosition.x;
            const dy = preview.currentPosition.y - preview.sourcePosition.y;
            const length = Math.sqrt(dx * dx + dy * dy);
            const angle = Math.atan2(dy, dx) * (180 / Math.PI);
            const lineWidth = 2;

            return (
              <div
                className="absolute pointer-events-none z-50"
                style={{
                  left: preview.sourcePosition.x,
                  top: preview.sourcePosition.y - lineWidth / 2, // Center the line vertically
                  width: length,
                  height: lineWidth,
                  transformOrigin: '0 50%', // Start from left edge, center vertically
                  transform: `rotate(${angle}deg)`,
                  backgroundColor: preview.isValid 
                    ? 'rgba(34, 197, 94, 0.8)' 
                    : 'rgba(239, 68, 68, 0.8)',
                  boxShadow: preview.isValid 
                    ? '0 0 4px rgba(34, 197, 94, 0.4)' 
                    : '0 0 4px rgba(239, 68, 68, 0.4)',
                }}
              />
            );
          })()}

          {workflow.nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center text-muted-foreground">
                <Plus className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg">Click nodes in the palette to add them</p>
                <p className="text-sm mt-2">Drag nodes to move, click to select</p>
              </div>
            </div>
          )}

          {/* Render Nodes */}
          {workflow.nodes.map((node) => {
            const template = NODE_DEFINITIONS.find(t => t.type === node.type);
            const Icon = template?.icon || Type;
            const isSelected = canvasState.interaction.selectedNodes.includes(node.id);
            const isDragging = canvasState.interaction.dragOperation?.nodeIds.includes(node.id);
            
            // Check if node intersects with selection box for live highlighting
            const isInSelectionBox = canvasState.interaction.selectionBox && 
              canvasController.isNodeInRectangle(node, canvasState.interaction.selectionBox);
            
            return (
              <Card
                key={node.id}
                className={`absolute cursor-pointer min-w-48 transition-all select-none ${
                  isSelected
                    ? 'ring-2 ring-primary shadow-lg' 
                    : isInSelectionBox
                      ? 'ring-2 ring-blue-400 shadow-md' 
                      : 'hover:shadow-md'
                } ${
                  isDragging ? 'z-40' : 'z-10'
                }`}
                style={{
                  left: node.position.x,
                  top: node.position.y,
                  transform: 'translate(-50%, -50%)',
                  transition: isDragging ? 'none' : 'transform 0.2s ease',
                  pointerEvents: 'auto', // Ensure mouse events can reach this element
                }}
                data-node-id={node.id} // Add data attribute for hit testing
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-sm">{node.data.label}</CardTitle>
                  </div>
                  <CardDescription className="text-xs">ID: {node.id}</CardDescription>
                </CardHeader>
                <CardContent className="pt-0 space-y-1">
                  {/* Input Ports */}
                  {node.data.inputPorts.map((port) => {
                    const isConnectionTarget = canvasState.interaction.connectionPreview?.targetNodeId === node.id &&
                                               canvasState.interaction.connectionPreview?.targetPortId === port.id;
                    // CSS handles hover only - hover on hit area affects visual circle
                    const portClasses = `w-2 h-2 rounded-full transition-all border-2 border-chart-2/50 
                      group-hover:border-4 group-hover:border-chart-2`;
                    
                    return (
                      <div key={port.id} className="text-xs flex items-center">
                        {/* Port hit area - larger invisible target */}
                        <div 
                          className="group relative flex items-center justify-center w-6 h-6 mr-1 cursor-pointer"
                          data-port-id={port.id}
                          data-port-type="input"
                          data-node-id={node.id}
                        >
                          {/* Visual port circle */}
                          <div className={portClasses}></div>
                        </div>
                        <span className="text-muted-foreground">{port.id}</span>
                        <span className="ml-1 text-xs text-chart-2">({port.type})</span>
                      </div>
                    );
                  })}
                  
                  {/* Output Ports */}
                  {node.data.outputPorts.map((port) => {
                    const isConnectionSource = canvasState.interaction.connectionPreview?.sourceNodeId === node.id &&
                                               canvasState.interaction.connectionPreview?.sourcePortId === port.id;
                    // CSS handles hover only - hover on hit area affects visual circle
                    const portClasses = `w-2 h-2 rounded-full transition-all border-2 border-chart-1/50 
                      group-hover:border-4 group-hover:border-chart-1`;
                    
                    return (
                      <div key={port.id} className="text-xs flex items-center justify-end">
                        <span className="text-muted-foreground">{port.id}</span>
                        <span className="ml-1 text-xs text-chart-1">({port.type})</span>
                        {/* Port hit area - larger invisible target */}
                        <div 
                          className="group relative flex items-center justify-center w-6 h-6 ml-1 cursor-pointer"
                          data-port-id={port.id}
                          data-port-type="output"
                          data-node-id={node.id}
                        >
                          {/* Visual port circle */}
                          <div className={portClasses}></div>
                        </div>
                      </div>
                    );
                  })}

                  {executionResults && executionResults.has(node.id) && (() => {
                    const result = executionResults.get(node.id);
                    const isSuccess = result && result.success;
                    return (
                      <div className={`mt-2 px-2 py-1 rounded text-xs font-medium ${
                        isSuccess 
                          ? 'bg-chart-4/20 text-chart-4' 
                          : 'bg-red-500/20 text-red-400'
                      }`}>
                        {isSuccess ? '✓ Executed' : '✗ Failed'}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            );
          })}
          
          {/* Render Persistent Connections */}
          {workflow.connections.map((connection) => {
            const sourceNode = workflow.nodes.find(n => n.id === connection.source);
            const targetNode = workflow.nodes.find(n => n.id === connection.target);
            
            if (!sourceNode || !targetNode) return null;
            
            // Find port positions by querying DOM elements
            const sourceElement = document.querySelector(
              `[data-node-id="${connection.source}"][data-port-id="${connection.sourcePort}"][data-port-type="output"]`
            );
            const targetElement = document.querySelector(
              `[data-node-id="${connection.target}"][data-port-id="${connection.targetPort}"][data-port-type="input"]`
            );
            
            if (!sourceElement || !targetElement) return null;
            
            // Get visual circle positions
            const sourceCircle = sourceElement.querySelector('div');
            const targetCircle = targetElement.querySelector('div');
            
            if (!sourceCircle || !targetCircle) return null;
            
            const canvasElement = sourceElement.closest('.flex-1.relative');
            if (!canvasElement) return null;
            
            const canvasRect = canvasElement.getBoundingClientRect();
            const sourceRect = sourceCircle.getBoundingClientRect();
            const targetRect = targetCircle.getBoundingClientRect();
            
            // Calculate positions relative to canvas
            const sourcePos = {
              x: sourceRect.left + sourceRect.width / 2 - canvasRect.left,
              y: sourceRect.top + sourceRect.height / 2 - canvasRect.top,
            };
            const targetPos = {
              x: targetRect.left + targetRect.width / 2 - canvasRect.left,
              y: targetRect.top + targetRect.height / 2 - canvasRect.top,
            };
            
            // Calculate line properties
            const dx = targetPos.x - sourcePos.x;
            const dy = targetPos.y - sourcePos.y;
            const length = Math.sqrt(dx * dx + dy * dy);
            const angle = Math.atan2(dy, dx) * (180 / Math.PI);
            const lineWidth = 2;
            
            return (
              <div
                key={connection.id}
                className="absolute pointer-events-none z-50"
                style={{
                  left: sourcePos.x,
                  top: sourcePos.y - lineWidth / 2,
                  width: length,
                  height: lineWidth,
                  transformOrigin: '0 50%',
                  transform: `rotate(${angle}deg)`,
                  backgroundColor: 'rgba(34, 197, 94, 0.8)',
                  boxShadow: '0 0 4px rgba(34, 197, 94, 0.4)',
                }}
              />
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
                      executionResults={executionResults}
                      workflow={workflow}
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
                          <div className="font-mono text-xs text-primary">{nodeId}</div>
                          <div className="text-muted-foreground">
                            {result.success ? '✓ Success' : '✗ Failed'}
                            {result.error && (
                              <div className="text-red-400 mt-1 text-xs">
                                Error: {result.error}
                              </div>
                            )}
                          </div>
                          {result.success && result.outputs && Object.keys(result.outputs).length > 0 && (
                            <div className="mt-2 space-y-1">
                              {Object.entries(result.outputs).map(([outputKey, outputValue]) => (
                                <div key={outputKey} className="text-xs">
                                  <span className="text-muted-foreground font-mono">{outputKey}:</span>
                                  <div className="text-foreground bg-background/50 rounded px-2 py-1 mt-1 break-words">
                                    {typeof outputValue === 'string' ? outputValue : JSON.stringify(outputValue)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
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
  executionResults?: Map<string, any>;
  workflow?: any;
}

function NodeConfigForm({ node, onConfigChange, executionResults, workflow }: NodeConfigFormProps) {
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
      // Get the execution result to check for actual input value
      const result = executionResults?.get(node.id);
      
      // Check if this node has any incoming connections
      const hasInputConnection = workflow?.connections?.some((connection: any) => 
        connection.target === node.id && connection.targetPort === 'input'
      ) || false;
      
      const actualInputValue = result?.inputs?.input;
      
      // Show actual input value if available, otherwise show config text
      const displayValue = hasInputConnection && actualInputValue !== undefined 
        ? actualInputValue 
        : config.text || '';
      
      return (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Text Content</CardTitle>
            <CardDescription className="text-xs">
              {hasInputConnection 
                ? 'Current input value (editable)' 
                : 'Text to use when no input is connected'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              value={displayValue}
              onChange={(e) => handleChange('text', e.target.value)}
              placeholder={hasInputConnection 
                ? "Edit the current input value..." 
                : "Enter text content (used when no input connected)..."}
              rows={3}
            />
            {hasInputConnection && (
              <div className="text-xs text-muted-foreground mt-2">
                💡 This node is receiving input from a connection. You can edit the value above.
              </div>
            )}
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
              <OllamaModelSelect
                value={config.model || 'llama3.2:latest'}
                onChange={(model) => handleChange('model', model)}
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

interface OllamaModelSelectProps {
  value: string;
  onChange: (model: string) => void;
}

function OllamaModelSelect({ value, onChange }: OllamaModelSelectProps) {
  const [models, setModels] = useState<Array<{ name: string; size: number; modified_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchModels = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/ollama/models');
      const data = await response.json();
      
      if (data.success) {
        setModels(data.models);
      } else {
        setError(data.error || 'Failed to fetch models');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch models');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModels();
  }, []);

  const formatModelSize = (size: number) => {
    const gb = size / (1024 * 1024 * 1024);
    return gb >= 1 ? `${gb.toFixed(1)}GB` : `${(size / (1024 * 1024)).toFixed(0)}MB`;
  };

  if (error) {
    return (
      <div className="space-y-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Model name (e.g., llama3.2:latest)"
        />
        <div className="text-xs text-red-500">
          {error}
        </div>
        <Button
          onClick={fetchModels}
          variant="outline"
          size="sm"
          className="w-full"
        >
          Retry
        </Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-2">
        <Select disabled>
          <SelectTrigger>
            <SelectValue placeholder="Loading models..." />
          </SelectTrigger>
        </Select>
        <div className="text-xs text-muted-foreground">
          Fetching available models from Ollama...
        </div>
      </div>
    );
  }

  if (models.length === 0) {
    return (
      <div className="space-y-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Model name (e.g., llama3.2:latest)"
        />
        <div className="text-xs text-muted-foreground">
          No models found. Install a model with: ollama pull llama3.2
        </div>
        <Button
          onClick={fetchModels}
          variant="outline"
          size="sm"
          className="w-full"
        >
          Refresh
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="Select a model" />
        </SelectTrigger>
        <SelectContent>
          {models.map((model) => (
            <SelectItem key={model.name} value={model.name}>
              <div className="flex items-center justify-between w-full">
                <span>{model.name}</span>
                <span className="text-xs text-muted-foreground ml-2">
                  {formatModelSize(model.size)}
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{models.length} model{models.length !== 1 ? 's' : ''} available</span>
        <Button
          onClick={fetchModels}
          variant="ghost"
          size="sm"
          className="h-auto p-0 text-xs"
        >
          Refresh
        </Button>
      </div>
    </div>
  );
}