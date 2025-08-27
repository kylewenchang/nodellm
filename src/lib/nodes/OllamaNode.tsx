'use client';

import React, { useState, useEffect } from 'react';
import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor, NodeConfigComponent, NodeConfigProps, NodeUIDefinition } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Brain } from 'lucide-react';
import { ImageData } from './ImageNode';
import { getOllamaUrl } from '../settings';

export interface OllamaConfig {
  model: string;
  temperature?: number;
  max_tokens?: number;
  system_prompt?: string;
  stream?: boolean;
}

export interface OllamaResponse {
  model: string;
  created_at: string;
  response: string;
  done: boolean;
  context?: number[];
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

export class OllamaNodeExecutor extends NodeExecutor {
  getConfigComponent(): NodeConfigComponent {
    return OllamaNodeConfig;
  }

  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'ollama',
      label: 'Ollama',
      description: 'Local AI model with multimodal support',
      icon: Brain,
      category: 'ai'
    };
  }

  getNodeDefinition(): Pick<BaseNode, 'type' | 'data'> {
    return {
      type: 'ollama',
      data: {
        label: 'Ollama',
        inputPorts: [
          {
            id: 'prompt',
            type: 'any',
            maxConnections: 1,
            required: true,
            description: 'Text prompt or multimodal input (from CombineNode)'
          },
          {
            id: 'system',
            type: 'text',
            maxConnections: 1,
            required: false,
            description: 'System prompt (optional)'
          }
        ],
        outputPorts: [
          {
            id: 'response',
            type: 'text',
            maxConnections: -1,
            required: false,
            description: 'AI model response'
          },
          {
            id: 'metadata',
            type: 'json',
            maxConnections: -1,
            required: false,
            description: 'Response metadata (timing, token counts, etc.)'
          }
        ],
        config: {
          model: 'llama2',
          temperature: 0.7,
          max_tokens: 2000,
          system_prompt: '',
          stream: false
        }
      }
    };
  }

  async execute(context: ExecutionContext): Promise<ExecutionResult> {
    const config = context.config as OllamaConfig;
    const promptInput = context.inputs.prompt;
    const systemPrompt = context.inputs.system as string || config.system_prompt || '';

    if (!promptInput) {
      return {
        success: false,
        outputs: {},
        error: 'No prompt provided'
      };
    }

    try {
      // Debug logging
      console.log('OllamaNode received input:', {
        type: typeof promptInput,
        value: promptInput,
        hasData: promptInput && typeof promptInput === 'object' && 'data' in promptInput,
        hasMimeType: promptInput && typeof promptInput === 'object' && 'mimeType' in promptInput,
        hasCombined: promptInput && typeof promptInput === 'object' && 'combined' in promptInput
      });

      // Handle multimodal input from CombineNode
      if (typeof promptInput === 'object' && promptInput.combined) {
        const multimodalInput = promptInput as { images: ImageData[]; text: string; combined: boolean };
        const response = await this.callOllamaMultimodal(
          multimodalInput.text, 
          multimodalInput.images, 
          systemPrompt, 
          config
        );
        
        return {
          success: true,
          outputs: {
            response: response.response,
            metadata: {
              model: response.model,
              total_duration: response.total_duration,
              load_duration: response.load_duration,
              prompt_eval_count: response.prompt_eval_count,
              prompt_eval_duration: response.prompt_eval_duration,
              eval_count: response.eval_count,
              eval_duration: response.eval_duration,
              created_at: response.created_at
            }
          }
        };
      }

      // Handle raw ImageData directly from Image Node
      if (typeof promptInput === 'object' && promptInput !== null && 
          'data' in promptInput && 'mimeType' in promptInput && !promptInput.combined) {
        console.log('OllamaNode: Detected raw ImageData, processing as multimodal');
        const imageData = promptInput as ImageData;
        console.log('ImageData details:', {
          hasData: !!imageData.data,
          mimeType: imageData.mimeType,
          fileName: imageData.fileName,
          dataLength: imageData.data?.length || 0
        });
        
        const response = await this.callOllamaMultimodal(
          systemPrompt || 'Describe what you see in this image.', // Use system prompt or default
          [imageData], 
          systemPrompt, 
          config
        );
        
        return {
          success: true,
          outputs: {
            response: response.response,
            metadata: {
              model: response.model,
              total_duration: response.total_duration,
              load_duration: response.load_duration,
              prompt_eval_count: response.prompt_eval_count,
              prompt_eval_duration: response.prompt_eval_duration,
              eval_count: response.eval_count,
              eval_duration: response.eval_duration,
              created_at: response.created_at
            }
          }
        };
      }

      // Handle text-only input
      const response = await this.callOllama(String(promptInput), systemPrompt, config);
      
      return {
        success: true,
        outputs: {
          response: response.response,
          metadata: {
            model: response.model,
            total_duration: response.total_duration,
            load_duration: response.load_duration,
            prompt_eval_count: response.prompt_eval_count,
            prompt_eval_duration: response.prompt_eval_duration,
            eval_count: response.eval_count,
            eval_duration: response.eval_duration,
            created_at: response.created_at
          }
        }
      };
    } catch (error) {
      return {
        success: false,
        outputs: {},
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  private async callOllama(prompt: string, systemPrompt: string, config: OllamaConfig): Promise<OllamaResponse> {
    const ollamaUrl = `${getOllamaUrl()}/api/generate`;
    
    const requestBody = {
      model: config.model,
      prompt: prompt,
      system: systemPrompt || undefined,
      stream: config.stream || false,
      options: {
        temperature: config.temperature || 0.7,
        num_predict: config.max_tokens || 2000
      }
    };

    const response = await fetch(ollamaUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
    }

    if (config.stream) {
      return await this.handleStreamingResponse(response);
    } else {
      const data = await response.json() as OllamaResponse;
      return data;
    }
  }

  private async handleStreamingResponse(response: any): Promise<OllamaResponse> {
    let fullResponse = '';
    let lastResponseData: OllamaResponse | null = null;

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Unable to read streaming response');
    }

    const decoder = new TextDecoder();

    try {
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          try {
            const data = JSON.parse(line) as OllamaResponse;
            fullResponse += data.response;
            lastResponseData = data;

            if (data.done) {
              return {
                ...lastResponseData,
                response: fullResponse
              };
            }
          } catch (parseError) {
            console.warn('Failed to parse streaming chunk:', parseError);
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    if (lastResponseData) {
      return {
        ...lastResponseData,
        response: fullResponse
      };
    }

    throw new Error('No valid response received from Ollama stream');
  }

  private async callOllamaMultimodal(
    prompt: string, 
    images: ImageData[], 
    systemPrompt: string, 
    config: OllamaConfig
  ): Promise<OllamaResponse> {
    const ollamaUrl = `${getOllamaUrl()}/api/generate`;
    
    // Convert images to Ollama format (base64)
    const imagePrompts = images.map(img => img.data);
    
    console.log('OllamaNode: Sending multimodal request:', {
      prompt,
      systemPrompt,
      imageCount: images.length,
      imageDataLengths: images.map(img => img.data?.length || 0),
      model: config.model
    });
    
    const requestBody = {
      model: config.model,
      prompt: prompt,
      system: systemPrompt || undefined,
      images: imagePrompts, // Ollama expects an array of base64 image strings
      stream: config.stream || false,
      options: {
        temperature: config.temperature || 0.7,
        num_predict: config.max_tokens || 2000
      }
    };
    
    console.log('Request body structure:', {
      hasModel: !!requestBody.model,
      hasPrompt: !!requestBody.prompt,
      hasSystem: !!requestBody.system,
      hasImages: !!requestBody.images,
      imageArrayLength: requestBody.images?.length || 0
    });

    const response = await fetch(ollamaUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
    }

    if (config.stream) {
      return await this.handleStreamingResponse(response);
    } else {
      const data = await response.json() as OllamaResponse;
      return data;
    }
  }
}

// Ollama Model Selection Component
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

// Ollama Node Configuration Component
function OllamaNodeConfig({ node, onConfigChange }: NodeConfigProps) {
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