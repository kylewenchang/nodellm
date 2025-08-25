'use client';

import React from 'react';
import { BaseNode as IBaseNode, ExecutionContext, ExecutionResult, NodeExecutor, InputPort, OutputPort, NodeConfigComponent, NodeConfigProps, NodeUIDefinition, NodeInlineComponent, NodeInlineProps } from '../types';
import { BaseNode } from '../BaseNode';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Combine, Plus, Minus } from 'lucide-react';
import { ImageData } from './ImageNode';

export interface CombineNodeConfig {
  mode: 'concatenate' | 'join' | 'template' | 'multimodal';
  separator?: string;
  template?: string;
  inputCount: number; // How many input ports to create
  multimodalTemplate?: string; // Template for combining images and text
}

export class CombineNode extends BaseNode {
  constructor(id: string, position: { x: number; y: number }, inputCount: number = 2) {
    const inputPorts: InputPort[] = [];
    
    for (let i = 1; i <= inputCount; i++) {
      inputPorts.push({
        id: `input${i}`,
        type: 'any', // Allow any type of input (text, image, etc.)
        maxConnections: 1,
        required: i <= 2, // First 2 inputs required
        description: `Input ${i} (text, image, or other data)`
      });
    }

    super(id, 'combine', position, {
      label: 'Combine',
      inputPorts,
      outputPorts: [
        {
          id: 'output',
          type: 'any',
          maxConnections: -1,
          required: false,
          description: 'Combined output (multimodal or text)'
        }
      ],
      config: {
        mode: 'join',
        separator: ' ',
        template: '{input1} and {input2}',
        multimodalTemplate: 'Here is an image and text: {input1} {input2}',
        inputCount: inputCount,
        dynamicPortConfig: {
          inputPattern: 'input{n}', // Generates input1, input2, input3...
          minInputs: 2,
          maxInputs: -1, // Unlimited inputs
          maxOutputs: 1  // Only one output allowed
        }
      }
    });
  }

  // Override port addition to allow any input type for combine nodes
  addInputPort(port?: Partial<InputPort>): string {
    const id = super.addInputPort({
      type: 'any', // Allow any type for multimodal support
      required: false, // Additional ports are optional
      ...port
    });
    
    // Update inputCount in config
    this.data.config.inputCount = this.data.inputPorts.length;
    return id;
  }

  protected onPortAdded(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    if (portType === 'input') {
      // Update template with new placeholder
      const currentTemplate = this.data.config.template as string;
      
      // Add new placeholder if not already in template
      const newPlaceholder = `{${port.id}}`;
      if (!currentTemplate.includes(newPlaceholder)) {
        this.data.config.template = `${currentTemplate} ${newPlaceholder}`;
      }
    }
  }

  protected onPortRemoved(portType: 'input' | 'output', port: InputPort | OutputPort): void {
    if (portType === 'input') {
      // Update inputCount in config
      this.data.config.inputCount = this.data.inputPorts.length;
      
      // Remove placeholder from template
      const placeholder = `{${port.id}}`;
      let template = this.data.config.template as string;
      template = template.replace(new RegExp(`\\s*${placeholder.replace(/[{}]/g, '\\$&')}`, 'g'), '');
      this.data.config.template = template.trim();
    }
  }
}

export class CombineNodeExecutor extends NodeExecutor {
  getConfigComponent(): NodeConfigComponent {
    return CombineNodeConfig;
  }
  
