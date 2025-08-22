import React from 'react';
import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor, NodeConfigComponent, NodeConfigProps } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

export interface TextInputConfig {
  text: string;
}

export class TextInputNodeExecutor extends NodeExecutor {
  getConfigComponent(): NodeConfigComponent {
    return TextInputNodeConfig;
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

// Text Input Node Configuration Component
function TextInputNodeConfig({ node, onConfigChange }: NodeConfigProps) {
  const config = node.data.config as TextInputConfig;

  const handleChange = (key: string, value: any) => {
    onConfigChange({ [key]: value });
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Text Content</CardTitle>
      </CardHeader>
      <CardContent>
        <Textarea
          value={config.text || ''}
          onChange={(e) => handleChange('text', e.target.value)}
          placeholder="Enter text content..."
          rows={3}
        />
      </CardContent>
    </Card>
  );
}