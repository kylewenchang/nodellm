import { BaseNode, Connection, NodeExecutor, ExecutionContext, ExecutionResult, Workflow, NodeData, PortType } from './types';

// Extensible progress architecture
export enum NodeStatus {
  PENDING = 'pending',
  RUNNING = 'running', 
  COMPLETED = 'completed',
  FAILED = 'failed'
}

export interface ProgressUpdate {
  nodeId: string;
  progress: number;      // 0.0 to 1.0
  status: NodeStatus;
  message?: string;      // "Loading model...", "Processing batch 3/10"
  metadata?: any;        // Future: custom data, substeps, etc.
}

export type ProgressCallback = (update: ProgressUpdate) => void;

// Optional interface for future granular progress
export interface ProgressCapable {
  onProgress?: (callback: ProgressCallback) => void;
}

// Workflow change events
export type WorkflowEvent = 
  | { type: 'nodeAdded', node: BaseNode }
  | { type: 'nodeRemoved', nodeId: string }
  | { type: 'nodeUpdated', node: BaseNode }
  | { type: 'connectionAdded', connection: Connection }
  | { type: 'connectionRemoved', connectionId: string }
  | { type: 'workflowCleared' };

export type WorkflowEventCallback = (event: WorkflowEvent) => void;

export class ExecutionEngine {
  // Persistent workflow storage - source of truth
  private nodes: Map<string, BaseNode> = new Map();
  private connections: Map<string, Connection> = new Map();
  
  // Execution system
  private nodeExecutors: Map<string, NodeExecutor> = new Map();
  
  // Observer pattern for UI updates
  private progressCallbacks: Set<ProgressCallback> = new Set();
  private workflowEventCallbacks: Set<WorkflowEventCallback> = new Set();
  
  // Execution state
  private isExecuting: boolean = false;
  private currentExecutionResults: Map<string, ExecutionResult> = new Map();

  // === NODE EXECUTOR REGISTRATION ===
  
  registerNodeType(nodeType: string, executor: NodeExecutor): void {
    this.nodeExecutors.set(nodeType, executor);
  }
  
  // === WORKFLOW MANAGEMENT (Source of Truth) ===
  
  addNode(node: BaseNode): boolean {
    if (this.nodes.has(node.id)) {
      return false; // Node already exists
    }
    
    this.nodes.set(node.id, node);
    this.emitWorkflowEvent({ type: 'nodeAdded', node });
    return true;
  }
  
  removeNode(nodeId: string): boolean {
    const node = this.nodes.get(nodeId);
    if (!node) {
      return false;
    }
    
    // Remove all connections involving this node
    const connectionsToRemove = Array.from(this.connections.values())
      .filter(conn => conn.source === nodeId || conn.target === nodeId);
    
    connectionsToRemove.forEach(conn => {
      this.connections.delete(conn.id);
      this.emitWorkflowEvent({ type: 'connectionRemoved', connectionId: conn.id });
    });
    
    this.nodes.delete(nodeId);
    this.emitWorkflowEvent({ type: 'nodeRemoved', nodeId });
    return true;
  }
  
  updateNode(nodeId: string, updatedNode: BaseNode): boolean {
    if (!this.nodes.has(nodeId) || updatedNode.id !== nodeId) {
      return false;
    }
    
    this.nodes.set(nodeId, updatedNode);
    this.emitWorkflowEvent({ type: 'nodeUpdated', node: updatedNode });
    return true;
  }
  
  getNode(nodeId: string): BaseNode | undefined {
    return this.nodes.get(nodeId);
  }
  
  getAllNodes(): BaseNode[] {
    return Array.from(this.nodes.values());
  }
  
  addConnection(connection: Connection): boolean {
    // Validate connection
    if (!this.validateConnection(connection)) {
      return false;
    }
    
    this.connections.set(connection.id, connection);
    this.emitWorkflowEvent({ type: 'connectionAdded', connection });
    return true;
  }
  
  removeConnection(connectionId: string): boolean {
    if (!this.connections.has(connectionId)) {
      return false;
    }
    
    this.connections.delete(connectionId);
    this.emitWorkflowEvent({ type: 'connectionRemoved', connectionId });
    return true;
  }
  
  getConnection(connectionId: string): Connection | undefined {
    return this.connections.get(connectionId);
  }
  
  getAllConnections(): Connection[] {
    return Array.from(this.connections.values());
  }
  
