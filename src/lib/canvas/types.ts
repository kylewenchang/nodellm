// Canvas-specific types for the visual interaction system
// These are separate from the workflow execution types in ../types.ts

import { BaseNode, Connection } from '../types';

// Geometric primitives
export interface Point {
  x: number;
  y: number;
}

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Interaction state (what user is doing)
export interface InteractionState {
  selectedNodes: string[];
  selectedConnections: string[];
  dragOperation: DragOperation | null;
  connectionPreview: ConnectionPreview | null;
  selectionBox: Rectangle | null;
  selectionPreview: string[] | null; // Preview of what nodes will be selected after selection-box operation
  connectionSelectionPreview: string[] | null; // Preview of what connections will be selected after selection-box operation
  selectionBoxAdditive: boolean; // Whether current selection box is in additive mode
  hoveredPort: { nodeId: string; portId: string; portType: 'input' | 'output' } | null;
}

// Viewport state (where user is looking)
export interface ViewportState {
  zoom: number;
  pan: Point;
  bounds: Rectangle;
}

// Combined canvas state
export interface CanvasState {
  // Workflow data (from main types)
  nodes: BaseNode[];
  connections: Connection[];
  
  // Visual interaction state
  interaction: InteractionState;
  
  // Viewport state
  viewport: ViewportState;
}

// Drag operation tracking
export interface DragOperation {
  type: 'node' | 'selection' | 'canvas';
  nodeIds: string[];
  startPosition: Point;
  currentPosition: Point;
  originalPositions: Record<string, Point>;
  snapToGrid: boolean;
}

// Connection preview while dragging
export interface ConnectionPreview {
  sourceNodeId: string;
  sourcePortId: string;
  sourcePosition: Point; // Center of the source port
  currentPosition: Point; // Current cursor position
  isValid: boolean;
  targetNodeId?: string;
  targetPortId?: string;
}

// Port information for hit detection
export interface PortInfo {
  nodeId: string;
  portId: string;
  type: 'input' | 'output';
  position: Point;
  bounds: Rectangle;
}

// Hit test results
export interface HitTestResult {
  type: 'node' | 'port' | 'connection' | 'canvas';
  nodeId?: string;
  portInfo?: PortInfo;
  connectionId?: string;
  position: Point;
}

// Interaction events (bundled for type safety)
export type Interaction = 
  // Node interactions
  | { type: 'node-click', nodeId: string, position: Point, additive: boolean }
  | { type: 'node-drag-start', nodeIds: string[], startPosition: Point }
  | { type: 'node-drag-move', nodeIds: string[], delta: Point, currentPosition: Point }
  | { type: 'node-drag-end', nodeIds: string[], finalPosition: Point }
  
  // Connection interactions  
  | { type: 'port-click', nodeId: string, portId: string, portType: 'input' | 'output', position: Point }
  | { type: 'port-hover-start', nodeId: string, portId: string, portType: 'input' | 'output', position: Point }
  | { type: 'port-hover-end', nodeId: string, portId: string, portType: 'input' | 'output', position: Point }
  | { type: 'connection-drag-start', sourceNodeId: string, sourcePortId: string, startPosition: Point }
  | { type: 'connection-drag-move', currentPosition: Point, currentHit?: HitTestResult }
  | { type: 'connection-drag-end', targetNodeId?: string, targetPortId?: string, position: Point }
  | { type: 'connection-cancel' }
  
  // Canvas interactions
  | { type: 'canvas-click', position: Point }
  | { type: 'canvas-drag-start', startPosition: Point }
  | { type: 'canvas-drag-move', delta: Point }
  | { type: 'canvas-drag-end', finalPosition: Point }
  | { type: 'canvas-zoom', delta: number, center: Point }
  
  // Selection interactions
  | { type: 'selection-box-start', position: Point }
  | { type: 'selection-box-update', startPosition: Point, currentPosition: Point, additive: boolean }
  | { type: 'selection-box-end', area: Rectangle, additive: boolean }
  | { type: 'selection-clear' }
  
  // Keyboard interactions
  | { type: 'key-delete', selectedNodes: string[], selectedConnections: string[] }
  | { type: 'key-copy', selectedNodes: string[] }
  | { type: 'key-paste', position: Point }
  | { type: 'key-escape' }
  | { type: 'key-select-all' }
  
  // Connection selection interactions
  | { type: 'connection-click', connectionId: string, position: Point, additive: boolean };

// Mouse state for tracking
export interface MouseState {
  isDown: boolean;
  button: number;
  startPosition: Point | null;
  currentPosition: Point | null;
  dragThreshold: number;
  isDragging: boolean;
  dragType: 'node' | 'port' | 'canvas' | null;
  dragNodeId: string | null;
  keys: {
    ctrl: boolean;
    shift: boolean;
    alt: boolean;
    meta: boolean;
  };
}

// Coordinate transform utilities
export interface Transform {
  zoom: number;
  pan: Point;
  
  // Transform methods
  screenToCanvas(screenPoint: Point): Point;
  canvasToScreen(canvasPoint: Point): Point;
  scaleValue(value: number): number;
}

// Canvas configuration
export interface CanvasConfig {
  dragThreshold: number;
  snapToGrid: boolean;
  gridSize: number;
  showGrid: boolean;
  minZoom: number;
  maxZoom: number;
  zoomStep: number;
  enableAnimations: boolean;
}

// Default configurations
export const defaultInteractionState: InteractionState = {
  selectedNodes: [],
  selectedConnections: [],
  dragOperation: null,
  connectionPreview: null,
  selectionBox: null,
  selectionPreview: null,
  connectionSelectionPreview: null,
  selectionBoxAdditive: false,
  hoveredPort: null,
};

export const defaultViewportState: ViewportState = {
  zoom: 1.0,
  pan: { x: 0, y: 0 },
  bounds: { x: 0, y: 0, width: 0, height: 0 },
};

export const defaultCanvasConfig: CanvasConfig = {
  dragThreshold: 5,
  snapToGrid: true,
  gridSize: 20,
  showGrid: false,
  minZoom: 0.1,
  maxZoom: 3.0,
  zoomStep: 0.1,
  enableAnimations: true,
};

// Utility functions for geometric operations
export const pointUtils = {
  distance: (a: Point, b: Point): number => {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  },
  
  add: (a: Point, b: Point): Point => ({
    x: a.x + b.x,
    y: a.y + b.y,
  }),
  
  subtract: (a: Point, b: Point): Point => ({
    x: a.x - b.x,
    y: a.y - b.y,
  }),
  
  scale: (point: Point, factor: number): Point => ({
    x: point.x * factor,
    y: point.y * factor,
  }),
  
  snapToGrid: (point: Point, gridSize: number): Point => ({
    x: Math.round(point.x / gridSize) * gridSize,
    y: Math.round(point.y / gridSize) * gridSize,
  }),
};

export const rectangleUtils = {
  contains: (rect: Rectangle, point: Point): boolean => {
    return point.x >= rect.x && 
           point.x <= rect.x + rect.width &&
           point.y >= rect.y && 
           point.y <= rect.y + rect.height;
  },
  
  intersects: (a: Rectangle, b: Rectangle): boolean => {
    return !(a.x + a.width < b.x || 
             b.x + b.width < a.x || 
             a.y + a.height < b.y || 
             b.y + b.height < a.y);
  },
  
  fromPoints: (start: Point, end: Point): Rectangle => {
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    return { x, y, width, height };
  },
};