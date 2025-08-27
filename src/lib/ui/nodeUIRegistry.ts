import { NodeConfigComponent, NodeInlineComponent } from '../types';
import { TextInputNodeConfig } from './TextInputNodeConfig';
import { OllamaNodeConfig } from './OllamaNodeConfig';
import { ImageNodeConfig, ImageNodeInline } from './ImageNodeConfig';
import { Brain, FileText, Image, FileX } from 'lucide-react';

// UI Registry - maps node types to their UI components and icons
class NodeUIRegistry {
  private configComponents: Map<string, NodeConfigComponent> = new Map();
  private inlineComponents: Map<string, NodeInlineComponent> = new Map();
  private icons: Map<string, React.ComponentType<{ className?: string }>> = new Map();

  constructor() {
    // Register UI components for each node type
    this.registerConfig('text-input', TextInputNodeConfig);
    this.registerConfig('ollama', OllamaNodeConfig);
    this.registerConfig('image', ImageNodeConfig);
    
    // Register inline components (optional - only for nodes with custom inline UI)
    this.registerInline('image', ImageNodeInline);
    
    // Register icons
    this.registerIcon('text-input', FileText);
    this.registerIcon('ollama', Brain);
    this.registerIcon('image', Image);
    this.registerIcon('text', FileX); // Default for text nodes without custom UI
  }

  private registerConfig(type: string, component: NodeConfigComponent) {
    this.configComponents.set(type, component);
  }

  private registerInline(type: string, component: NodeInlineComponent) {
    this.inlineComponents.set(type, component);
  }

  private registerIcon(type: string, icon: React.ComponentType<{ className?: string }>) {
    this.icons.set(type, icon);
  }

  // Get config component for a node type
  getConfigComponent(type: string): NodeConfigComponent | undefined {
    return this.configComponents.get(type);
  }

  // Get inline component for a node type
  getInlineComponent(type: string): NodeInlineComponent | undefined {
    return this.inlineComponents.get(type);
  }

  // Get icon for a node type
  getIcon(type: string): React.ComponentType<{ className?: string }> | undefined {
    return this.icons.get(type);
  }

  // Check if a node type has a custom config component
  hasCustomConfig(type: string): boolean {
    return this.configComponents.has(type);
  }

  // Check if a node type has a custom inline component
  hasCustomInline(type: string): boolean {
    return this.inlineComponents.has(type);
  }
}

// Export singleton instance
export const nodeUIRegistry = new NodeUIRegistry();