import { NodeExecutor, NodeUIDefinition } from './types';
import { OllamaNodeExecutor } from './nodes/OllamaNode';
import { GeminiNodeExecutor } from './nodes/GeminiNode';
import { CombineNodeExecutor } from './nodes/CombineNode';
import { ImageNodeExecutor } from './nodes/ImageNode';
import { TextNodeExecutor } from './nodes/TextNode';

// Node registry - single source of truth for all node types
class NodeRegistry {
  private executors: Map<string, () => NodeExecutor> = new Map();
  private uiDefinitions: Map<string, NodeUIDefinition> = new Map();

  constructor() {
    // Register all available node types
    this.register(() => new TextNodeExecutor());
    this.register(() => new ImageNodeExecutor());
    this.register(() => new CombineNodeExecutor());
    this.register(() => new OllamaNodeExecutor());
    this.register(() => new GeminiNodeExecutor());
  }

  private register(createExecutor: () => NodeExecutor) {
    const executor = createExecutor();
    const uiDef = executor.getUIDefinition();
    
    this.executors.set(uiDef.type, createExecutor);
    this.uiDefinitions.set(uiDef.type, uiDef);
  }

  // Get all UI definitions for WorkflowBuilder
  getAllUIDefinitions(): NodeUIDefinition[] {
    return Array.from(this.uiDefinitions.values());
  }

  // Get UI definition by type
  getUIDefinition(type: string): NodeUIDefinition | undefined {
    return this.uiDefinitions.get(type);
  }

  // Create executor by type
  createExecutor(type: string): NodeExecutor | undefined {
    const factory = this.executors.get(type);
    return factory ? factory() : undefined;
  }

  // Get all registered types
  getRegisteredTypes(): string[] {
    return Array.from(this.executors.keys());
  }
}

// Export singleton instance
export const nodeRegistry = new NodeRegistry();