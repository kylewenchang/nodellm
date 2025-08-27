import { NodeExecutor, NodeUIDefinition } from './types';
import { OllamaNodeExecutor } from './execution/OllamaNodeExecutor';
import { GeminiNodeExecutor } from './nodes/GeminiNode';
import { CombineNodeExecutor } from './nodes/CombineNode';
import { ImageNodeExecutor } from './execution/ImageNodeExecutor';
import { TextInputNodeExecutor } from './execution/TextInputNodeExecutor';
import { TextNodeExecutor } from './nodes/TextNode';
import { nodeUIRegistry } from './ui/nodeUIRegistry';

// Node registry - single source of truth for all node types
class NodeRegistry {
  private executors: Map<string, () => NodeExecutor> = new Map();
  private uiDefinitions: Map<string, NodeUIDefinition> = new Map();

  constructor() {
    // Register all available node types
    this.register(() => new TextInputNodeExecutor());
    this.register(() => new TextNodeExecutor());
    this.register(() => new ImageNodeExecutor());
    this.register(() => new CombineNodeExecutor());
    this.register(() => new OllamaNodeExecutor());
    this.register(() => new GeminiNodeExecutor());
  }

  private register(createExecutor: () => NodeExecutor) {
    const executor = createExecutor();
    const uiDef = executor.getUIDefinition();
    
    // Enhance UI definition with icon from UI registry
    const icon = nodeUIRegistry.getIcon(uiDef.type);
    const enhancedUiDef: NodeUIDefinition = {
      ...uiDef,
      icon: icon || uiDef.icon
    };
    
    this.executors.set(uiDef.type, createExecutor);
    this.uiDefinitions.set(uiDef.type, enhancedUiDef);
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

  // Get config component for a node type
  getConfigComponent(type: string) {
    return nodeUIRegistry.getConfigComponent(type);
  }

  // Get inline component for a node type
  getInlineComponent(type: string) {
    return nodeUIRegistry.getInlineComponent(type);
  }

  // Check if a node type has custom UI components
  hasCustomConfig(type: string): boolean {
    return nodeUIRegistry.hasCustomConfig(type);
  }

  hasCustomInline(type: string): boolean {
    return nodeUIRegistry.hasCustomInline(type);
  }
}

// Export singleton instance
export const nodeRegistry = new NodeRegistry();