import { testOllamaWorkflow } from './test-workflow';
import { getOllamaUrl } from './settings';

async function runOllamaTest() {
  try {
    console.log('Starting Ollama integration test...');
    console.log('Make sure Ollama is running with: ollama serve');
    console.log('And that you have a model installed like: ollama pull llama2\n');
    
    await testOllamaWorkflow();
    
    console.log('\n✅ Ollama integration test completed successfully!');
  } catch (error) {
    console.error('\n❌ Ollama integration test failed:', error);
    console.error('\nTroubleshooting:');
    console.error('1. Make sure Ollama is running: ollama serve');
    console.error('2. Install a model: ollama pull llama2');
    console.error(`3. Check if Ollama is accessible: curl ${getOllamaUrl()}/api/tags`);
    process.exit(1);
  }
}

// Run the test if this file is executed directly
if (require.main === module) {
  runOllamaTest();
}

export { runOllamaTest };