import React from 'react';
import { BaseNode as IBaseNode, ExecutionContext, ExecutionResult, NodeExecutor, InputPort, OutputPort, NodeConfigComponent, NodeConfigProps } from '../types';
import { BaseNode } from '../BaseNode';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface CombineNodeConfig {
  mode: 'concatenate' | 'join' | 'template';
  separator?: string;
  template?: string;
  inputCount: number; // How many input ports to create
}

export class CombineNode extends BaseNode {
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
        inputCount: inputCount,
        dynamicPortConfig: {
          inputPattern: 'text{n}', // Generates text1, text2, text3...
          minInputs: 2,
          maxInputs: -1, // Unlimited inputs
          maxOutputs: 1  // Only one output allowed
        }
      }
    });
  }

  // Override port addition to enforce text type for combine nodes
  addInputPort(port?: Partial<InputPort>): string {
    const id = super.addInputPort({
      type: 'text', // Force text type for combine node
      required: false, // Additional ports are optional
      ...port
    });
    
    // Update inputCount in config
    this.data.config.inputCount = this.data.inputPorts.length;
    return id;
  }

  protected onPortAdded(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    if (portType === 'input') {
      // Update template with new placeholder
      const currentTemplate = this.data.config.template as string;
      
      // Add new placeholder if not already in template
      const newPlaceholder = `{${port.id}}`;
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
  getConfigComponent(): NodeConfigComponent {
    return CombineNodeConfig;
  }

  getNodeDefinition(): Pick<IBaseNode, 'type' | 'data'> {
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
          inputCount: inputCount,
          dynamicPortConfig: {
            inputPattern: 'text{n}',
            minInputs: 2,
            maxInputs: -1,
            maxOutputs: 1
          }
        }
      }
    };
  }

  // Create node instance
  createDynamicNode(nodeId: string, position: { x: number; y: number }): IBaseNode {
    return new CombineNode(nodeId, position, 2);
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

// Combine Node Configuration Component
function CombineNodeConfig({ node, onConfigChange }: NodeConfigProps) {
  const config = node.data.config as CombineNodeConfig;

  const handleChange = (key: string, value: any) => {
    onConfigChange({ [key]: value });
  };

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
}