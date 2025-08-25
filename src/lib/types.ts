// Custom node types and interfaces for workflow system
import React from 'react';

export type PortType = 'text' | 'json' | 'file' | 'stream' | 'image' | 'any';

export interface Port {
  id: string;
  type: PortType;
  required: boolean;
  description: string;
}

export interface InputPort extends Port {
  maxConnections: 1; // Always 1 per architecture rules
}

export interface OutputPort extends Port {
  maxConnections: number; // -1 = unlimited for fan-out
}

export interface Connection {
  id: string;
  source: string;    // sourceNodeId
  sourcePort: string; // sourcePortId  
  target: string;    // targetNodeId
  targetPort: string; // targetPortId
}

export interface NodeConfig {
  [key: string]: any;
}

// Port management operations
export interface PortOperation {
  type: 'add' | 'remove' | 'modify';
  portType: 'input' | 'output';
  port?: Port;
  portId?: string;
}

// Dynamic port configuration interface
export interface DynamicPortConfig {
  inputPattern?: string;  // e.g. 'text{n}' for text1, text2, text3...
  outputPattern?: string; // e.g. 'result{n}' for result1, result2...
  minInputs?: number;     // Minimum number of input ports
  maxInputs?: number;     // Maximum number of input ports (-1 for unlimited)
  minOutputs?: number;    // Minimum number of output ports
  maxOutputs?: number;    // Maximum number of output ports (-1 for unlimited)
}

// Custom node structure for the workflow system
export interface BaseNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: {
    label: string;
    inputPorts: InputPort[];
    outputPorts: OutputPort[];
    config: NodeConfig & { dynamicPortConfig?: DynamicPortConfig };
  };
  
  // Dynamic port management methods
  addInputPort?(port?: Partial<InputPort>, customPrefix?: string): string; // Returns new port ID
  addOutputPort?(port?: Partial<OutputPort>, customPrefix?: string): string; // Returns new port ID
  removeInputPort?(portId: string): boolean;
  removeOutputPort?(portId: string): boolean;
  updatePortConfig?(portId: string, updates: Partial<Port>): boolean;
  canAddInputPort?(): boolean;
  canAddOutputPort?(): boolean;
  canRemoveInputPort?(portId: string): boolean;
  canRemoveOutputPort?(portId: string): boolean;
  
  // Port discovery methods
  getInputPort?(portId: string): InputPort | undefined;
  getOutputPort?(portId: string): OutputPort | undefined;
  getRequiredInputPorts?(): InputPort[];
  getOptionalInputPorts?(): InputPort[];
  getRequiredOutputPorts?(): OutputPort[];
  getOptionalOutputPorts?(): OutputPort[];
  
  // Escape hatch for custom port logic
  addCustomInputPort?(port: Partial<InputPort> & { customLogic?: any }): string;
  addCustomOutputPort?(port: Partial<OutputPort> & { customLogic?: any }): string;
}

// Execution interfaces
export interface NodeData {
  [portId: string]: any;
}

export interface ExecutionContext {
  nodeId: string;
  inputs: NodeData;
  config: NodeConfig;
  updateConfig?: (updates: Partial<NodeConfig>) => void; // Optional callback to update config during execution
}

export interface ExecutionResult {
  success: boolean;
  outputs: NodeData;
  inputs?: NodeData;  // Track what inputs were provided to this node
  error?: string;
}

// Forward declaration for React component type
export interface NodeConfigProps {
  node: BaseNode;
  onConfigChange: (config: any) => void;
  executionResults?: Map<string, any>;
  workflow?: any;
}

export type NodeConfigComponent = React.ComponentType<NodeConfigProps>;

// Props for inline node components (rendered inside the node)
export interface NodeInlineProps {
  node: BaseNode;
  onConfigChange: (config: any) => void;
  executionResults?: Map<string, any>;
  workflow?: any;
  isCompact?: boolean; // For smaller inline display
}

export type NodeInlineComponent = React.ComponentType<NodeInlineProps>;

// UI metadata for WorkflowBuilder
export interface NodeUIDefinition {
  type: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  category: 'input' | 'output' | 'transform' | 'ai';
}

// Node executor base class
export abstract class NodeExecutor {
  abstract execute(context: ExecutionContext): Promise<ExecutionResult>;
  abstract getNodeDefinition(): Pick<BaseNode, 'type' | 'data'>;
  
  // Required: Return UI metadata for WorkflowBuilder
  abstract getUIDefinition(): NodeUIDefinition;
  
  // Optional: Return a custom configuration component for this node type
  getConfigComponent?(): NodeConfigComponent;
  
  // Optional: Return an inline component to be rendered within the node
  getInlineComponent?(): NodeInlineComponent;
  
  // Optional: Create a dynamic node instance with port management capabilities
  createDynamicNode?(nodeId: string, position: { x: number; y: number }): BaseNode;
  
  // Optional: Validate if a port operation is allowed for this node type
  validatePortOperation?(operation: PortOperation, node: BaseNode): boolean;
}

// Workflow structure
export interface Workflow {
  nodes: BaseNode[];
  connections: Connection[]; // Connections between nodes
}