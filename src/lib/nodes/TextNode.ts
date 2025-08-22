import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor } from '../types';

export interface TextConfig {
  text: string;
}

export class TextNodeExecutor extends NodeExecutor {
  getNodeDefinition(): Pick<BaseNode, 'type' | 'data'> {
    return {
      type: 'text',
      data: {
        label: 'Text',
        inputPorts: [
          {
            id: 'input',
            type: 'text',
            maxConnections: 1,
            required: false, // Not required - can function as source node
            description: 'Text input (optional)'
          }
        ],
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
    const config = context.config as TextConfig;
    const inputText = context.inputs.input;
    
    // Use configured text if available, otherwise use input from connection
    // This allows users to override input by editing the text configuration
    const outputText = config.text || inputText;
    
    if (!outputText) {
      return {
        success: false,
        outputs: {},
        error: 'No text provided (either via input connection or configuration)'
      };
    }

    // Log for debugging (like TextOutput does)
    if (inputText) {
      console.log('TEXT NODE (passthrough):', outputText);
    } else {
      console.log('TEXT NODE (source):', outputText);
    }
    
    return {
      success: true,
      outputs: {
        output: outputText
      }
    };
  }
}