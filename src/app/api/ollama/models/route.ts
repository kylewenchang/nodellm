import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const response = await fetch('http://localhost:11434/api/tags', {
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

    return NextResponse.json({
      success: true,
      models
    });
  } catch (error) {
    console.error('Failed to fetch Ollama models:', error);
    
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
      troubleshooting: [
        'Make sure Ollama is running: ollama serve',
        'Install a model: ollama pull llama3.2',
        'Check if Ollama is accessible: curl http://localhost:11434/api/tags'
      ]
    }, { status: 500 });
  }
}