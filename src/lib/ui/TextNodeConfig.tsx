import React from 'react';
import { NodeConfigProps, NodeInlineProps } from '../types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { TextConfig } from '../execution/TextNodeExecutor';

// Text Node Configuration Component
export function TextNodeConfig({ node, onConfigChange, executionResults, workflow }: NodeConfigProps) {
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
export function TextNodeInline({ node, onConfigChange, executionResults, workflow, isCompact }: NodeInlineProps) {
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