  getInlineComponent(): NodeInlineComponent {
    return CombineNodeInline;
  }

  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'combine',
      label: 'Combine',
      description: 'Merge multiple inputs (text, images)',
      icon: Combine,
      category: 'transform'
    };
  }

  getNodeDefinition(): Pick<IBaseNode, 'type' | 'data'> {
    const inputCount = 2; // Default to 2 inputs
    const inputPorts = [];
    
    for (let i = 1; i <= inputCount; i++) {
      inputPorts.push({
        id: `input${i}`,
        type: 'any' as const,
        maxConnections: 1 as const,
        required: i <= 2, // First 2 inputs required, rest optional
        description: `Input ${i} (text, image, or other data)`
      });
    }

    return {
      type: 'combine',
      data: {
        label: 'Combine',
        inputPorts,
        outputPorts: [
          {
            id: 'output',
            type: 'any',
            maxConnections: -1,
            required: false,
            description: 'Combined output (multimodal or text)'
          }
        ],
        config: {
          mode: 'join',
          separator: ' ',
          template: '{input1} and {input2}',
          multimodalTemplate: 'Here is an image and text: {input1} {input2}',
          inputCount: inputCount,
          dynamicPortConfig: {
            inputPattern: 'input{n}',
            minInputs: 2,
            maxInputs: -1,
            maxOutputs: 1
          }
        }
      }
    };
  }

  // Create node instance
  createDynamicNode(nodeId: string, position: { x: number; y: number }): IBaseNode {
    return new CombineNode(nodeId, position, 2);
  }

  async execute(context: ExecutionContext): Promise<ExecutionResult> {
    const config = context.config as CombineNodeConfig;
    const inputs = context.inputs;
    
    // Collect all inputs (text, images, etc.)
    const inputData: Array<{ key: string; value: any; type: string }> = [];
    let hasImages = false;
    
    for (let i = 1; i <= config.inputCount; i++) {
      const inputKey = `input${i}`;
      const value = inputs[inputKey];
      
      if (value !== undefined && value !== null) {
        let type = 'text';
        
        // Check if it's image data
        if (typeof value === 'object' && value.data && value.mimeType) {
          type = 'image';
          hasImages = true;
        }
        
        inputData.push({ key: inputKey, value, type });
      }
    }

    if (inputData.length === 0) {
      return {
        success: false,
        outputs: {},
        error: 'No inputs provided'
      };
    }

    let result: any;

    // If we have images, use multimodal mode
    if (hasImages && config.mode !== 'multimodal') {
      // Auto-switch to multimodal mode when images are present
      result = await this.executeMultimodalCombine(inputData, config);
    } else {
      // Handle text-only modes
      switch (config.mode) {
        case 'concatenate':
          result = this.executeConcatenate(inputData);
          break;
          
        case 'join':
          result = this.executeJoin(inputData, config.separator || ' ');
          break;
          
        case 'template':
          result = this.executeTemplate(inputData, config.template || '{input1}');
          break;
          
        case 'multimodal':
          result = await this.executeMultimodalCombine(inputData, config);
          break;
          
        default:
          return {
            success: false,
            outputs: {},
            error: `Unknown combine mode: ${config.mode}`
          };
      }
    }

    return {
      success: true,
      outputs: {
        output: result
      }
    };
  }

  private executeConcatenate(inputData: Array<{ key: string; value: any; type: string }>): string {
    return inputData.map(item => {
      if (item.type === 'image') {
        const imageData = item.value as ImageData;
        return `[Image: ${imageData.fileName || 'untitled'}]`;
      }
      return String(item.value);
    }).join('');
  }

  private executeJoin(inputData: Array<{ key: string; value: any; type: string }>, separator: string): string {
    return inputData.map(item => {
      if (item.type === 'image') {
        const imageData = item.value as ImageData;
        return `[Image: ${imageData.fileName || 'untitled'}]`;
      }
      return String(item.value);
    }).join(separator);
  }

  private executeTemplate(inputData: Array<{ key: string; value: any; type: string }>, template: string): string {
    let result = template;
    
    inputData.forEach(item => {
      const placeholder = `{${item.key}}`;
      const replacement = item.type === 'image' 
        ? `[Image: ${(item.value as ImageData).fileName || 'untitled'}]`
        : String(item.value);
      
      result = result.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), replacement);
    });
    
    return result;
  }

  private async executeMultimodalCombine(
    inputData: Array<{ key: string; value: any; type: string }>, 
    config: CombineNodeConfig
  ): Promise<{ images: ImageData[]; text: string; combined: boolean }> {
    const images: ImageData[] = [];
    const texts: string[] = [];
    
    // Separate images and text
    inputData.forEach(item => {
      if (item.type === 'image') {
        images.push(item.value as ImageData);
      } else {
        texts.push(String(item.value));
      }
    });

    // Create a multimodal object for Ollama
    const textContent = config.multimodalTemplate 
      ? this.applyMultimodalTemplate(inputData, config.multimodalTemplate)
      : texts.join(' ');

    return {
      images,
      text: textContent,
      combined: true
    };
  }

  private applyMultimodalTemplate(
    inputData: Array<{ key: string; value: any; type: string }>, 
    template: string
  ): string {
    let result = template;
    
    inputData.forEach(item => {
      const placeholder = `{${item.key}}`;
      const replacement = item.type === 'image' 
        ? `[Image: ${(item.value as ImageData).description || (item.value as ImageData).fileName || 'image'}]`
        : String(item.value);
      
      result = result.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), replacement);
    });
    
    return result;
  }
}

