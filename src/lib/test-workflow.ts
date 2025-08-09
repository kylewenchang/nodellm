import { ExecutionEngine } from './ExecutionEngine';
import { TextInputNodeExecutor } from './nodes/TextInputNode';
import { TextOutputNodeExecutor } from './nodes/TextOutputNode';
import { CombineNodeExecutor } from './nodes/CombineNode';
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
    edges: [
      {
        id: 'edge-1',
        source: 'input-1',
        sourceHandle: 'output',
        target: 'output-1',
        targetHandle: 'input'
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
    edges: [
      {
        id: 'edge-1',
        source: 'input-1',
        sourceHandle: 'output',
        target: 'combine-1',
        targetHandle: 'text1'
      },
      {
        id: 'edge-2',
        source: 'input-2',
        sourceHandle: 'output',
        target: 'combine-1',
        targetHandle: 'text2'
      },
      {
        id: 'edge-3',
        source: 'combine-1',
        sourceHandle: 'output',
        target: 'output-1',
        targetHandle: 'input'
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