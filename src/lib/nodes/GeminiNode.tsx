'use client';

import React, { useState } from 'react';
import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor, NodeConfigComponent, NodeConfigProps, NodeUIDefinition } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Sparkles } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import { ImageData } from './ImageNode';

export interface GeminiConfig {
  model: string;
  temperature?: number;
  maxOutputTokens?: number;
  systemInstruction?: string;
  apiKey: string;
  stream?: boolean;
}

export class GeminiNodeExecutor extends NodeExecutor {
  getConfigComponent(): NodeConfigComponent {
    return GeminiNodeConfig;
  }

  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'gemini',
      label: 'Gemini',
      description: 'Google Gemini AI model with multimodal support',
      icon: Sparkles,
      category: 'ai'
    };
  }

  getNodeDefinition(): Pick<BaseNode, 'type' | 'data'> {
    return {
      type: 'gemini',
      data: {
        label: 'Gemini',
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
            description: 'System instruction (optional)'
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
            description: 'Response metadata (usage, safety ratings, etc.)'
          }
        ],
        config: {
          model: 'gemini-2.0-flash-exp',
          temperature: 0.7,
          maxOutputTokens: 2048,
          systemInstruction: '',
          apiKey: '',
          stream: false
        }
      }
    };
  }

  async execute(context: ExecutionContext): Promise<ExecutionResult> {
    const config = context.config as GeminiConfig;
    const promptInput = context.inputs.prompt;
    const systemInstruction = context.inputs.system as string || config.systemInstruction || '';

    if (!promptInput) {
      return {
        success: false,
        outputs: {},
        error: 'No prompt provided'
      };
    }

    if (!config.apiKey) {
      return {
        success: false,
        outputs: {},
        error: 'API key is required for Gemini'
      };
    }

    try {
      const genAI = new GoogleGenAI({ apiKey: config.apiKey });

      // Debug logging
      console.log('GeminiNode received input:', {
        type: typeof promptInput,
        value: promptInput,
        hasData: promptInput && typeof promptInput === 'object' && 'data' in promptInput,
        hasMimeType: promptInput && typeof promptInput === 'object' && 'mimeType' in promptInput,
        hasCombined: promptInput && typeof promptInput === 'object' && 'combined' in promptInput
      });

      // Handle multimodal input from CombineNode
      if (typeof promptInput === 'object' && promptInput.combined) {
        const multimodalInput = promptInput as { images: ImageData[]; text: string; combined: boolean };
        const response = await this.callGeminiMultimodal(
          genAI,
          multimodalInput.text, 
          multimodalInput.images, 
          systemInstruction, 
          config
        );
        
        return {
          success: true,
          outputs: {
            response: response.text,
            metadata: response.metadata
          }
        };
      }

      // Handle raw ImageData directly from Image Node
      if (typeof promptInput === 'object' && promptInput !== null && 
          'data' in promptInput && 'mimeType' in promptInput && !promptInput.combined) {
        const imageData = promptInput as ImageData;
        const response = await this.callGeminiMultimodal(
          genAI,
          '', // Empty text prompt - rely on system instruction
          [imageData], 
          systemInstruction, 
          config
        );
        
        return {
          success: true,
          outputs: {
            response: response.text,
            metadata: response.metadata
          }
        };
      }

      // Handle text-only input
      const response = await this.callGemini(genAI, String(promptInput), systemInstruction, config);
      
      return {
        success: true,
        outputs: {
          response: response.text,
          metadata: response.metadata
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

  private async callGemini(
    genAI: GoogleGenAI,
    prompt: string, 
    systemInstruction: string, 
    config: GeminiConfig
  ): Promise<{ text: string; metadata: Record<string, unknown> }> {
    try {
      if (config.stream) {
        return await this.callGeminiStreaming(genAI, prompt, systemInstruction, config);
      }

      const response = await genAI.models.generateContent({
        model: config.model,
        contents: prompt,
        config: {
          systemInstruction: systemInstruction || undefined,
          generationConfig: {
            temperature: config.temperature || 0.7,
            maxOutputTokens: config.maxOutputTokens || 2048
          }
        }
      });

      return {
        text: response.text || '',
        metadata: {
          model: config.model,
          usageMetadata: response.usageMetadata,
          candidates: response.candidates?.map(c => ({
            finishReason: c.finishReason,
            safetyRatings: c.safetyRatings
          }))
        }
      };
    } catch (error) {
      throw new Error(`Gemini API error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async callGeminiStreaming(
    genAI: GoogleGenAI,
    prompt: string, 
    systemInstruction: string, 
    config: GeminiConfig
  ): Promise<{ text: string; metadata: Record<string, unknown> }> {
    let fullResponse = '';
    let lastMetadata: Record<string, unknown> | null = null;

    const response = await genAI.models.generateContentStream({
      model: config.model,
      contents: prompt,
      config: {
        systemInstruction: systemInstruction || undefined,
        generationConfig: {
          temperature: config.temperature || 0.7,
          maxOutputTokens: config.maxOutputTokens || 2048
        }
      }
    });

    for await (const chunk of response) {
      if (chunk.text) {
        fullResponse += chunk.text;
      }
      if (chunk.usageMetadata || chunk.candidates) {
        lastMetadata = {
          model: config.model,
          usageMetadata: chunk.usageMetadata,
          candidates: chunk.candidates?.map(c => ({
            finishReason: c.finishReason,
            safetyRatings: c.safetyRatings
          }))
        };
      }
    }

    return {
      text: fullResponse,
      metadata: lastMetadata || { model: config.model }
    };
  }

  private async callGeminiMultimodal(
    genAI: GoogleGenAI,
    prompt: string, 
    images: ImageData[], 
    systemInstruction: string, 
    config: GeminiConfig
  ): Promise<{ text: string; metadata: Record<string, unknown> }> {
    try {
      // Convert images to Gemini format
      console.log('Gemini processing images:', images.map(img => ({
        hasData: !!img.data,
        dataLength: img.data?.length || 0,
        mimeType: img.mimeType,
        hasCommaInData: img.data?.includes(',') || false
      })));
      
      const imageParts = images.map(img => {
        const processedData = img.data.includes(',') ? img.data.split(',')[1] : img.data;
        console.log('Processed image data length:', processedData.length);
        return {
          inlineData: {
            data: processedData, // Handle both prefixed and raw base64
            mimeType: img.mimeType || 'image/jpeg'
          }
        };
      });

      // Create multipart content
      const contents = [
        { text: prompt },
        ...imageParts
      ];

      if (config.stream) {
        let fullResponse = '';
        let lastMetadata: Record<string, unknown> | null = null;

        const response = await genAI.models.generateContentStream({
          model: config.model,
          contents: contents,
          config: {
            systemInstruction: systemInstruction || undefined,
            generationConfig: {
              temperature: config.temperature || 0.7,
              maxOutputTokens: config.maxOutputTokens || 2048
            }
          }
        });

        for await (const chunk of response) {
          if (chunk.text) {
            fullResponse += chunk.text;
          }
          if (chunk.usageMetadata || chunk.candidates) {
            lastMetadata = {
              model: config.model,
              usageMetadata: chunk.usageMetadata,
              candidates: chunk.candidates?.map(c => ({
                finishReason: c.finishReason,
                safetyRatings: c.safetyRatings
              }))
            };
          }
        }

        return {
          text: fullResponse,
          metadata: lastMetadata || { model: config.model }
        };
      }

      const response = await genAI.models.generateContent({
        model: config.model,
        contents: contents,
        config: {
          systemInstruction: systemInstruction || undefined,
          generationConfig: {
            temperature: config.temperature || 0.7,
            maxOutputTokens: config.maxOutputTokens || 2048
          }
        }
      });

      return {
        text: response.text || '',
        metadata: {
          model: config.model,
          usageMetadata: response.usageMetadata,
          candidates: response.candidates?.map(c => ({
            finishReason: c.finishReason,
            safetyRatings: c.safetyRatings
          }))
        }
      };
    } catch (error) {
      throw new Error(`Gemini multimodal API error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

// Gemini Node Configuration Component
function GeminiNodeConfig({ node, onConfigChange }: NodeConfigProps) {
  const config = node.data.config as GeminiConfig;
  const [showApiKey, setShowApiKey] = useState(false);

  const handleChange = (key: string, value: string | number | boolean) => {
    onConfigChange({ [key]: value });
  };

  const geminiModels = [
    'gemini-2.0-flash-exp',
    'gemini-1.5-flash',
    'gemini-1.5-flash-8b',
    'gemini-1.5-pro',
    'gemini-pro',
    'gemini-pro-vision'
  ];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Gemini Configuration</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label className="text-sm font-medium mb-2 block">API Key</label>
          <div className="space-y-2">
            <Input
              type={showApiKey ? "text" : "password"}
              value={config.apiKey || ''}
              onChange={(e) => handleChange('apiKey', e.target.value)}
              placeholder="Enter your Gemini API key"
            />
            <div className="flex items-center space-x-2">
              <Switch
                id="show-api-key"
                checked={showApiKey}
                onCheckedChange={setShowApiKey}
              />
              <label htmlFor="show-api-key" className="text-xs">Show API key</label>
            </div>
            <div className="text-xs text-muted-foreground">
              Get your API key from <a 
                href="https://aistudio.google.com/app/apikey" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-blue-500 hover:underline"
              >
                Google AI Studio
              </a>
            </div>
          </div>
        </div>

        <div>
          <label className="text-sm font-medium mb-2 block">Model</label>
          <Select value={config.model || 'gemini-2.0-flash-exp'} onValueChange={(model) => handleChange('model', model)}>
            <SelectTrigger>
              <SelectValue placeholder="Select a model" />
            </SelectTrigger>
            <SelectContent>
              {geminiModels.map((model) => (
                <SelectItem key={model} value={model}>
                  {model}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <label className="text-sm font-medium mb-2 block">Max Output Tokens</label>
          <Input
            type="number"
            min="1"
            max="8192"
            value={config.maxOutputTokens || 2048}
            onChange={(e) => handleChange('maxOutputTokens', parseInt(e.target.value))}
          />
        </div>
        
        <div>
          <label className="text-sm font-medium mb-2 block">System Instruction</label>
          <Textarea
            value={config.systemInstruction || ''}
            onChange={(e) => handleChange('systemInstruction', e.target.value)}
            placeholder="System instruction..."
            rows={2}
          />
        </div>

        <div className="flex items-center space-x-2">
          <Switch
            id="stream"
            checked={config.stream || false}
            onCheckedChange={(checked) => handleChange('stream', checked)}
          />
          <label htmlFor="stream" className="text-sm">Enable streaming</label>
        </div>
      </CardContent>
    </Card>
  );
}