  getWorkflow(): Workflow {
    return {
      nodes: this.getAllNodes(),
      connections: this.getAllConnections()
    };
  }
  
  setWorkflow(workflow: Workflow): void {
    // Clear existing workflow
    this.nodes.clear();
    this.connections.clear();
    this.emitWorkflowEvent({ type: 'workflowCleared' });
    
    // Add nodes
    workflow.nodes.forEach(node => {
      this.nodes.set(node.id, node);
      this.emitWorkflowEvent({ type: 'nodeAdded', node });
    });
    
    // Add connections
    workflow.connections.forEach(connection => {
      this.connections.set(connection.id, connection);
      this.emitWorkflowEvent({ type: 'connectionAdded', connection });
    });
  }
  
  clearWorkflow(): void {
    this.nodes.clear();
    this.connections.clear();
    this.currentExecutionResults.clear();
    this.emitWorkflowEvent({ type: 'workflowCleared' });
  }
  
  // === CONNECTION VALIDATION ===
  
  private validateConnection(connection: Connection): boolean {
    const sourceNode = this.nodes.get(connection.source);
    const targetNode = this.nodes.get(connection.target);
    
    if (!sourceNode || !targetNode) {
      console.error('Connection validation failed: Node not found', {
        sourceNodeId: connection.source,
        targetNodeId: connection.target,
        sourceExists: !!sourceNode,
        targetExists: !!targetNode,
        availableNodes: Array.from(this.nodes.keys())
      });
      return false;
    }
    
    // Find source and target ports
    const sourcePort = sourceNode.data.outputPorts.find(p => p.id === connection.sourcePort);
    const targetPort = targetNode.data.inputPorts.find(p => p.id === connection.targetPort);
    
    if (!sourcePort || !targetPort) {
      console.error('Connection validation failed: Port not found', {
        sourceNodeId: connection.source,
        sourcePortId: connection.sourcePort,
        targetNodeId: connection.target,
        targetPortId: connection.targetPort,
        sourcePortExists: !!sourcePort,
        targetPortExists: !!targetPort,
        availableSourcePorts: sourceNode.data.outputPorts.map(p => p.id),
        availableTargetPorts: targetNode.data.inputPorts.map(p => p.id)
      });
      return false;
    }
    
    // Check if target port already has a connection (single input rule)
    const existingConnection = Array.from(this.connections.values())
      .find(conn => conn.target === connection.target && conn.targetPort === connection.targetPort);
    
    if (existingConnection) {
      console.error('Connection validation failed: Target port already connected');
      return false;
    }
    
    // Type compatibility check (basic - can be enhanced later)
    if (sourcePort.type !== 'any' && targetPort.type !== 'any' && sourcePort.type !== targetPort.type) {
      console.error(`Connection validation failed: Type mismatch (${sourcePort.type} -> ${targetPort.type})`);
      return false;
    }
    
    return true;
  }
  
  canConnect(sourceNodeId: string, sourcePortId: string, targetNodeId: string, targetPortId: string): boolean {
    // Basic checks first
    if (sourceNodeId === targetNodeId) {
      return false; // Can't connect node to itself
    }
    
    const tempConnection: Connection = {
      id: 'temp-validation',
      source: sourceNodeId,
      sourcePort: sourcePortId,
      target: targetNodeId,
      targetPort: targetPortId
    };
    
    return this.validateConnection(tempConnection);
  }
  
  // === OBSERVER PATTERN ===
  
  onProgress(callback: ProgressCallback): () => void {
    this.progressCallbacks.add(callback);
    // Return unsubscribe function
    return () => this.progressCallbacks.delete(callback);
  }
  
  onWorkflowEvent(callback: WorkflowEventCallback): () => void {
    this.workflowEventCallbacks.add(callback);
    // Return unsubscribe function  
    return () => this.workflowEventCallbacks.delete(callback);
  }
  
  private emitProgress(update: ProgressUpdate): void {
    this.progressCallbacks.forEach(callback => {
      try {
        callback(update);
      } catch (error) {
        console.error('Error in progress callback:', error);
      }
    });
  }
  
  private emitWorkflowEvent(event: WorkflowEvent): void {
    this.workflowEventCallbacks.forEach(callback => {
      try {
        callback(event);
      } catch (error) {
        console.error('Error in workflow event callback:', error);
      }
    });
  }
  
  // === EXECUTION SYSTEM ===

