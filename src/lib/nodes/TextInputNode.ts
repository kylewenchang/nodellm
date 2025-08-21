import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor } from '../types';

export interface TextInputConfig {
  text: string;
}

export class TextInputNodeExecutor extends NodeExecutor {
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