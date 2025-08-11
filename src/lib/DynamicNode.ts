import { BaseNode, InputPort, OutputPort, NodeConfig } from './types';

export abstract class DynamicNode implements BaseNode {
  public id: string;
  public type: string;
  public position: { x: number; y: number };
  public data: {
    label: string;
    inputPorts: InputPort[];
    outputPorts: OutputPort[];
    config: NodeConfig;
  };

  constructor(
    id: string,
    type: string,
    position: { x: number; y: number },
    data: {
      label: string;
      inputPorts: InputPort[];
      outputPorts: OutputPort[];
      config: NodeConfig;
    }
  ) {
    this.id = id;
    this.type = type;
    this.position = position;
    this.data = data;
  }

  // Generate unique port IDs
  private generatePortId(prefix: string): string {
    const existingIds = [
      ...this.data.inputPorts.map(p => p.id),
      ...this.data.outputPorts.map(p => p.id)
    ];
    
    let counter = 1;
    let id = `${prefix}${counter}`;
    while (existingIds.includes(id)) {
      counter++;
      id = `${prefix}${counter}`;
    }
    return id;
  }

  // Dynamic port management implementation
  addInputPort(port: Omit<InputPort, 'id'>): string {
    const id = this.generatePortId('input');
    const newPort: InputPort = {
      ...port,
      id,
      maxConnections: 1 // Architecture rule
    };
    
    this.data.inputPorts.push(newPort);
    this.onPortAdded('input', newPort);
    return id;
  }

  addOutputPort(port: Omit<OutputPort, 'id'>): string {
    const id = this.generatePortId('output');
    const newPort: OutputPort = {
      ...port,
      id
    };
    
    this.data.outputPorts.push(newPort);
    this.onPortAdded('output', newPort);
    return id;
  }

  removeInputPort(portId: string): boolean {
    const index = this.data.inputPorts.findIndex(p => p.id === portId);
    if (index === -1 || !this.canRemoveInputPort(portId)) return false;

    const port = this.data.inputPorts[index];
    this.data.inputPorts.splice(index, 1);
    this.onPortRemoved('input', port);
    return true;
  }

  removeOutputPort(portId: string): boolean {
    const index = this.data.outputPorts.findIndex(p => p.id === portId);
    if (index === -1 || !this.canRemoveOutputPort(portId)) return false;

    const port = this.data.outputPorts[index];
    this.data.outputPorts.splice(index, 1);
    this.onPortRemoved('output', port);
    return true;
  }

  updatePortConfig(portId: string, updates: Partial<InputPort | OutputPort>): boolean {
    // Try input ports first
    const inputPort = this.data.inputPorts.find(p => p.id === portId);
    if (inputPort) {
      Object.assign(inputPort, updates);
      this.onPortModified('input', inputPort);
      return true;
    }

    // Try output ports
    const outputPort = this.data.outputPorts.find(p => p.id === portId);
    if (outputPort) {
      Object.assign(outputPort, updates);
      this.onPortModified('output', outputPort);
      return true;
    }

    return false;
  }

  // Default implementations - can be overridden by specific nodes
  canAddInputPort(): boolean {
    return true; // Most nodes allow adding input ports
  }

  canAddOutputPort(): boolean {
    return true; // Most nodes allow adding output ports
  }

  canRemoveInputPort(portId: string): boolean {
    const port = this.data.inputPorts.find(p => p.id === portId);
    return port ? !port.required : false; // Can't remove required ports
  }

  canRemoveOutputPort(portId: string): boolean {
    return this.data.outputPorts.length > 1; // Keep at least one output port
  }

  // Lifecycle hooks - override in specific nodes for custom behavior
  protected onPortAdded(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    // Override in subclasses for specific behavior
  }

  protected onPortRemoved(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    // Override in subclasses for specific behavior
  }

  protected onPortModified(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    // Override in subclasses for specific behavior
  }

  // Helper methods for port management
  getInputPort(portId: string): InputPort | undefined {
    return this.data.inputPorts.find(p => p.id === portId);
  }

  getOutputPort(portId: string): OutputPort | undefined {
    return this.data.outputPorts.find(p => p.id === portId);
  }

  getRequiredInputPorts(): InputPort[] {
    return this.data.inputPorts.filter(p => p.required);
  }

  getOptionalInputPorts(): InputPort[] {
    return this.data.inputPorts.filter(p => !p.required);
  }
}