import { ExecutionEngine } from './ExecutionEngine';
import { TextNodeExecutor } from './execution/TextNodeExecutor';
import { CombineNodeExecutor } from './nodes/CombineNode';
import { OllamaNodeExecutor } from './execution/OllamaNodeExecutor';
import { Workflow, BaseNode, NodeExecutor } from './types';
import { getOllamaUrl } from './settings';

// Helper function to create nodes from executor definitions
function createNodeFromExecutor(nodeType: string, executor: NodeExecutor, id: string, label?: string, position?: { x: number, y: number }, configOverride?: any): BaseNode {
  const definition = executor.getNodeDefinition();
  return {
    id,
    type: nodeType,
    position: position || { x: 0, y: 0 },
    data: {
      ...definition.data,
      label: label || definition.data.label,
      config: configOverride || definition.data.config
    }
  };
}

export async function testSimpleWorkflow() {
  console.log('=== Testing Simple Text Workflow ===');

  // Create execution engine and register node types
  const engine = new ExecutionEngine();
  const textExecutor = new TextNodeExecutor();
  engine.registerNodeType('text', textExecutor);
  engine.registerNodeType('combine', new CombineNodeExecutor());

  // Create nodes using proper definitions
  const inputNode = createNodeFromExecutor(
    'text', 
    textExecutor, 
    'input-1', 
    'Text Input',
    { x: 0, y: 0 },
    { text: 'Hello from the node system!' }
  );

  const outputNode = createNodeFromExecutor(
    'text',
    textExecutor,
    'output-1',
    'Text Output', 
    { x: 200, y: 0 },
    { text: '' }
  );

  // Create workflow
  const workflow: Workflow = {
    nodes: [inputNode, outputNode],
    connections: [
      {
        id: 'edge-1',
        source: 'input-1',
        sourcePort: 'output',
        target: 'output-1',
        targetPort: 'input'
      }
    ]
  };

  console.log('Workflow:', JSON.stringify(workflow, null, 2));

  // Execute workflow
  try {
    const results = await engine.executeWorkflow(workflow);
    
    console.log('\n=== Execution Results ===');
    for (const [nodeId, result] of results) {
      console.log(`Node ${nodeId}:`, result);
    }
    
    console.log('\n=== Test Complete ===');
    return results;
  } catch (error) {
    console.error('Workflow execution failed:', error);
    throw error;
  }
}

export async function testCombineWorkflow() {
  console.log('\n=== Testing Combine Workflow ===');

  // Create execution engine and register node types
  const engine = new ExecutionEngine();
  const textExecutor = new TextNodeExecutor();
  const combineExecutor = new CombineNodeExecutor();
  engine.registerNodeType('text', textExecutor);
  engine.registerNodeType('combine', combineExecutor);

  // Create nodes: Input1 + Input2 → Combine → Output
  const input1 = createNodeFromExecutor(
    'text',
    textExecutor,
    'input-1',
    'Text Input 1',
    { x: 0, y: 0 },
    { text: 'Hello' }
  );

  const input2 = createNodeFromExecutor(
    'text',
    textExecutor,
    'input-2',
    'Text Input 2',
    { x: 0, y: 100 },
    { text: 'World!' }
  );

  const combineNode = createNodeFromExecutor(
    'combine',
    combineExecutor,
    'combine-1',
    'Combine Text',
    { x: 200, y: 50 },
    {
      mode: 'join',
      separator: ' ',
      inputCount: 2
    }
  );

  const outputNode = createNodeFromExecutor(
    'text',
    textExecutor,
    'output-1',
    'Text Output',
    { x: 400, y: 50 },
    { text: '' }
  );

  // Create workflow with fan-out pattern
  const workflow: Workflow = {
    nodes: [input1, input2, combineNode, outputNode],
    connections: [
      {
        id: 'edge-1',
        source: 'input-1',
        sourcePort: 'output',
        target: 'combine-1',
        targetPort: 'text1'
      },
      {
        id: 'edge-2',
        source: 'input-2',
        sourcePort: 'output',
        target: 'combine-1',
        targetPort: 'text2'
      },
      {
        id: 'edge-3',
        source: 'combine-1',
        sourcePort: 'output',
        target: 'output-1',
        targetPort: 'input'
      }
    ]
  };

  console.log('Combine Workflow:', JSON.stringify(workflow, null, 2));

  // Execute workflow
  try {
    const results = await engine.executeWorkflow(workflow);
    
    console.log('\n=== Combine Execution Results ===');
    for (const [nodeId, result] of results) {
      console.log(`Node ${nodeId}:`, result);
    }
    
    console.log('\n=== Combine Test Complete ===');
    return results;
  } catch (error) {
    console.error('Combine workflow execution failed:', error);
    throw error;
  }
}

