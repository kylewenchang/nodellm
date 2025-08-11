import { Connection, NodeExecutor, ExecutionContext, ExecutionResult, Workflow, NodeData } from './types';

export class ExecutionEngine {
  private nodeExecutors: Map<string, NodeExecutor> = new Map();

  registerNodeType(nodeType: string, executor: NodeExecutor) {
    this.nodeExecutors.set(nodeType, executor);
  }

  async executeWorkflow(workflow: Workflow): Promise<Map<string, ExecutionResult>> {
    const results = new Map<string, ExecutionResult>();
    const executionOrder = this.topologicalSort(workflow);
    
    console.log('Execution order:', executionOrder);

    for (const nodeId of executionOrder) {
      const node = workflow.nodes.find(n => n.id === nodeId);
      if (!node) {
        console.error(`Node ${nodeId} not found`);
        continue;
      }

      const executor = this.nodeExecutors.get(node.type);
      if (!executor) {
        console.error(`No executor found for node type: ${node.type}`);
        continue;
      }

      const inputs = this.collectInputsForNode(nodeId, workflow, results);
      
      const context: ExecutionContext = {
        nodeId,
        inputs,
        config: node.data.config
      };

      console.log(`Executing node ${nodeId} (${node.type}):`, context);

      try {
        const result = await executor.execute(context);
        results.set(nodeId, result);
        
        if (!result.success) {
          console.error(`Node ${nodeId} failed:`, result.error);
          break;
        }
      } catch (error) {
        console.error(`Node ${nodeId} threw error:`, error);
        results.set(nodeId, {
          success: false,
          outputs: {},
          error: String(error)
        });
        break;
      }
    }

    return results;
  }

  private topologicalSort(workflow: Workflow): string[] {
    const visited = new Set<string>();
    const temp = new Set<string>();
    const result: string[] = [];

    const visit = (nodeId: string) => {
      if (temp.has(nodeId)) {
        throw new Error(`Cycle detected involving node ${nodeId}`);
      }
      if (visited.has(nodeId)) return;

      temp.add(nodeId);

      // Visit all nodes that depend on this node's output
      const dependents = workflow.connections
        .filter(connection => connection.source === nodeId)
        .map(connection => connection.target);

      for (const dependent of dependents) {
        visit(dependent);
      }

      temp.delete(nodeId);
      visited.add(nodeId);
      result.unshift(nodeId); // Add to beginning for correct order
    };

    // Visit all nodes
    for (const node of workflow.nodes) {
      if (!visited.has(node.id)) {
        visit(node.id);
      }
    }

    return result;
  }

  private collectInputsForNode(nodeId: string, workflow: Workflow, results: Map<string, ExecutionResult>): NodeData {
    const inputs: NodeData = {};

    // Find all edges that target this node
    const incomingConnections = workflow.connections.filter(connection => connection.target === nodeId);

    for (const connection of incomingConnections) {
      const sourceResult = results.get(connection.source);
      if (sourceResult && sourceResult.success) {
        const outputValue = sourceResult.outputs[connection.sourcePort];
        inputs[connection.targetPort] = outputValue;
      }
    }

    return inputs;
  }
}