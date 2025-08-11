import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor, InputPort, OutputPort } from '../types';
import { DynamicNode } from '../DynamicNode';

export interface CombineNodeConfig {
  mode: 'concatenate' | 'join' | 'template';
  separator?: string;
  template?: string;
  inputCount: number; // How many input ports to create
}

export class DynamicCombineNode extends DynamicNode {
  constructor(id: string, position: { x: number; y: number }, inputCount: number = 2) {
    const inputPorts: InputPort[] = [];
    
    for (let i = 1; i <= inputCount; i++) {
      inputPorts.push({
        id: `text${i}`,
        type: 'text',
        maxConnections: 1,
        required: i <= 2, // First 2 inputs required
        description: `Text input ${i}`
      });
    }

    super(id, 'combine', position, {
      label: 'Combine Text',
      inputPorts,
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Combined text output'
        }
      ],
      config: {
        mode: 'join',
        separator: ' ',
        template: '{text1} and {text2}',
        inputCount: inputCount
      }
    });
  }

  // Override port management for combine-specific behavior
  addInputPort(port: Omit<InputPort, 'id'>): string {
    const id = super.addInputPort({
      ...port,
      type: 'text', // Force text type for combine node
      required: false // Additional ports are optional
    });
    
    // Update inputCount in config
    this.data.config.inputCount = this.data.inputPorts.length;
    return id;
  }

  canRemoveInputPort(portId: string): boolean {
    // Can't go below 2 inputs for combine node
    return this.data.inputPorts.length > 2;
  }

  canAddOutputPort(): boolean {
    // Combine node should only have one output
    return false;
  }

  protected onPortAdded(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    if (portType === 'input') {
      // Update template with new placeholder
      const inputCount = this.data.inputPorts.length;
      const currentTemplate = this.data.config.template as string;
      
      // Add new placeholder if not already in template
      const newPlaceholder = `{text${inputCount}}`;
      if (!currentTemplate.includes(newPlaceholder)) {
        this.data.config.template = `${currentTemplate} ${newPlaceholder}`;
      }
    }
  }

  protected onPortRemoved(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    if (portType === 'input') {
      // Update inputCount in config
      this.data.config.inputCount = this.data.inputPorts.length;
      
      // Remove placeholder from template
      const placeholder = `{${port.id}}`;
      let template = this.data.config.template as string;
      template = template.replace(new RegExp(`\\s*${placeholder.replace(/[{}]/g, '\\$&')}`, 'g'), '');
      this.data.config.template = template.trim();
    }
  }
}

export class CombineNodeExecutor extends NodeExecutor {
  getNodeDefinition(): Pick<BaseNode, 'type' | 'data'> {
    const inputCount = 2; // Default to 2 inputs
    const inputPorts = [];
    
    for (let i = 1; i <= inputCount; i++) {
      inputPorts.push({
        id: `text${i}`,
        type: 'text' as const,
        maxConnections: 1 as const,
        required: i <= 2, // First 2 inputs required, rest optional
        description: `Text input ${i}`
      });
    }

    return {
      type: 'combine',
      data: {
        label: 'Combine Text',
        inputPorts,
        outputPorts: [
          {
            id: 'output',
            type: 'text',
            maxConnections: -1,
            required: false,
            description: 'Combined text output'
          }
        ],
        config: {
          mode: 'join',
          separator: ' ',
          template: '{text1} and {text2}',
          inputCount: inputCount
        }
      }
    };
  }

  // Create dynamic node instance
  createDynamicNode(nodeId: string, position: { x: number; y: number }): BaseNode {
    return new DynamicCombineNode(nodeId, position, 2);
  }

  // Validate port operations for combine nodes
  validatePortOperation(operation: any, node: BaseNode): boolean {
    if (operation.type === 'add' && operation.portType === 'output') {
      return false; // Combine nodes should only have one output
    }
    if (operation.type === 'remove' && operation.portType === 'input') {
      return node.data.inputPorts.length > 2; // Keep at least 2 inputs
    }
    return true;
  }

  async execute(context: ExecutionContext): Promise<ExecutionResult> {
    const config = context.config as CombineNodeConfig;
    const inputs = context.inputs;
    
    // Collect all text inputs
    const texts: string[] = [];
    for (let i = 1; i <= config.inputCount; i++) {
      const text = inputs[`text${i}`];
      if (text !== undefined && text !== null) {
        texts.push(String(text));
      }
    }

    if (texts.length === 0) {
      return {
        success: false,
        outputs: {},
        error: 'No text inputs provided'
      };
    }

    let result: string;

    switch (config.mode) {
      case 'concatenate':
        result = texts.join('');
        break;
        
      case 'join':
        result = texts.join(config.separator || ' ');
        break;
        
      case 'template':
        result = config.template || '{text1}';
        // Replace placeholders {text1}, {text2}, etc.
        texts.forEach((text, index) => {
          const placeholder = `{text${index + 1}}`;
          result = result.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), text);
        });
        break;
        
      default:
        return {
          success: false,
          outputs: {},
          error: `Unknown combine mode: ${config.mode}`
        };
    }

    return {
      success: true,
      outputs: {
        output: result
      }
    };
  }
}