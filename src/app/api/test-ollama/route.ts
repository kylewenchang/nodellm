import { NextRequest, NextResponse } from 'next/server';
import { testOllamaWorkflow } from '@/lib/test-workflow';

export async function GET() {
  try {
    console.log('Starting Ollama integration test via API...');
    
    const results = await testOllamaWorkflow();
    
    return NextResponse.json({
      success: true,
      message: 'Ollama integration test completed successfully!',
      results: Array.from(results.entries()).map(([nodeId, result]) => ({
        nodeId,
        result
      }))
    });
  } catch (error) {
    console.error('Ollama integration test failed:', error);
    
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