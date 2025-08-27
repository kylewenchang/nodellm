import { ExecutionContext, ExecutionResult, NodeExecutor, NodeUIDefinition, BaseNode as IBaseNode } from '../types';
import { BaseNode } from '../BaseNode';

export interface ImageNodeConfig {
  imageData?: string; // Base64 encoded image data
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  description?: string;
}

export interface ImageData {
  data: string; // Base64 encoded
  fileName: string;
  fileSize: number;
  mimeType: string;
  description?: string;
}

export class ImageNode extends BaseNode {
  constructor(id: string, position: { x: number; y: number }) {
    super(id, 'image', position, {
      label: 'Image',
      inputPorts: [],
      outputPorts: [
        {
          id: 'image',
          type: 'image',
          maxConnections: -1,
          required: false,
          description: 'Image data output'
        }
      ],
      config: {
        imageData: undefined,
        fileName: '',
        fileSize: 0,
        mimeType: '',
        description: ''
      }
    });
  }
}

export class ImageNodeExecutor extends NodeExecutor {
  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'image',
      label: 'Image',
      description: 'Upload and process images',
      icon: () => null, // Will be provided by UI layer
      category: 'input'
    };
  }

  getNodeDefinition(): Pick<IBaseNode, 'type' | 'data'> {
    return {
      type: 'image',
      data: {
        label: 'Image',
        inputPorts: [],
        outputPorts: [
          {
            id: 'image',
            type: 'image',
            maxConnections: -1,
            required: false,
            description: 'Image data output'
          }
        ],
        config: {
          imageData: undefined,
          fileName: '',
          fileSize: 0,
          mimeType: '',
          description: ''
        }
      }
    };
  }

  createDynamicNode(nodeId: string, position: { x: number; y: number }): IBaseNode {
    return new ImageNode(nodeId, position);
  }

  async execute(context: ExecutionContext): Promise<ExecutionResult> {
    const config = context.config as ImageNodeConfig;
    
    if (!config.imageData) {
      return {
        success: false,
        outputs: {},
        error: 'No image data provided'
      };
    }

    const imageData: ImageData = {
      data: config.imageData,
      fileName: config.fileName || 'unknown',
      fileSize: config.fileSize || 0,
      mimeType: config.mimeType || 'image/jpeg',
      description: config.description || ''
    };

    return {
      success: true,
      outputs: {
        image: imageData
      }
    };
  }
}