export async function testOllamaWorkflow() {
  console.log('\n=== Testing Ollama AI Workflow ===');

  // Create execution engine and register node types
  const engine = new ExecutionEngine();
  const textExecutor = new TextNodeExecutor();
  const ollamaExecutor = new OllamaNodeExecutor();
  engine.registerNodeType('text', textExecutor);
  engine.registerNodeType('ollama', ollamaExecutor);

  // Create nodes: Text Input → Ollama AI → Text Output
  const inputNode = createNodeFromExecutor(
    'text',
    textExecutor,
    'input-1',
    'Prompt Input',
    { x: 0, y: 0 },
    { text: 'Write a short poem about coding.' }
  );

  const ollamaNode = createNodeFromExecutor(
    'ollama',
    ollamaExecutor,
    'ollama-1',
    'Ollama AI Model',
    { x: 200, y: 0 },
    {
      model: 'llama3.2:latest',
      temperature: 0.7,
      max_tokens: 500,
      system_prompt: 'You are a helpful assistant.',
      stream: false
    }
  );

  const outputNode = createNodeFromExecutor(
    'text',
    textExecutor,
    'output-1',
    'AI Response Output',
    { x: 400, y: 0 },
    { text: '' }
  );

  // Create workflow
  const workflow: Workflow = {
    nodes: [inputNode, ollamaNode, outputNode],
    connections: [
      {
        id: 'edge-1',
        source: 'input-1',
        sourcePort: 'output',
        target: 'ollama-1',
        targetPort: 'prompt'
      },
      {
        id: 'edge-2',
        source: 'ollama-1',
        sourcePort: 'response',
        target: 'output-1',
        targetPort: 'input'
      }
    ]
  };

  console.log('Ollama Workflow:', JSON.stringify(workflow, null, 2));

  // Execute workflow
  try {
    console.log(`\n--- Connecting to Ollama at ${getOllamaUrl()} ---`);
    const results = await engine.executeWorkflow(workflow);
    
    console.log('\n=== Ollama Execution Results ===');
    for (const [nodeId, result] of results) {
      console.log(`Node ${nodeId}:`, result);
    }
    
    console.log('\n=== Ollama Test Complete ===');
    return results;
  } catch (error) {
    console.error('Ollama workflow execution failed:', error);
    console.error(`Make sure Ollama is running at ${getOllamaUrl()} and the model is available`);
    throw error;
  }
}

export async function testTextNodeWorkflow() {
  console.log('=== Testing Unified TextNode Workflow ===');

  // Create execution engine and register node types
  const engine = new ExecutionEngine();
  const textExecutor = new TextNodeExecutor();
  engine.registerNodeType('text', textExecutor);

  // Test 1: TextNode as source (no input connected)
  console.log('\n--- Test 1: TextNode as Source ---');
  const sourceTextNode = createNodeFromExecutor(
    'text',
    textExecutor,
    'source-text',
    'Source Text Node',
    { x: 0, y: 0 },
    { text: 'Hello from source TextNode!' }
  );

  const workflow1: Workflow = {
    nodes: [sourceTextNode],
    connections: []
  };

  try {
    const results1 = await engine.executeWorkflow(workflow1);
    console.log('Source TextNode Result:', results1.get('source-text'));
  } catch (error) {
    console.error('Source TextNode test failed:', error);
  }

  // Test 2: TextNode as passthrough (input connected)
  console.log('\n--- Test 2: TextNode as Passthrough ---');
  const inputNode = createNodeFromExecutor(
    'text',
    textExecutor,
    'input-1',
    'Input Source',
    { x: 0, y: 0 },
    { text: 'Input from TextNode!' }
  );

  const passthroughTextNode = createNodeFromExecutor(
    'text',
    textExecutor,
    'passthrough-text',
    'Passthrough Text Node',
    { x: 200, y: 0 },
    { text: 'This should be ignored since input is connected' }
  );

  const workflow2: Workflow = {
    nodes: [inputNode, passthroughTextNode],
    connections: [
      {
        id: 'conn-1',
        source: 'input-1',
        sourcePort: 'output',
        target: 'passthrough-text',
        targetPort: 'input'
      }
    ]
  };

  try {
    const results2 = await engine.executeWorkflow(workflow2);
    console.log('Input Node Result:', results2.get('input-1'));
    console.log('Passthrough TextNode Result:', results2.get('passthrough-text'));
  } catch (error) {
    console.error('Passthrough TextNode test failed:', error);
  }

  console.log('\n=== TextNode Test Complete ===');
}