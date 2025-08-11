// Custom node types and interfaces for workflow system

export type PortType = 'text' | 'json' | 'file' | 'stream' | 'any';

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

// Custom node structure for the workflow system
export interface BaseNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: {
    label: string;
    inputPorts: InputPort[];
    outputPorts: OutputPort[];
    config: NodeConfig;
  };
}

// Execution interfaces
export interface NodeData {
  [portId: string]: any;
}

export interface ExecutionContext {
  nodeId: string;
  inputs: NodeData;
  config: NodeConfig;
}

export interface ExecutionResult {
  success: boolean;
  outputs: NodeData;
  error?: string;
}

// Node executor base class
export abstract class NodeExecutor {
  abstract execute(context: ExecutionContext): Promise<ExecutionResult>;
  abstract getNodeDefinition(): Pick<BaseNode, 'type' | 'data'>;
}

// Workflow structure
export interface Workflow {
  nodes: BaseNode[];
  connections: Connection[]; // Connections between nodes
}