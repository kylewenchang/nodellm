import { ExecutionContext, ExecutionResult, NodeExecutor, NodeUIDefinition, BaseNode } from '../types';
import { ImageData } from '../ui/ImageNodeConfig';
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
  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'ollama',
      label: 'Ollama',
      description: 'Local AI model with multimodal support',
      icon: () => null, // Will be provided by UI layer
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
      console.log('OLD OllamaNodeExecutor received input:', {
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
        console.log('OLD OllamaNodeExecutor: Detected raw ImageData, processing as multimodal');
        const imageData = promptInput as ImageData;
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