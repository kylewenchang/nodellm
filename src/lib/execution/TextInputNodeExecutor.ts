import { ExecutionContext, ExecutionResult, NodeExecutor, NodeUIDefinition, BaseNode } from '../types';

export interface TextInputConfig {
  text: string;
}

export class TextInputNodeExecutor extends NodeExecutor {
  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'text-input',
      label: 'Text Input',
      description: 'Static text input node',
      icon: () => null, // Will be provided by UI layer
      category: 'input'
    };
  }

  getNodeDefinition(): Pick<BaseNode, 'type' | 'data'> {
    return {
      type: 'text-input',
      data: {
        label: 'Text Input',
        inputPorts: [],
        outputPorts: [
          {
            id: 'output',
            type: 'text',
            maxConnections: -1,
            required: false,
            description: 'Text output'
          }
        ],
        config: {
          text: ''
        }
      }
    };
  }

  async execute(context: ExecutionContext): Promise<ExecutionResult> {
    const config = context.config as TextInputConfig;
    
    if (!config.text || config.text.trim() === '') {
      return {
        success: false,
        outputs: {},
        error: 'No text provided (either via input connection or configuration)'
      };
    }
    
    return {
      success: true,
      outputs: {
        output: config.text
      }
    };
  }
}