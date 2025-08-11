import { ExecutionEngine } from './ExecutionEngine';
import { TextInputNodeExecutor } from './nodes/TextInputNode';
import { TextOutputNodeExecutor } from './nodes/TextOutputNode';
import { TextNodeExecutor } from './nodes/TextNode';
import { CombineNodeExecutor } from './nodes/CombineNode';
import { OllamaNodeExecutor } from './nodes/OllamaNode';
import { Workflow, BaseNode } from './types';

export async function testSimpleWorkflow() {
  console.log('=== Testing Simple Text Workflow ===');

  // Create execution engine and register node types
  const engine = new ExecutionEngine();
  engine.registerNodeType('text-input', new TextInputNodeExecutor());
  engine.registerNodeType('text-output', new TextOutputNodeExecutor());
  engine.registerNodeType('combine', new CombineNodeExecutor());

  // Create nodes
  const inputNode: BaseNode = {
    id: 'input-1',
    type: 'text-input',
    position: { x: 0, y: 0 },
    data: {
      label: 'Text Input',
      inputPorts: [],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Text output'
        }
      ],
      config: {
        text: 'Hello from the node system!'
      }
    }
  };

  const outputNode: BaseNode = {
    id: 'output-1',
    type: 'text-output',
    position: { x: 200, y: 0 },
    data: {
      label: 'Text Output',
      inputPorts: [
        {
          id: 'input',
          type: 'text',
          maxConnections: 1,
          required: true,
          description: 'Text to display'
        }
      ],
      outputPorts: [],
      config: {}
    }
  };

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
  engine.registerNodeType('text-input', new TextInputNodeExecutor());
  engine.registerNodeType('text-output', new TextOutputNodeExecutor());
  engine.registerNodeType('combine', new CombineNodeExecutor());

  // Create nodes: Input1 + Input2 → Combine → Output
  const input1: BaseNode = {
    id: 'input-1',
    type: 'text-input',
    position: { x: 0, y: 0 },
    data: {
      label: 'Text Input 1',
      inputPorts: [],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Text output'
        }
      ],
      config: {
        text: 'Hello'
      }
    }
  };

  const input2: BaseNode = {
    id: 'input-2',
    type: 'text-input',
    position: { x: 0, y: 100 },
    data: {
      label: 'Text Input 2',
      inputPorts: [],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Text output'
        }
      ],
      config: {
        text: 'World!'
      }
    }
  };

  const combineNode: BaseNode = {
    id: 'combine-1',
    type: 'combine',
    position: { x: 200, y: 50 },
    data: {
      label: 'Combine Text',
      inputPorts: [
        {
          id: 'text1',
          type: 'text',
          maxConnections: 1,
          required: true,
          description: 'Text input 1'
        },
        {
          id: 'text2',
          type: 'text',
          maxConnections: 1,
          required: true,
          description: 'Text input 2'
        }
      ],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Combined text output'
        }
      ],
      config: {
        mode: 'join',
        separator: ' ',
        inputCount: 2
      }
    }
  };

  const outputNode: BaseNode = {
    id: 'output-1',
    type: 'text-output',
    position: { x: 400, y: 50 },
    data: {
      label: 'Text Output',
      inputPorts: [
        {
          id: 'input',
          type: 'text',
          maxConnections: 1,
          required: true,
          description: 'Text to display'
        }
      ],
      outputPorts: [],
      config: {}
    }
  };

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
  engine.registerNodeType('text-input', new TextInputNodeExecutor());
  engine.registerNodeType('text-output', new TextOutputNodeExecutor());
  engine.registerNodeType('ollama', new OllamaNodeExecutor());

  // Create nodes: Text Input → Ollama AI → Text Output
  const inputNode: BaseNode = {
    id: 'input-1',
    type: 'text-input',
    position: { x: 0, y: 0 },
    data: {
      label: 'Prompt Input',
      inputPorts: [],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Prompt text'
        }
      ],
      config: {
        text: 'Write a short poem about coding.'
      }
    }
  };

  const ollamaNode: BaseNode = {
    id: 'ollama-1',
    type: 'ollama',
    position: { x: 200, y: 0 },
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
        model: 'llama3.2:latest',
        temperature: 0.7,
        max_tokens: 500,
        system_prompt: 'You are a helpful assistant.',
        stream: false
      }
    }
  };

  const outputNode: BaseNode = {
    id: 'output-1',
    type: 'text-output',
    position: { x: 400, y: 0 },
    data: {
      label: 'AI Response Output',
      inputPorts: [
        {
          id: 'input',
          type: 'text',
          maxConnections: 1,
          required: true,
          description: 'Text to display'
        }
      ],
      outputPorts: [],
      config: {}
    }
  };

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
    console.log('\n--- Connecting to Ollama at localhost:11434 ---');
    const results = await engine.executeWorkflow(workflow);
    
    console.log('\n=== Ollama Execution Results ===');
    for (const [nodeId, result] of results) {
      console.log(`Node ${nodeId}:`, result);
    }
    
    console.log('\n=== Ollama Test Complete ===');
    return results;
  } catch (error) {
    console.error('Ollama workflow execution failed:', error);
    console.error('Make sure Ollama is running at localhost:11434 and the model is available');
    throw error;
  }
}

export async function testTextNodeWorkflow() {
  console.log('=== Testing Unified TextNode Workflow ===');

  // Create execution engine and register node types
  const engine = new ExecutionEngine();
  engine.registerNodeType('text-input', new TextInputNodeExecutor());
  engine.registerNodeType('text', new TextNodeExecutor());

  // Test 1: TextNode as source (no input connected)
  console.log('\n--- Test 1: TextNode as Source ---');
  const sourceTextNode: BaseNode = {
    id: 'source-text',
    type: 'text',
    position: { x: 0, y: 0 },
    data: {
      label: 'Source Text Node',
      inputPorts: [
        {
          id: 'input',
          type: 'text',
          maxConnections: 1,
          required: false,
          description: 'Text input (optional)'
        }
      ],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Text output'
        }
      ],
      config: {
        text: 'Hello from source TextNode!'
      }
    }
  };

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
  const inputNode: BaseNode = {
    id: 'input-1',
    type: 'text-input',
    position: { x: 0, y: 0 },
    data: {
      label: 'Input Source',
      inputPorts: [],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Text output'
        }
      ],
      config: {
        text: 'Input from TextInputNode!'
      }
    }
  };

  const passthroughTextNode: BaseNode = {
    id: 'passthrough-text',
    type: 'text',
    position: { x: 200, y: 0 },
    data: {
      label: 'Passthrough Text Node',
      inputPorts: [
        {
          id: 'input',
          type: 'text',
          maxConnections: 1,
          required: false,
          description: 'Text input (optional)'
        }
      ],
      outputPorts: [
        {
          id: 'output',
          type: 'text',
          maxConnections: -1,
          required: false,
          description: 'Text output'
        }
      ],
      config: {
        text: 'This should be ignored since input is connected'
      }
    }
  };

  const workflow2: Workflow = {
    nodes: [inputNode, passthroughTextNode],
    connections: [
      {
        id: 'conn-1',
        sourceNode: 'input-1',
        sourcePort: 'output',
        targetNode: 'passthrough-text',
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