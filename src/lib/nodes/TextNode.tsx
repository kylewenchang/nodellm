import React from 'react';
import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor, NodeConfigComponent, NodeConfigProps, NodeUIDefinition, NodeInlineComponent, NodeInlineProps } from '../types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Type } from 'lucide-react';

export interface TextConfig {
  text: string;
}

export class TextNodeExecutor extends NodeExecutor {
  getConfigComponent(): NodeConfigComponent {
    return TextNodeConfig;
  }

  getInlineComponent(): NodeInlineComponent {
    return TextNodeInline;
  }

  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'text',
      label: 'Text',
      description: 'Unified text input/output node',
      icon: Type,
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

// Text Node Configuration Component
function TextNodeConfig({ node, onConfigChange, executionResults, workflow }: NodeConfigProps) {
  const config = node.data.config as TextConfig;

  const handleChange = (key: string, value: any) => {
    onConfigChange({ [key]: value });
  };

  // Get the execution result to check for actual input value
  const result = executionResults?.get(node.id);
  
  // Check if this node has any incoming connections
  const hasInputConnection = workflow?.connections?.some((connection: any) => 
    connection.target === node.id && connection.targetPort === 'input'
  ) || false;
  
  const actualInputValue = result?.inputs?.input;
  
  // Show actual input value if available, otherwise show config text
  const displayValue = hasInputConnection && actualInputValue !== undefined 
    ? actualInputValue 
    : config.text || '';

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Text Content</CardTitle>
        <CardDescription className="text-xs">
          {hasInputConnection 
            ? 'Current input value (editable)' 
            : 'Text to use when no input is connected'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Textarea
          value={displayValue}
          onChange={(e) => handleChange('text', e.target.value)}
          placeholder={hasInputConnection 
            ? "Edit the current input value..." 
            : "Enter text content (used when no input connected)..."}
          rows={3}
        />
        {hasInputConnection && (
          <div className="text-xs text-muted-foreground mt-2">
            💡 This node is receiving input from a connection. You can edit the value above.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Text Node Inline Component - displayed within the node itself
function TextNodeInline({ node, onConfigChange, executionResults, workflow, isCompact }: NodeInlineProps) {
  const config = node.data.config as TextConfig;

  const handleChange = (value: string) => {
    onConfigChange({ text: value });
  };

  // Get the execution result to check for actual input value
  const result = executionResults?.get(node.id);
  
  // Check if this node has any incoming connections
  const hasInputConnection = workflow?.connections?.some((connection: any) => 
    connection.target === node.id && connection.targetPort === 'input'
  ) || false;
  
  const actualInputValue = result?.inputs?.input;
  
  // Show actual input value if available, otherwise show config text
  const displayValue = hasInputConnection && actualInputValue !== undefined 
    ? actualInputValue 
    : config.text || '';

  return (
    <div className="space-y-1">
      <div className="text-xs text-muted-foreground">
        {hasInputConnection ? 'Input (editable)' : 'Text Content'}
      </div>
      <Textarea
        value={displayValue}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={hasInputConnection 
          ? "Edit input..." 
          : "Enter text..."}
        rows={isCompact ? 2 : 3}
        className="text-xs resize-none"
      />
    </div>
  );
}