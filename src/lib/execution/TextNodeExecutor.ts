import { ExecutionContext, ExecutionResult, NodeExecutor, NodeUIDefinition, BaseNode } from '../types';

export interface TextConfig {
  text: string;
}

export class TextNodeExecutor extends NodeExecutor {
  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'text',
      label: 'Text',
      description: 'Unified text input/output node',
      icon: () => null, // Will be provided by UI layer
      category: 'input'
    };
  }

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
    console.log(`[TEXT NODE] Executing text node ${context.nodeId}`, {
      inputText: context.inputs.input,
      configText: (context.config as TextConfig).text,
      hasInput: !!context.inputs.input,
      hasConfigText: !!(context.config as TextConfig).text
    });
    
    const config = context.config as TextConfig;
    const inputText = context.inputs.input;
    
    // If we have input from a connection and no user-configured text,
    // update the config with the input so it appears in the text field for editing
    let outputText: string;
    
    if (inputText && !config.text) {
      // Input received and no manual override - update config immediately and use it
      console.log(`[TEXT NODE] Updating config with input text BEFORE generating output: "${inputText}"`);
      if (context.updateConfig) {
        context.updateConfig({ text: inputText });
      }
      outputText = inputText;
    } else if (config.text) {
      // User has manually set text - use that (allows overriding input)
      console.log(`[TEXT NODE] Using user-configured text: "${config.text}"`);
      outputText = config.text;
    } else if (inputText) {
      // Fallback to input if config is empty
      console.log(`[TEXT NODE] Fallback to input text: "${inputText}"`);
      outputText = inputText;
    } else {
      console.log(`[TEXT NODE] No text available - failing`);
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
    
    const result = {
      success: true,
      outputs: {
        output: outputText
      }
    };
    
    console.log(`[TEXT NODE] Returning result:`, {
      outputText
    });
    
    return result;
  }
}