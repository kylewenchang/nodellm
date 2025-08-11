import { BaseNode as IBaseNode, InputPort, OutputPort, NodeConfig } from './types';

export interface DynamicPortConfig {
  inputPattern?: string;  // e.g. 'text{n}' for text1, text2, text3...
  outputPattern?: string; // e.g. 'result{n}' for result1, result2...
  minInputs?: number;     // Minimum number of input ports
  maxInputs?: number;     // Maximum number of input ports (-1 for unlimited)
  minOutputs?: number;    // Minimum number of output ports
  maxOutputs?: number;    // Maximum number of output ports (-1 for unlimited)
}

export class BaseNode implements IBaseNode {
  public id: string;
  public type: string;
  public position: { x: number; y: number };
  public data: {
    label: string;
    inputPorts: InputPort[];
    outputPorts: OutputPort[];
    config: NodeConfig & { dynamicPortConfig?: DynamicPortConfig };
  };

  constructor(
    id: string,
    type: string,
    position: { x: number; y: number },
    data: {
      label: string;
      inputPorts: InputPort[];
      outputPorts: OutputPort[];
      config: NodeConfig & { dynamicPortConfig?: DynamicPortConfig };
    }
  ) {
    this.id = id;
    this.type = type;
    this.position = position;
    this.data = data;
  }

  // Private validation helpers
  private validateCanAddInput(): boolean {
    const config = this.data.config.dynamicPortConfig;
    if (!config || config.maxInputs === undefined) return true;
    if (config.maxInputs === -1) return true; // Unlimited
    return this.data.inputPorts.length < config.maxInputs;
  }

  private validateCanRemoveInput(portId: string): boolean {
    const port = this.getInputPort(portId);
    if (!port) return false;
    if (port.required) return false;
    
    const config = this.data.config.dynamicPortConfig;
    if (!config || config.minInputs === undefined) return true;
    return this.data.inputPorts.length > config.minInputs;
  }

  private validateCanAddOutput(): boolean {
    const config = this.data.config.dynamicPortConfig;
    if (!config || config.maxOutputs === undefined) return true;
    if (config.maxOutputs === -1) return true; // Unlimited
    return this.data.outputPorts.length < config.maxOutputs;
  }

  private validateCanRemoveOutput(portId: string): boolean {
    const port = this.getOutputPort(portId);
    if (!port) return false;
    if (port.required) return false;
    
    const config = this.data.config.dynamicPortConfig;
    if (!config || config.minOutputs === undefined) return true;
    return this.data.outputPorts.length > config.minOutputs;
  }

  // Generate unique port IDs with pattern support
  private generatePortId(portType: 'input' | 'output', customPrefix?: string): string {
    const config = this.data.config.dynamicPortConfig;
    let pattern: string;
    
    if (customPrefix) {
      pattern = customPrefix;
    } else if (portType === 'input' && config?.inputPattern) {
      pattern = config.inputPattern;
    } else if (portType === 'output' && config?.outputPattern) {
      pattern = config.outputPattern;
    } else {
      pattern = portType === 'input' ? 'input{n}' : 'output{n}';
    }

    const existingIds = [
      ...this.data.inputPorts.map(p => p.id),
      ...this.data.outputPorts.map(p => p.id)
    ];
    
    // If pattern contains {n}, find next available number
    if (pattern.includes('{n}')) {
      let counter = 1;
      let id = pattern.replace('{n}', counter.toString());
      while (existingIds.includes(id)) {
        counter++;
        id = pattern.replace('{n}', counter.toString());
      }
      return id;
    } else {
      // Simple prefix numbering
      let counter = 1;
      let id = `${pattern}${counter}`;
      while (existingIds.includes(id)) {
        counter++;
        id = `${pattern}${counter}`;
      }
      return id;
    }
  }

  // Public dynamic port management methods
  addInputPort(port?: Partial<InputPort>, customPrefix?: string): string {
    if (!this.validateCanAddInput()) {
      throw new Error('Cannot add input port: maximum limit reached or not allowed');
    }

    const id = this.generatePortId('input', customPrefix);
    const newPort: InputPort = {
      type: 'text',
      maxConnections: 1,
      required: false,
      description: `Input port ${id}`,
      ...port,
      id
    };
    
    this.data.inputPorts.push(newPort);
    this.onPortAdded('input', newPort);
    return id;
  }

  addOutputPort(port?: Partial<OutputPort>, customPrefix?: string): string {
    if (!this.validateCanAddOutput()) {
      throw new Error('Cannot add output port: maximum limit reached or not allowed');
    }

    const id = this.generatePortId('output', customPrefix);
    const newPort: OutputPort = {
      type: 'text',
      maxConnections: -1,
      required: false,
      description: `Output port ${id}`,
      ...port,
      id
    };
    
    this.data.outputPorts.push(newPort);
    this.onPortAdded('output', newPort);
    return id;
  }

  removeInputPort(portId: string): boolean {
    if (!this.validateCanRemoveInput(portId)) {
      return false;
    }

    const index = this.data.inputPorts.findIndex(p => p.id === portId);
    if (index === -1) return false;

    const port = this.data.inputPorts[index];
    this.data.inputPorts.splice(index, 1);
    this.onPortRemoved('input', port);
    return true;
  }

  removeOutputPort(portId: string): boolean {
    if (!this.validateCanRemoveOutput(portId)) {
      return false;
    }

    const index = this.data.outputPorts.findIndex(p => p.id === portId);
    if (index === -1) return false;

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

  // UI helper methods (reuse validation logic)
  canAddInputPort(): boolean {
    return this.validateCanAddInput();
  }

  canAddOutputPort(): boolean {
    return this.validateCanAddOutput();
  }

  canRemoveInputPort(portId: string): boolean {
    return this.validateCanRemoveInput(portId);
  }

  canRemoveOutputPort(portId: string): boolean {
    return this.validateCanRemoveOutput(portId);
  }

  // Port discovery and access methods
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

  getRequiredOutputPorts(): OutputPort[] {
    return this.data.outputPorts.filter(p => p.required);
  }

  getOptionalOutputPorts(): OutputPort[] {
    return this.data.outputPorts.filter(p => !p.required);
  }

  // Lifecycle hooks - override in subclasses for custom behavior
  protected onPortAdded(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    // Override in subclasses for specific behavior
  }

  protected onPortRemoved(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    // Override in subclasses for specific behavior
  }

  protected onPortModified(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    // Override in subclasses for specific behavior
  }

  // Escape hatch for truly custom port logic
  addCustomInputPort?(port: Partial<InputPort> & { customLogic?: any }): string;
  addCustomOutputPort?(port: Partial<OutputPort> & { customLogic?: any }): string;
}