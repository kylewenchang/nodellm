import { NextResponse } from 'next/server';
import { testDynamicPorts } from '@/lib/test-dynamic-ports';

export async function GET() {
  try {
    console.log('Starting dynamic ports test via API...');
    
    const results = await testDynamicPorts();
    
    return NextResponse.json({
      success: true,
      message: 'Dynamic ports test completed successfully!',
      results: Array.from(results.entries()).map(([nodeId, result]) => ({
        nodeId,
        result
      }))
    });
  } catch (error) {
    console.error('Dynamic ports test failed:', error);
    
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }, { status: 500 });
  }
}