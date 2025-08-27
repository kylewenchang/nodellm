import React from 'react';
import { NodeConfigProps } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export function DefaultNodeConfig({ node, onConfigChange }: NodeConfigProps) {
  const config = node.data.config;

  const handleChange = (key: string, value: any) => {
    onConfigChange({ [key]: value });
  };

  const renderConfigField = (key: string, value: any) => {
    // Skip special internal fields
    if (key.startsWith('_') || key === 'dynamicPortConfig') {
      return null;
    }

    const fieldType = typeof value;
    const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());

    switch (fieldType) {
      case 'string':
        if (value && value.length > 50) {
          return (
            <div key={key}>
              <label className="text-sm font-medium mb-1 block">{label}</label>
              <Textarea
                value={value}
                onChange={(e) => handleChange(key, e.target.value)}
                placeholder={`Enter ${label.toLowerCase()}...`}
                rows={3}
              />
            </div>
          );
        } else {
          return (
            <div key={key}>
              <label className="text-sm font-medium mb-1 block">{label}</label>
              <Input
                value={value}
                onChange={(e) => handleChange(key, e.target.value)}
                placeholder={`Enter ${label.toLowerCase()}...`}
              />
            </div>
          );
        }

      case 'number':
        return (
          <div key={key}>
            <label className="text-sm font-medium mb-1 block">{label}</label>
            <Input
              type="number"
              value={value}
              onChange={(e) => handleChange(key, parseFloat(e.target.value))}
            />
          </div>
        );

      case 'boolean':
        return (
          <div key={key} className="flex items-center space-x-2">
            <input
              type="checkbox"
              id={key}
              checked={value}
              onChange={(e) => handleChange(key, e.target.checked)}
              className="w-4 h-4"
            />
            <label htmlFor={key} className="text-sm font-medium">{label}</label>
          </div>
        );

      default:
        if (value !== null && value !== undefined) {
          return (
            <div key={key}>
              <label className="text-sm font-medium mb-1 block">{label}</label>
              <Input
                value={String(value)}
                onChange={(e) => handleChange(key, e.target.value)}
                placeholder={`Enter ${label.toLowerCase()}...`}
              />
            </div>
          );
        }
        return null;
    }
  };

  const configFields = Object.entries(config)
    .map(([key, value]) => renderConfigField(key, value))
    .filter(Boolean);

  if (configFields.length === 0) {
    return (
      <Card>
        <CardContent className="text-sm text-muted-foreground p-4">
          This node has no configuration options.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{node.data.label} Configuration</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {configFields}
      </CardContent>
    </Card>
  );
}