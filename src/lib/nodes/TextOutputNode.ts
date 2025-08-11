import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor } from '../types';

export class TextOutputNodeExecutor extends NodeExecutor {
  getNodeDefinition(): Pick<BaseNode, 'type' | 'data'> {
    return {
      type: 'text-output',
      data: {
        label: 'Text Output',
        inputPorts: [
          {
            id: 'input',
            type: 'text',
            maxConnections: 1,
            required: true,
            description: 'Text to display'
          }
        ],
        outputPorts: [],
        config: {}
      }
    };
  }

  async execute(context: ExecutionContext): Promise<ExecutionResult> {
    const inputText = context.inputs.input;
    
    if (!inputText) {
      return {
        success: false,
        outputs: {},
        error: 'No input text provided'
      };
    }

    console.log('TEXT OUTPUT:', inputText);
    
    return {
      success: true,
      outputs: {}
    };
  }
}