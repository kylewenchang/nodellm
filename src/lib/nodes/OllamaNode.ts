import { BaseNode, ExecutionContext, ExecutionResult, NodeExecutor } from '../types';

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
  getNodeDefinition(): Pick<BaseNode, 'type' | 'data'> {
    return {
      type: 'ollama',
      data: {
        label: 'Ollama AI Model',
        inputPorts: [
          {
            id: 'prompt',
            type: 'text',
            maxConnections: 1,
            required: true,
            description: 'Text prompt for the AI model'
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
    const prompt = context.inputs.prompt as string;
    const systemPrompt = context.inputs.system as string || config.system_prompt || '';

    if (!prompt) {
      return {
        success: false,
        outputs: {},
        error: 'No prompt provided'
      };
    }

    try {
      const response = await this.callOllama(prompt, systemPrompt, config);
      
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
    const ollamaUrl = 'http://localhost:11434/api/generate';
    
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
}