import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor } from '../types';

export interface CombineNodeConfig {
  mode: 'concatenate' | 'join' | 'template';
  separator?: string;
  template?: string;
  inputCount: number; // How many input ports to create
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