  async executeWorkflow(workflow?: Workflow): Promise<Map<string, ExecutionResult>> {
    // If no workflow provided, use stored workflow
    const workflowToExecute = workflow || this.getWorkflow();
    
    if (this.isExecuting) {
      throw new Error('Workflow execution already in progress');
    }
    
    this.isExecuting = true;
    this.currentExecutionResults.clear();
    const results = new Map<string, ExecutionResult>();
    const executionOrder = this.topologicalSort(workflowToExecute);
    
    console.log('Execution order:', executionOrder);

    try {
      for (const nodeId of executionOrder) {
        const node = workflowToExecute.nodes.find(n => n.id === nodeId);
        if (!node) {
          console.error(`Node ${nodeId} not found`);
          continue;
        }

        const executor = this.nodeExecutors.get(node.type);
        if (!executor) {
          console.error(`No executor found for node type: ${node.type}`);
          continue;
        }

        // Emit progress: node starting
        this.emitProgress({
          nodeId,
          progress: 0,
          status: NodeStatus.RUNNING,
          message: `Starting ${node.type} node`
        });

        const inputs = this.collectInputsForNode(nodeId, workflowToExecute, results);
      
      const context: ExecutionContext = {
        nodeId,
        inputs,
        config: node.data.config,
        updateConfig: (updates: Partial<any>) => {
          console.log(`[EXEC] Config update callback called for node ${nodeId}:`, updates);
          const currentNode = this.nodes.get(nodeId);
          if (currentNode) {
            const updatedNode = {
              ...currentNode,
              data: {
                ...currentNode.data,
                config: {
                  ...currentNode.data.config,
                  ...updates
                }
              }
            };
            this.updateNode(nodeId, updatedNode);
            console.log(`[EXEC] Config updated BEFORE output generation for node ${nodeId}`);
            // Update the context config so subsequent operations see the new config
            context.config = updatedNode.data.config;
          }
        }
      };

      console.log(`[EXEC] Starting execution of node ${nodeId} (${node.type}):`, context);

        try {
          const result = await this.executeNodeWithProgress(nodeId, executor, context);
          console.log(`[EXEC] Node ${nodeId} execution completed:`, { 
            success: result.success, 
            outputs: result.outputs 
          });
          results.set(nodeId, result);
          this.currentExecutionResults.set(nodeId, result);
          
          if (!result.success) {
            this.emitProgress({
              nodeId,
              progress: 1,
              status: NodeStatus.FAILED,
              message: result.error || 'Node execution failed'
            });
            console.log(`[ERROR] Node ${nodeId} failed:`, result.error);
            break;
          } else {
            this.emitProgress({
              nodeId,
              progress: 1,
              status: NodeStatus.COMPLETED,
              message: `${node.type} node completed successfully`
            });
          }
        } catch (error) {
          const errorResult = {
            success: false,
            outputs: {},
            error: String(error)
          };
          
          console.error(`Node ${nodeId} threw error:`, error);
          results.set(nodeId, errorResult);
          this.currentExecutionResults.set(nodeId, errorResult);
          
          this.emitProgress({
            nodeId,
            progress: 1,
            status: NodeStatus.FAILED,
            message: String(error)
          });
          break;
        }
      }
    } finally {
      this.isExecuting = false;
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

  // Execute individual node with progress support (extensible for future)
  private async executeNodeWithProgress(
    nodeId: string, 
    executor: NodeExecutor, 
    context: ExecutionContext
  ): Promise<ExecutionResult> {
    // Future: Check if executor supports granular progress
    // const progressCapable = executor as ProgressCapable;
    // if (progressCapable.onProgress) {
    //   progressCapable.onProgress((progress) => {
    //     this.emitProgress({
    //       nodeId,
    //       progress,
    //       status: NodeStatus.RUNNING,
    //       message: `Processing... ${Math.round(progress * 100)}%`
    //     });
    //   });
    // }
    
    console.log(`[EXEC] Calling executor.execute() for node ${nodeId}...`);
    const result = await executor.execute(context);
    console.log(`[EXEC] Executor returned result for node ${nodeId}:`, {
      success: result.success,
      outputs: result.outputs
    });
    
    // Add inputs to the result for UI display purposes
    return {
      ...result,
      inputs: context.inputs
    };
  }
  
  // === EXECUTION STATE QUERIES ===
  
  isCurrentlyExecuting(): boolean {
    return this.isExecuting;
  }
  
  getCurrentExecutionResults(): Map<string, ExecutionResult> {
    return new Map(this.currentExecutionResults);
  }
  
  // === PRIVATE METHODS ===
  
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