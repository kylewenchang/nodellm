'use client';

import React, { useState, useRef } from 'react';
import { BaseNode as IBaseNode, ExecutionContext, ExecutionResult, NodeExecutor, NodeConfigComponent, NodeConfigProps, NodeInlineComponent, NodeInlineProps, InputPort, OutputPort, NodeUIDefinition } from '../types';
import { BaseNode } from '../BaseNode';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Upload, X, Image as ImageIcon } from 'lucide-react';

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
  getConfigComponent(): NodeConfigComponent {
    return ImageNodeConfig;
  }

  getInlineComponent(): NodeInlineComponent {
    return ImageNodeInline;
  }

  getUIDefinition(): NodeUIDefinition {
    return {
      type: 'image',
      label: 'Image',
      description: 'Upload and process images',
      icon: ImageIcon,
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

// Helper function to convert file to base64
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove the data URL prefix to get just the base64 data
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// Image Node Configuration Component
function ImageNodeConfig({ node, onConfigChange }: NodeConfigProps) {
  const config = node.data.config as ImageNodeConfig;
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (file: File) => {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file');
      return;
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      alert('File size must be less than 10MB');
      return;
    }

    try {
      const base64Data = await fileToBase64(file);
      
      onConfigChange({
        imageData: base64Data,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type
      });
    } catch (error) {
      console.error('Error processing file:', error);
      alert('Error processing file');
    }
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    
    const file = event.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    event.preventDefault();
    setDragOver(false);
  };

  const handleRemoveImage = () => {
    onConfigChange({
      imageData: undefined,
      fileName: '',
      fileSize: 0,
      mimeType: '',
      description: ''
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Image Upload</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {config.imageData ? (
          <div className="space-y-2">
            {/* Image preview */}
            <div className="relative border rounded-lg overflow-hidden bg-gray-50">
              <img
                src={`data:${config.mimeType};base64,${config.imageData}`}
                alt={config.fileName}
                className="w-full h-48 object-contain"
              />
              <Button
                onClick={handleRemoveImage}
                variant="secondary"
                size="sm"
                className="absolute top-2 right-2"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            
            {/* File info */}
            <div className="text-xs space-y-1">
              <div className="font-medium">{config.fileName}</div>
              <div className="text-muted-foreground">
                {formatFileSize(config.fileSize || 0)} • {config.mimeType}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-sm font-medium mb-1 block">Description (optional)</label>
              <input
                type="text"
                value={config.description || ''}
                onChange={(e) => onConfigChange({ description: e.target.value })}
                placeholder="Describe what's in the image..."
                className="w-full px-2 py-1 text-sm border rounded"
              />
            </div>
          </div>
        ) : (
          <div
            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
              dragOver 
                ? 'border-blue-400 bg-blue-50' 
                : 'border-gray-300 hover:border-gray-400'
            }`}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />
            
            <ImageIcon className="h-12 w-12 mx-auto mb-4 text-gray-400" />
            
            <div className="space-y-2">
              <div className="text-sm font-medium">Upload an image</div>
              <div className="text-xs text-muted-foreground">
                Drag and drop or click to select
              </div>
              <div className="text-xs text-muted-foreground">
                Supports JPG, PNG, GIF, WebP (max 10MB)
              </div>
            </div>
            
            <Button
              onClick={() => fileInputRef.current?.click()}
              variant="outline"
              size="sm"
              className="mt-4"
            >
              <Upload className="h-4 w-4 mr-2" />
              Select Image
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Image Node Inline Component - displayed within the node itself
function ImageNodeInline({ node, onConfigChange, isCompact }: NodeInlineProps) {
  const config = node.data.config as ImageNodeConfig;
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (file: File) => {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file');
      return;
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      alert('File size must be less than 10MB');
      return;
    }

    try {
      const base64Data = await fileToBase64(file);
      
      onConfigChange({
        imageData: base64Data,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type
      });
    } catch (error) {
      console.error('Error processing file:', error);
      alert('Error processing file');
    }
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation(); // Prevent bubbling to canvas
    setDragOver(false);
    
    const file = event.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation(); // Prevent bubbling to canvas
    setDragOver(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation(); // Prevent bubbling to canvas
    setDragOver(false);
  };

  const handleRemoveImage = () => {
    onConfigChange({
      imageData: undefined,
      fileName: '',
      fileSize: 0,
      mimeType: '',
      description: ''
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-2 w-full">
      <div className="text-xs text-muted-foreground">Image</div>
      
      {config.imageData ? (
        <div className="space-y-2">
          {/* Image preview - smaller for inline display */}
          <div className="relative border rounded overflow-hidden bg-gray-50">
            <img
              src={`data:${config.mimeType};base64,${config.imageData}`}
              alt={config.fileName}
              className={`w-full object-cover ${isCompact ? 'h-20' : 'h-24'}`}
            />
            <Button
              onClick={handleRemoveImage}
              variant="secondary"
              size="sm"
              className="absolute top-1 right-1 h-6 w-6 p-0"
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
          
          {/* File info - compact for inline display */}
          <div className="text-xs space-y-1">
            <div className="font-medium truncate">{config.fileName}</div>
            <div className="text-muted-foreground">
              {formatFileSize(config.fileSize || 0)}
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`border-2 border-dashed rounded p-3 text-center transition-colors cursor-pointer ${
            dragOver 
              ? 'border-blue-400 bg-blue-50' 
              : 'border-gray-300 hover:border-gray-400'
          }`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileInputChange}
            className="hidden"
          />
          
          <ImageIcon className={`mx-auto mb-1 text-gray-400 ${isCompact ? 'h-6 w-6' : 'h-8 w-8'}`} />
          
          <div className="space-y-1">
            <div className="text-xs font-medium">Drop image</div>
            <div className="text-xs text-muted-foreground">
              or click to select
            </div>
          </div>
        </div>
      )}
    </div>
  );
}