import React, { useState, useEffect } from 'react';
import { NodeConfigProps } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { OllamaConfig } from '../execution/OllamaNodeExecutor';
import { getOllamaUrl } from '../settings';

interface OllamaModelSelectProps {
  value: string;
  onChange: (model: string) => void;
}

function OllamaModelSelect({ value, onChange }: OllamaModelSelectProps) {
  const [models, setModels] = useState<Array<{ name: string; size: number; modified_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchModels = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${getOllamaUrl()}/api/tags`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const models = data.models?.map((model: any) => ({
        name: model.name,
        size: model.size,
        digest: model.digest,
        modified_at: model.modified_at,
      })) || [];

      setModels(models);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch models';
      setError(errorMessage);
      console.error('Failed to fetch Ollama models:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModels();
  }, []);

  const formatModelSize = (size: number) => {
    const gb = size / (1024 * 1024 * 1024);
    return gb >= 1 ? `${gb.toFixed(1)}GB` : `${(size / (1024 * 1024)).toFixed(0)}MB`;
  };

  if (error) {
    return (
      <div className="space-y-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Model name (e.g., llama3.2:latest)"
        />
        <div className="text-xs text-red-500">
          {error}
        </div>
        <Button
          onClick={fetchModels}
          variant="outline"
          size="sm"
          className="w-full"
        >
          Retry
        </Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-2">
        <Select disabled>
          <SelectTrigger>
            <SelectValue placeholder="Loading models..." />
          </SelectTrigger>
        </Select>
        <div className="text-xs text-muted-foreground">
          Fetching available models from Ollama...
        </div>
      </div>
    );
  }

  if (models.length === 0) {
    return (
      <div className="space-y-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Model name (e.g., llama3.2:latest)"
        />
        <div className="text-xs text-muted-foreground">
          No models found. Install a model with: ollama pull llama3.2
        </div>
        <Button
          onClick={fetchModels}
          variant="outline"
          size="sm"
          className="w-full"
        >
          Refresh
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="Select a model" />
        </SelectTrigger>
        <SelectContent>
          {models.map((model) => (
            <SelectItem key={model.name} value={model.name}>
              <div className="flex items-center justify-between w-full">
                <span>{model.name}</span>
                <span className="text-xs text-muted-foreground ml-2">
                  {formatModelSize(model.size)}
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{models.length} model{models.length !== 1 ? 's' : ''} available</span>
        <Button
          onClick={fetchModels}
          variant="ghost"
          size="sm"
          className="h-auto p-0 text-xs"
        >
          Refresh
        </Button>
      </div>
    </div>
  );
}

export function OllamaNodeConfig({ node, onConfigChange }: NodeConfigProps) {
  const config = node.data.config as OllamaConfig;

  const handleChange = (key: string, value: any) => {
    onConfigChange({ [key]: value });
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Ollama Configuration</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label className="text-sm font-medium mb-2 block">Model</label>
          <OllamaModelSelect
            value={config.model || 'llama3.2:latest'}
            onChange={(model) => handleChange('model', model)}
          />
        </div>
        
        <div>
          <label className="text-sm font-medium mb-2 block">Temperature</label>
          <Input
            type="number"
            step="0.1"
            min="0"
            max="2"
            value={config.temperature || 0.7}
            onChange={(e) => handleChange('temperature', parseFloat(e.target.value))}
          />
        </div>
        
        <div>
          <label className="text-sm font-medium mb-2 block">Max Tokens</label>
          <Input
            type="number"
            min="1"
            value={config.max_tokens || 2000}
            onChange={(e) => handleChange('max_tokens', parseInt(e.target.value))}
          />
        </div>
        
        <div>
          <label className="text-sm font-medium mb-2 block">System Prompt</label>
          <Textarea
            value={config.system_prompt || ''}
            onChange={(e) => handleChange('system_prompt', e.target.value)}
            placeholder="System prompt..."
            rows={2}
          />
        </div>
      </CardContent>
    </Card>
  );
}