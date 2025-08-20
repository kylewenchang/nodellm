import { BaseNode, InputPort, OutputPort, Connection, Workflow, PortOperation } from './types';

export class NodeManager {
  private nodes: Map<string, BaseNode> = new Map();
  private connections: Connection[] = [];

  constructor(workflow?: Workflow) {
    if (workflow) {
      workflow.nodes.forEach(node => this.nodes.set(node.id, node));
      this.connections = [...workflow.connections];
    }
  }

  // Node management
  addNode(node: BaseNode): void {
    this.nodes.set(node.id, node);
  }

  getNode(nodeId: string): BaseNode | undefined {
    return this.nodes.get(nodeId);
  }

  removeNode(nodeId: string): boolean {
    const node = this.nodes.get(nodeId);
    if (!node) return false;

    // Clean up all connections involving this node
    this.connections = this.connections.filter(
      conn => conn.source !== nodeId && conn.target !== nodeId
    );

    this.nodes.delete(nodeId);
    return true;
  }

  // Dynamic port management
  addInputPort(nodeId: string, port: Omit<InputPort, 'id'>): string | null {
    const node = this.nodes.get(nodeId);
    if (!node || !node.addInputPort) return null;

    const portId = node.addInputPort(port);
    return portId;
  }

  addOutputPort(nodeId: string, port: Omit<OutputPort, 'id'>): string | null {
    const node = this.nodes.get(nodeId);
    if (!node || !node.addOutputPort) return null;

    const portId = node.addOutputPort(port);
    return portId;
  }

  removeInputPort(nodeId: string, portId: string): boolean {
    const node = this.nodes.get(nodeId);
    if (!node || !node.removeInputPort) return false;

    // Clean up connections to this port
    this.connections = this.connections.filter(
      conn => !(conn.target === nodeId && conn.targetPort === portId)
    );

    return node.removeInputPort(portId);
  }

  removeOutputPort(nodeId: string, portId: string): boolean {
    const node = this.nodes.get(nodeId);
    if (!node || !node.removeOutputPort) return false;

    // Clean up connections from this port
    this.connections = this.connections.filter(
      conn => !(conn.source === nodeId && conn.sourcePort === portId)
    );

    return node.removeOutputPort(portId);
  }

  // Connection management
  addConnection(connection: Connection): boolean {
    const sourceNode = this.nodes.get(connection.source);
    const targetNode = this.nodes.get(connection.target);
    
    if (!sourceNode || !targetNode) return false;

    // Validate connection
    const sourcePort = sourceNode.data.outputPorts.find(p => p.id === connection.sourcePort);
    const targetPort = targetNode.data.inputPorts.find(p => p.id === connection.targetPort);
    
    if (!sourcePort || !targetPort) return false;

    // Check if target port already has a connection (single input rule)
    const existingConnection = this.connections.find(
      conn => conn.target === connection.target && conn.targetPort === connection.targetPort
    );
    
    if (existingConnection) return false;

    this.connections.push(connection);
    return true;
  }

  removeConnection(connectionId: string): boolean {
    const initialLength = this.connections.length;
    this.connections = this.connections.filter(conn => conn.id !== connectionId);
    return this.connections.length < initialLength;
  }

  getConnections(): Connection[] {
    return [...this.connections];
  }

  getConnectionsForNode(nodeId: string): Connection[] {
    return this.connections.filter(
      conn => conn.source === nodeId || conn.target === nodeId
    );
  }

  // Port validation
  canAddInputPort(nodeId: string): boolean {
    const node = this.nodes.get(nodeId);
    return node?.canAddInputPort?.() ?? false;
  }

  canAddOutputPort(nodeId: string): boolean {
    const node = this.nodes.get(nodeId);
    return node?.canAddOutputPort?.() ?? false;
  }

  canRemoveInputPort(nodeId: string, portId: string): boolean {
    const node = this.nodes.get(nodeId);
    return node?.canRemoveInputPort?.(portId) ?? false;
  }

  canRemoveOutputPort(nodeId: string, portId: string): boolean {
    const node = this.nodes.get(nodeId);
    return node?.canRemoveOutputPort?.(portId) ?? false;
  }

  // Workflow export
  getWorkflow(): Workflow {
    return {
      nodes: Array.from(this.nodes.values()),
      connections: [...this.connections]
    };
  }

  // Batch operations
  applyPortOperations(nodeId: string, operations: PortOperation[]): boolean {
    const node = this.nodes.get(nodeId);
    if (!node) return false;

    // Apply operations in sequence
    for (const op of operations) {
      switch (op.type) {
        case 'add':
          if (op.portType === 'input' && op.port) {
            const inputPort = { ...op.port, maxConnections: 1 as const } as Omit<InputPort, 'id'>;
            this.addInputPort(nodeId, inputPort);
          } else if (op.portType === 'output' && op.port) {
            const outputPort = { ...op.port, maxConnections: -1 } as Omit<OutputPort, 'id'>;
            this.addOutputPort(nodeId, outputPort);
          }
          break;
        case 'remove':
          if (op.portType === 'input' && op.portId) {
            this.removeInputPort(nodeId, op.portId);
          } else if (op.portType === 'output' && op.portId) {
            this.removeOutputPort(nodeId, op.portId);
          }
          break;
        case 'modify':
          if (op.portId && op.port && node.updatePortConfig) {
            node.updatePortConfig(op.portId, op.port);
          }
          break;
      }
    }

    return true;
  }
}