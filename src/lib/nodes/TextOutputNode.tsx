import React from 'react';
import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor, NodeConfigComponent, NodeConfigProps } from '../types';
import { Card, CardContent } from '@/components/ui/card';

export class TextOutputNodeExecutor extends NodeExecutor {
  getConfigComponent(): NodeConfigComponent {
    return TextOutputNodeConfig;
  }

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

// Text Output Node Configuration Component
function TextOutputNodeConfig({ }: NodeConfigProps) {
  return (
    <Card>
      <CardContent className="text-sm text-muted-foreground p-4">
        No configuration options for this node type.
      </CardContent>
    </Card>
  );
}