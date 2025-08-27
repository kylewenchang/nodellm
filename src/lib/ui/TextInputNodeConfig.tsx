import React from 'react';
import { NodeConfigProps } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { TextInputConfig } from '../execution/TextInputNodeExecutor';

export function TextInputNodeConfig({ node, onConfigChange }: NodeConfigProps) {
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