// Combine Node Configuration Component
function CombineNodeConfig({ node, onConfigChange }: NodeConfigProps) {
  const config = node.data.config as CombineNodeConfig;

  const handleChange = (key: string, value: any) => {
    onConfigChange({ [key]: value });
  };

  const handleAddInputPort = () => {
    const currentPorts = [...node.data.inputPorts];
    const newPortId = `input${currentPorts.length + 1}`;
    
    // Create new input port
    const newPort = {
      id: newPortId,
      type: 'any' as const,
      maxConnections: 1 as const,
      required: false,
      description: `Input ${currentPorts.length + 1} (text, image, or other data)`
    };
    
    // Update the node's input ports and template
    const updatedPorts = [...currentPorts, newPort];
    const currentTemplate = config.template || '{input1} and {input2}';
    const updatedTemplate = `${currentTemplate} {${newPortId}}`;
    
    // Since we need to update inputPorts (not just config), we need to trigger a special update
    // that includes both the node data and config changes
    onConfigChange({ 
      inputCount: updatedPorts.length,
      template: updatedTemplate,
      // Include a special flag to indicate we need to update inputPorts
      _updateInputPorts: updatedPorts
    });
  };

  const handleRemoveInputPort = () => {
    if (node.data.inputPorts.length > 2) {
      const currentPorts = [...node.data.inputPorts];
      const lastPort = currentPorts.pop()!;
      
      // Remove placeholder from template
      const currentTemplate = config.template || '';
      const placeholder = `{${lastPort.id}}`;
      const updatedTemplate = currentTemplate.replace(new RegExp(`\\s*${placeholder.replace(/[{}]/g, '\\$&')}`, 'g'), '').trim();
      
      // Trigger update with new port configuration
      onConfigChange({ 
        inputCount: currentPorts.length,
        template: updatedTemplate,
        // Include a special flag to indicate we need to update inputPorts
        _updateInputPorts: currentPorts
      });
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Combine Configuration</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label className="text-sm font-medium mb-2 block">Mode</label>
          <Select value={config.mode || 'join'} onValueChange={(value) => handleChange('mode', value)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="join">Join with Separator</SelectItem>
              <SelectItem value="concatenate">Concatenate</SelectItem>
              <SelectItem value="template">Template</SelectItem>
              <SelectItem value="multimodal">Multimodal (Image + Text)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        
        {config.mode === 'join' && (
          <div>
            <label className="text-sm font-medium mb-2 block">Separator</label>
            <Input
              value={config.separator || ' '}
              onChange={(e) => handleChange('separator', e.target.value)}
              placeholder="Separator"
            />
          </div>
        )}

        {(config.mode === 'template' || config.mode === 'multimodal') && (
          <div>
            <label className="text-sm font-medium mb-2 block">
              {config.mode === 'multimodal' ? 'Multimodal Template' : 'Template'}
            </label>
            <Input
              value={config.mode === 'multimodal' ? (config.multimodalTemplate || 'Here is an image and text: {input1} {input2}') : (config.template || '{input1}')}
              onChange={(e) => handleChange(config.mode === 'multimodal' ? 'multimodalTemplate' : 'template', e.target.value)}
              placeholder={config.mode === 'multimodal' ? 'Use {input1}, {input2}, etc. for placeholders' : 'Use {input1}, {input2}, etc. for placeholders'}
            />
            <div className="text-xs text-muted-foreground mt-1">
              Use placeholders like {'{input1}'}, {'{input2}'} to reference inputs
            </div>
          </div>
        )}

        {/* Input Port Management */}
        <div>
          <label className="text-sm font-medium mb-2 block">Input Ports ({node.data.inputPorts.length})</label>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleAddInputPort}
              className="flex-1"
            >
              <Plus className="w-3 h-3 mr-1" />
              Add Port
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleRemoveInputPort}
              disabled={node.data.inputPorts.length <= 2}
              className="flex-1"
            >
              <Minus className="w-3 h-3 mr-1" />
              Remove Port
            </Button>
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Minimum 2 inputs required. Additional ports are optional.
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Combine Node Inline Component - displayed within the node itself
function CombineNodeInline({ node, onConfigChange, isCompact }: NodeInlineProps) {
  const config = node.data.config as CombineNodeConfig;

  const handleModeChange = (value: string) => {
    onConfigChange({ mode: value });
  };

  const handleSeparatorChange = (value: string) => {
    onConfigChange({ separator: value });
  };

  return (
    <div className="space-y-2">
      <div className="text-xs text-muted-foreground">Combine Mode</div>
      <Select value={config.mode} onValueChange={handleModeChange}>
        <SelectTrigger className="h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="join">Join</SelectItem>
          <SelectItem value="concatenate">Concatenate</SelectItem>
          <SelectItem value="template">Template</SelectItem>
          <SelectItem value="multimodal">Multimodal</SelectItem>
        </SelectContent>
      </Select>
      
      {config.mode === 'join' && (
        <div className="space-y-1">
          <div className="text-xs text-muted-foreground">Separator</div>
          <Input
            value={config.separator || ' '}
            onChange={(e) => handleSeparatorChange(e.target.value)}
            placeholder="Separator"
            className="h-7 text-xs"
          />
        </div>
      )}
      
      <div className="text-xs text-muted-foreground">
        Inputs: {node.data.inputPorts.length}
      </div>
    </div>
  );
}