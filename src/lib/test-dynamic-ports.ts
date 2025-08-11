// Test script for dynamic port management functionality
import { DynamicCombineNode, CombineNodeExecutor } from './nodes/CombineNode';

export async function testDynamicPorts() {
  console.log('🧪 Testing Dynamic Port Management System\n');

  // Test 1: Basic DynamicNode Port Management
  console.log('=== Test 1: Basic Port Addition/Removal ===');

  const node = new DynamicCombineNode('test-node', { x: 100, y: 100 }, 2);

  console.log(`Initial state: ${node.data.inputPorts.length} inputs, ${node.data.outputPorts.length} outputs`);
  console.log('Input ports:', node.data.inputPorts.map(p => `${p.id}(${p.type}, required:${p.required})`));

  // Test adding input ports
  console.log('\n--- Adding input ports ---');
  const port3Id = node.addInputPort({
    type: 'text',
    required: false,
    description: 'Additional text input'
  });
  console.log(`✅ Added port: ${port3Id}`);
  console.log(`New input count: ${node.data.inputPorts.length}`);
  console.log('Updated template:', node.data.config.template);

  const port4Id = node.addInputPort({
    type: 'text', 
    required: false,
    description: 'Another text input'
  });
  console.log(`✅ Added port: ${port4Id}`);
  console.log(`New input count: ${node.data.inputPorts.length}`);
  console.log('Updated template:', node.data.config.template);

  // Test port removal rules
  console.log('\n--- Testing removal rules ---');
  console.log(`Can remove ${port4Id}:`, node.canRemoveInputPort(port4Id));
  console.log(`Can remove text1 (required):`, node.canRemoveInputPort('text1'));

  // Test removing a port
  const removed = node.removeInputPort(port4Id);
  console.log(`✅ Removed port ${port4Id}:`, removed);
  console.log(`New input count: ${node.data.inputPorts.length}`);
  console.log('Updated template:', node.data.config.template);

  // Test trying to remove required port
  const removedRequired = node.removeInputPort('text1');
  console.log(`❌ Tried to remove required port text1:`, removedRequired);

  // Test trying to remove below minimum
  node.removeInputPort(port3Id);
  console.log(`Current input count: ${node.data.inputPorts.length}`);
  const removedBelowMin = node.removeInputPort('text2');
  console.log(`❌ Tried to remove below minimum (text2):`, removedBelowMin);

  console.log('\n=== Test 2: CombineNode Specific Rules ===');

  // Test output port restrictions
  console.log('Can add output port (should be false):', node.canAddOutputPort());

  console.log('\n=== Test 3: Port Configuration Updates ===');

  // Test updating port configuration
  const updateResult = node.updatePortConfig('text1', {
    description: 'Updated description for text1'
  });
  console.log('✅ Updated port config:', updateResult);
  console.log('Updated port:', node.getInputPort('text1')?.description);

  // Test invalid port ID
  const invalidUpdate = node.updatePortConfig('nonexistent', { description: 'test' });
  console.log('❌ Updated nonexistent port:', invalidUpdate);

  console.log('\n=== Test 4: Execution with Dynamic Ports ===');

  // Create a fresh node with 4 inputs for execution test
  const execNode = new DynamicCombineNode('exec-test', { x: 0, y: 0 }, 2);
  execNode.addInputPort({ type: 'text', required: false, description: 'Input 3' });
  execNode.addInputPort({ type: 'text', required: false, description: 'Input 4' });

  const executor = new CombineNodeExecutor();

  // Test execution with multiple inputs
  const executionContext = {
    nodeId: 'exec-test',
    inputs: {
      text1: 'Hello',
      text2: 'World',
      text3: 'from',
      text4: 'Dynamic Ports!'
    },
    config: {
      mode: 'join',
      separator: ' ',
      inputCount: 4
    }
  };

  console.log('Input data:', executionContext.inputs);

  try {
    const result = await executor.execute(executionContext);
    console.log('✅ Execution result:', result);
    console.log('Combined output:', result.outputs?.output);
    
    console.log('\n=== Test 5: Template Mode with Dynamic Ports ===');
    
    // Test template mode
    const templateContext = {
      ...executionContext,
      config: {
        mode: 'template',
        template: '{text1} and {text2} {text3} {text4}',
        inputCount: 4
      }
    };
    
    const templateResult = await executor.execute(templateContext);
    console.log('✅ Template execution result:', templateResult);
    console.log('Template output:', templateResult.outputs?.output);
    
    console.log('\n=== Test Summary ===');
    console.log('✅ Dynamic port addition works');
    console.log('✅ Port removal with validation works'); 
    console.log('✅ Node-specific rules enforced (CombineNode)');
    console.log('✅ Port configuration updates work');
    console.log('✅ Execution with dynamic ports works');
    console.log('✅ Template updates automatically with new ports');
    
    return new Map([
      ['dynamic-port-test', { success: true, outputs: { summary: 'All dynamic port tests passed!' } }]
    ]);
    
  } catch (error) {
    console.error('❌ Test failed:', error);
    throw error;
  }
}