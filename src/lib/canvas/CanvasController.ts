// CanvasController - Main controller implementing hybrid architecture
// Single controller with separated state management and logging integration

import { BaseNode, Connection, Workflow } from '../types';
import { logDrag, logState, logConnection, logViewport, logRawEvent, logPerformance, Logger } from '../settings';
import {
  CanvasState,
  InteractionState,
  ViewportState,
  DragOperation,
  ConnectionPreview,
  Interaction,
  Point,
  Rectangle,
  Transform,
  CanvasConfig,
  defaultInteractionState,
  defaultViewportState,
  defaultCanvasConfig,
  pointUtils,
  rectangleUtils,
  HitTestResult,
  PortInfo,
} from './types';

export class CanvasController {
  private state: CanvasState;
  private config: CanvasConfig;
  private transform: Transform;
  private renderCallback: (() => void) | null = null;

  constructor(initialWorkflow: Workflow = { nodes: [], connections: [] }) {
    this.state = {
      nodes: initialWorkflow.nodes,
      connections: initialWorkflow.connections,
      interaction: { ...defaultInteractionState },
      viewport: { ...defaultViewportState },
    };
    
    this.config = { ...defaultCanvasConfig };
    this.transform = this.createTransform();
    
    const isDev = process.env.NODE_ENV === 'development';
    logState('CanvasController initialized', {
      summary: `${this.state.nodes.length} nodes, ${this.state.connections.length} connections${isDev ? ' (dev mode)' : ''}`,
      nodeCount: this.state.nodes.length,
      connectionCount: this.state.connections.length,
      action: "initialized"
    });
  }

  // === PUBLIC API ===

  // State queries
  getState(): CanvasState {
    return { 
      ...this.state,
      interaction: { ...this.state.interaction },
      viewport: { ...this.state.viewport }
    };
  }

  getWorkflow(): Workflow {
    return {
      nodes: [...this.state.nodes],
      connections: [...this.state.connections]
    };
  }

  getSelectedNodes(): string[] {
    return [...this.state.interaction.selectedNodes];
  }

  getConfig(): CanvasConfig {
    return { ...this.config };
  }

  // Configuration
  updateConfig(updates: Partial<CanvasConfig>): void {
    this.config = { ...this.config, ...updates };
    logState('Canvas config updated', updates);
    this.render();
  }

  setRenderCallback(callback: () => void): void {
    this.renderCallback = callback;
  }

  // Workflow management
  setWorkflow(workflow: Workflow): void {
    this.state.nodes = [...workflow.nodes];
    this.state.connections = [...workflow.connections];
    this.clearSelection();
    logState('Workflow set', { 
      nodeCount: workflow.nodes.length, 
      connectionCount: workflow.connections.length 
    });
    this.render();
  }

  addNode(node: BaseNode): void {
    this.state.nodes.push({ ...node });
    logState('Node added', {
      summary: `${node.type} node`,
      nodeId: node.id.slice(0, 8),
      nodeType: node.type,
      action: "added"
    });
    this.render();
  }

  updateNode(nodeId: string, updates: Partial<BaseNode>): void {
    const nodeIndex = this.state.nodes.findIndex(n => n.id === nodeId);
    if (nodeIndex >= 0) {
      this.state.nodes[nodeIndex] = { ...this.state.nodes[nodeIndex], ...updates };
      logState('Node updated', { nodeId, updates });
      this.render();
    }
  }

  removeNode(nodeId: string): void {
    this.state.nodes = this.state.nodes.filter(n => n.id !== nodeId);
    this.state.connections = this.state.connections.filter(
      c => c.source !== nodeId && c.target !== nodeId
    );
    this.state.interaction.selectedNodes = this.state.interaction.selectedNodes.filter(
      id => id !== nodeId
    );
    logState('Node removed', { nodeId });
    this.render();
  }

  // === NODE SELECTION ===
  
  selectNode(nodeId: string, additive: boolean = false): void {
    if (additive) {
      if (!this.state.interaction.selectedNodes.includes(nodeId)) {
        this.state.interaction.selectedNodes.push(nodeId);
        logState('Node added to selection', {
          summary: `Node ${nodeId.slice(0, 8)} (total: ${this.state.interaction.selectedNodes.length})`,
          nodeId: nodeId.slice(0, 8),
          nodeCount: this.state.interaction.selectedNodes.length,
          action: "added_to_selection"
        });
        this.render();
      }
    } else {
      // Check if node is already the only selected node
      if (this.state.interaction.selectedNodes.length === 1 && 
          this.state.interaction.selectedNodes[0] === nodeId) {
        // Already selected as the only node, no need to do anything
        return;
      }
      
      this.state.interaction.selectedNodes = [nodeId];
      logState('Node selected', {
        summary: `Node ${nodeId.slice(0, 8)}`,
        nodeId: nodeId.slice(0, 8),
        action: "selected"
      });
      this.render();
    }
  }

  selectNodes(nodeIds: string[], additive: boolean = false): void {
    if (additive) {
      const newNodes = nodeIds.filter(id => !this.state.interaction.selectedNodes.includes(id));
      this.state.interaction.selectedNodes.push(...newNodes);
    } else {
      this.state.interaction.selectedNodes = [...nodeIds];
    }
    logState(nodeIds.length === 1 ? 'Node selected' : 'Multiple nodes selected', { 
      count: nodeIds.length, 
      additive,
      nodeId: nodeIds[0]?.slice(0, 8),
      action: nodeIds.length === 1 ? "selected" : "multiple_selected"
    });
    this.render();
  }

  selectNodesInArea(area: Rectangle): void {
    const nodesInArea = this.state.nodes.filter(node => 
      this.isNodeInRectangle(node, area)
    );
    this.state.interaction.selectedNodes = nodesInArea.map(n => n.id);
    logState('Nodes selected in area', { 
      area, 
      selectedCount: nodesInArea.length 
    });
    this.render();
  }

  clearSelection(): void {
    if (this.state.interaction.selectedNodes.length > 0) {
      this.state.interaction.selectedNodes = [];
      logState('Selection cleared');
      this.render();
    }
  }

  isNodeSelected(nodeId: string): boolean {
    return this.state.interaction.selectedNodes.includes(nodeId);
  }

  // === NODE DRAGGING ===

  startDrag(nodeIds: string[], startPosition: Point): void {
    Logger.time('performance', 'drag-operation');
    
    const originalPositions: Record<string, Point> = {};
    nodeIds.forEach(nodeId => {
      const node = this.state.nodes.find(n => n.id === nodeId);
      if (node) {
        originalPositions[nodeId] = { ...node.position };
      }
    });

    this.state.interaction.dragOperation = {
      type: 'node',
      nodeIds,
      startPosition: { ...startPosition },
      currentPosition: { ...startPosition },
      originalPositions,
      snapToGrid: this.config.snapToGrid,
    };

    logState('Drag operation started', {
      summary: `${nodeIds.length} node(s) from (${Math.round(startPosition.x)}, ${Math.round(startPosition.y)})`,
      nodeId: nodeIds[0]?.slice(0, 8),
      nodeCount: nodeIds.length,
      position: startPosition,
      action: "started"
    });
    
    // Start a collapsed group for drag progress
    Logger.groupCollapsed('stateChanges', `Drag Progress (${nodeIds.length} node${nodeIds.length > 1 ? 's' : ''})`);
  }

  moveNodes(nodeIds: string[], delta: Point): void {
    if (!this.state.interaction.dragOperation) {
      logDrag('Move attempted without active drag operation');
      return;
    }

    nodeIds.forEach(nodeId => {
      const node = this.state.nodes.find(n => n.id === nodeId);
      if (node && this.state.interaction.dragOperation) {
        const originalPos = this.state.interaction.dragOperation.originalPositions[nodeId];
        if (originalPos) {
          node.position = pointUtils.add(originalPos, delta);
        }
      }
    });

    this.state.interaction.dragOperation.currentPosition = pointUtils.add(
      this.state.interaction.dragOperation.startPosition,
      delta
    );

    // Raw coordinate logging for detailed tracking (rawEvents category)
    logRawEvent('Drag move', { 
      position: this.state.interaction.dragOperation.currentPosition, 
      delta 
    });
    
    // State change logging with structured info (stateChanges category)
    const pos = this.state.interaction.dragOperation.currentPosition;
    logState('Drag in progress', {
      summary: `${nodeIds.length} node(s) to (${Math.round(pos.x)}, ${Math.round(pos.y)})`,
      nodeId: nodeIds[0]?.slice(0, 8),
      nodeCount: nodeIds.length,
      position: { x: Math.round(pos.x), y: Math.round(pos.y) },
      delta: { x: Math.round(delta.x), y: Math.round(delta.y) },
      action: "in_progress"
    });
    this.render();
  }

  endDrag(nodeIds: string[], finalPosition: Point): void {
    if (!this.state.interaction.dragOperation) {
      logDrag('End drag attempted without active drag operation');
      return;
    }

    // Apply final positions with grid snap if enabled
    nodeIds.forEach(nodeId => {
      const node = this.state.nodes.find(n => n.id === nodeId);
      if (node) {
        if (this.config.snapToGrid) {
          node.position = pointUtils.snapToGrid(node.position, this.config.gridSize);
        }
      }
    });

    Logger.timeEnd('performance', 'drag-operation');

    // End the collapsible group for drag progress
    Logger.groupEnd('stateChanges');
    
    logState('Drag completed', {
      summary: `${nodeIds.length} node(s) to (${Math.round(finalPosition.x)}, ${Math.round(finalPosition.y)})`,
      nodeId: nodeIds[0]?.slice(0, 8),
      nodeCount: nodeIds.length,
      position: finalPosition,
      snapped: this.config.snapToGrid,
      action: "completed"
    });

    this.state.interaction.dragOperation = null;
    this.render();
  }

  cancelDrag(): void {
    if (!this.state.interaction.dragOperation) return;

    // Restore original positions
    this.state.interaction.dragOperation.nodeIds.forEach(nodeId => {
      const node = this.state.nodes.find(n => n.id === nodeId);
      const originalPos = this.state.interaction.dragOperation?.originalPositions[nodeId];
      if (node && originalPos) {
        node.position = { ...originalPos };
      }
    });

    // End the collapsible group for drag progress
    Logger.groupEnd('stateChanges');
    logState('Drag cancelled', {
      summary: "Drag operation cancelled",
      action: "cancelled"
    });
    this.state.interaction.dragOperation = null;
    this.render();
  }

  // === PORT HOVER ===

  setPortHover(nodeId: string, portId: string, portType: 'input' | 'output'): void {
    // Only update if different from current hover state
    const currentHover = this.state.interaction.hoveredPort;
    if (currentHover?.nodeId === nodeId && 
        currentHover?.portId === portId && 
        currentHover?.portType === portType) {
      return; // No change needed
    }

    this.state.interaction.hoveredPort = { nodeId, portId, portType };
    
    // Log after successful state change
    logConnection('Port hover started', { nodeId, portId, portType });
    this.render();
  }

  clearPortHover(): void {
    const currentHover = this.state.interaction.hoveredPort;
    if (!currentHover) {
      return; // Already cleared
    }

    this.state.interaction.hoveredPort = null;
    
    // Log after successful state change
    logConnection('Port hover ended', { 
      nodeId: currentHover.nodeId, 
      portId: currentHover.portId, 
      portType: currentHover.portType 
    });
    this.render();
  }

  // === CONNECTIONS ===

  startConnection(nodeId: string, portId: string, position: Point): void {
    // Calculate the center position of the visual port circle (not the hit area)
    const hitAreaElement = document.querySelector(`[data-node-id="${nodeId}"][data-port-id="${portId}"][data-port-type="output"]`);
    let sourcePosition = position; // fallback to click position
    
    if (hitAreaElement) {
      // Find the actual visual circle inside the hit area
      const visualCircle = hitAreaElement.querySelector('div');
      if (visualCircle) {
        const rect = visualCircle.getBoundingClientRect();
        // Find the canvas container (the div with ref={canvasRef})
        const canvasElement = hitAreaElement.closest('.flex-1.relative');
        if (canvasElement) {
          const canvasRect = canvasElement.getBoundingClientRect();
          // Calculate visual circle center in screen coordinates relative to canvas
          const screenCenter = {
            x: rect.left + rect.width / 2 - canvasRect.left,
            y: rect.top + rect.height / 2 - canvasRect.top,
          };
          // Convert to canvas coordinates using the transform
          sourcePosition = this.transform.screenToCanvas(screenCenter);
        }
      }
    }

    this.state.interaction.connectionPreview = {
      sourceNodeId: nodeId,
      sourcePortId: portId,
      sourcePosition: { ...sourcePosition },
      currentPosition: { ...position },
      isValid: false,
    };

    logConnection('Connection started', { nodeId, portId, position, sourcePosition });
    this.render();
  }

  updateConnectionPreview(position: Point, targetInfo?: { nodeId: string; portId: string }): void {
    if (!this.state.interaction.connectionPreview) return;

    this.state.interaction.connectionPreview.currentPosition = { ...position };
    
    if (targetInfo) {
      this.state.interaction.connectionPreview.targetNodeId = targetInfo.nodeId;
      this.state.interaction.connectionPreview.targetPortId = targetInfo.portId;
      this.state.interaction.connectionPreview.isValid = this.canConnect(
        this.state.interaction.connectionPreview.sourceNodeId,
        this.state.interaction.connectionPreview.sourcePortId,
        targetInfo.nodeId,
        targetInfo.portId
      );
    } else {
      this.state.interaction.connectionPreview.targetNodeId = undefined;
      this.state.interaction.connectionPreview.targetPortId = undefined;
      this.state.interaction.connectionPreview.isValid = false;
    }

    this.render();
  }

  completeConnection(targetNodeId: string, targetPortId: string): void {
    const preview = this.state.interaction.connectionPreview;
    if (!preview) return;

    // Check for same-port connection attempt (treat as cancellation)
    if (preview.sourceNodeId === targetNodeId && preview.sourcePortId === targetPortId) {
      logConnection('Connection cancelled - same port clicked');
      this.state.interaction.connectionPreview = null;
      this.render();
      return;
    }

    if (this.canConnect(preview.sourceNodeId, preview.sourcePortId, targetNodeId, targetPortId)) {
      const connection: Connection = {
        id: this.generateId(),
        source: preview.sourceNodeId,
        sourcePort: preview.sourcePortId,
        target: targetNodeId,
        targetPort: targetPortId,
      };

      this.state.connections.push(connection);
      logConnection('Connection created', connection);
    } else {
      logConnection('Connection rejected - validation failed', {
        source: preview.sourceNodeId,
        sourcePort: preview.sourcePortId,
        target: targetNodeId,
        targetPort: targetPortId,
      });
    }

    this.state.interaction.connectionPreview = null;
    this.render();
  }

  cancelConnection(): void {
    if (this.state.interaction.connectionPreview) {
      logConnection('Connection cancelled');
      this.state.interaction.connectionPreview = null;
      this.render();
    }
  }

  removeConnection(connectionId: string): void {
    this.state.connections = this.state.connections.filter(c => c.id !== connectionId);
    logConnection('Connection removed', { connectionId });
    this.render();
  }

  // === SELECTION BOX ===

  startSelectionBox(position: Point): void {
    this.state.interaction.selectionBox = {
      x: position.x,
      y: position.y,
      width: 0,
      height: 0,
    };
    this.render();
  }

  updateSelectionBox(startPosition: Point, currentPosition: Point): void {
    this.state.interaction.selectionBox = rectangleUtils.fromPoints(startPosition, currentPosition);
    this.render();
  }

  endSelectionBox(): void {
    if (this.state.interaction.selectionBox) {
      this.selectNodesInArea(this.state.interaction.selectionBox);
      this.state.interaction.selectionBox = null;
    }
  }

  // === VIEWPORT ===

  setViewportBounds(bounds: Rectangle): void {
    this.state.viewport.bounds = { ...bounds };
    this.transform = this.createTransform();
  }

  zoom(deltaZoom: number, center: Point): void {
    Logger.time('performance', 'viewport-zoom');
    const startTime = performance.now();
    
    const oldZoom = this.state.viewport.zoom;
    const newZoom = Math.max(
      this.config.minZoom,
      Math.min(this.config.maxZoom, oldZoom + deltaZoom)
    );

    if (newZoom !== oldZoom) {
      // Zoom towards the center point
      const zoomFactor = newZoom / oldZoom;
      this.state.viewport.pan.x = center.x - (center.x - this.state.viewport.pan.x) * zoomFactor;
      this.state.viewport.pan.y = center.y - (center.y - this.state.viewport.pan.y) * zoomFactor;
      this.state.viewport.zoom = newZoom;
      
      this.transform = this.createTransform();
      
      const duration = performance.now() - startTime;
      Logger.timeEnd('performance', 'viewport-zoom');
      
      if (duration > 8) { // Log slow zoom operations
        logPerformance('Slow zoom operation', {
          duration: Math.round(duration * 100) / 100,
          oldZoom: Math.round(oldZoom * 100) / 100,
          newZoom: Math.round(newZoom * 100) / 100,
          nodeCount: this.state.nodes.length
        });
      }
      
      logViewport('Zoom changed', { oldZoom, newZoom, center, pan: this.state.viewport.pan });
      this.render();
    } else {
      Logger.timeEnd('performance', 'viewport-zoom');
    }
  }

  pan(delta: Point): void {
    Logger.time('performance', 'viewport-pan');
    const startTime = performance.now();
    
    this.state.viewport.pan.x += delta.x;
    this.state.viewport.pan.y += delta.y;
    
    this.transform = this.createTransform();
    
    const duration = performance.now() - startTime;
    Logger.timeEnd('performance', 'viewport-pan');
    
    if (duration > 5) { // Log slow pan operations
      logPerformance('Slow pan operation', {
        duration: Math.round(duration * 100) / 100,
        delta: { x: Math.round(delta.x), y: Math.round(delta.y) },
        nodeCount: this.state.nodes.length
      });
    }
    
    logViewport('Pan changed', { delta, pan: this.state.viewport.pan });
    this.render();
  }

  zoomToFit(): void {
    if (this.state.nodes.length === 0) return;

    // Calculate bounding box of all nodes
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    
    this.state.nodes.forEach(node => {
      minX = Math.min(minX, node.position.x - 100); // Account for node size
      minY = Math.min(minY, node.position.y - 100);
      maxX = Math.max(maxX, node.position.x + 100);
      maxY = Math.max(maxY, node.position.y + 100);
    });

    const contentWidth = maxX - minX;
    const contentHeight = maxY - minY;
    const { bounds } = this.state.viewport;

    const scaleX = bounds.width / contentWidth;
    const scaleY = bounds.height / contentHeight;
    const zoom = Math.min(scaleX, scaleY, this.config.maxZoom) * 0.9; // 90% to add padding

    this.state.viewport.zoom = Math.max(zoom, this.config.minZoom);
    this.state.viewport.pan = {
      x: bounds.width / 2 - (minX + contentWidth / 2) * this.state.viewport.zoom,
      y: bounds.height / 2 - (minY + contentHeight / 2) * this.state.viewport.zoom,
    };

    this.transform = this.createTransform();
    this.render();
  }

  // === MAIN INTERACTION HANDLER ===

  handleInteraction(interaction: Interaction): void {
    // Handle interactions and log meaningful state changes

    switch (interaction.type) {
      case 'node-click':
        this.selectNode(interaction.nodeId, interaction.additive);
        break;

      case 'node-drag-start':
        // Include all selected nodes in the drag if the dragged node is selected
        const dragNodeIds = interaction.nodeIds.some(id => this.state.interaction.selectedNodes.includes(id))
          ? this.state.interaction.selectedNodes
          : interaction.nodeIds;
        this.startDrag(dragNodeIds, interaction.startPosition);
        break;

      case 'node-drag-move':
        this.moveNodes(interaction.nodeIds, interaction.delta);
        break;

      case 'node-drag-end':
        this.endDrag(interaction.nodeIds, interaction.finalPosition);
        break;

      case 'port-click':
        this.startConnection(interaction.nodeId, interaction.portId, interaction.position);
        break;

      case 'port-hover-start':
        // MouseHelper sends this when hovering over any port
        if (interaction.nodeId && interaction.portId) {
          this.setPortHover(interaction.nodeId, interaction.portId, interaction.portType);
        }
        break;

      case 'port-hover-end':
        // MouseHelper sends this when not hovering over any port
        // Clear hover state regardless of the event's nodeId/portId
        this.clearPortHover();
        break;

      case 'connection-drag-move':
        // CanvasController interprets the hit result and updates connection preview
        if (interaction.currentHit && interaction.currentHit.type === 'port') {
          this.updateConnectionPreview(interaction.currentPosition, {
            nodeId: interaction.currentHit.portInfo!.nodeId,
            portId: interaction.currentHit.portInfo!.portId
          });
        } else {
          this.updateConnectionPreview(interaction.currentPosition);
        }
        break;

      case 'connection-drag-end':
        if (interaction.targetNodeId && interaction.targetPortId) {
          this.completeConnection(interaction.targetNodeId, interaction.targetPortId);
        } else {
          this.cancelConnection();
        }
        break;

      case 'connection-cancel':
        this.cancelConnection();
        break;

      case 'canvas-click':
        this.clearSelection();
        break;

      case 'selection-box-start':
        this.startSelectionBox(interaction.position);
        break;

      case 'selection-box-update':
        this.updateSelectionBox(interaction.startPosition, interaction.currentPosition);
        break;

      case 'selection-box-end':
        this.endSelectionBox();
        break;

      case 'selection-clear':
        this.clearSelection();
        break;

      case 'key-delete':
        interaction.selectedNodes.forEach(nodeId => this.removeNode(nodeId));
        break;

      case 'key-escape':
        this.cancelDrag();
        this.cancelConnection();
        this.clearPortHover();
        this.clearSelection();
        // Also clear selection box if active
        if (this.state.interaction.selectionBox) {
          this.state.interaction.selectionBox = null;
          this.render();
        }
        break;

      case 'canvas-zoom':
        this.zoom(interaction.delta, interaction.center);
        break;

      case 'canvas-drag-move':
        this.pan(interaction.delta);
        break;

      case 'canvas-drag-start':
        // Start panning operation
        break;

      case 'canvas-drag-end':
        // End panning operation
        break;

      case 'connection-drag-start':
        this.startConnection(interaction.sourceNodeId, interaction.sourcePortId, interaction.startPosition);
        break;

      case 'key-select-all':
        this.selectNodes(this.state.nodes.map(n => n.id));
        break;

      default:
        // TypeScript exhaustiveness check
        const _exhaustive: never = interaction;
        break;
    }
  }

  // === PRIVATE HELPERS ===

  private createTransform(): Transform {
    const { zoom, pan } = this.state.viewport;
    
    return {
      zoom,
      pan: { ...pan },
      
      screenToCanvas: (screenPoint: Point): Point => ({
        x: (screenPoint.x - pan.x) / zoom,
        y: (screenPoint.y - pan.y) / zoom,
      }),
      
      canvasToScreen: (canvasPoint: Point): Point => ({
        x: canvasPoint.x * zoom + pan.x,
        y: canvasPoint.y * zoom + pan.y,
      }),
      
      scaleValue: (value: number): number => value * zoom,
    };
  }

  isNodeInRectangle(node: BaseNode, rect: Rectangle): boolean {
    // Simple bounding box test - could be enhanced for actual node bounds
    return rectangleUtils.contains(rect, node.position);
  }

  private canConnect(sourceNodeId: string, sourcePortId: string, targetNodeId: string, targetPortId: string): boolean {
    // Basic validation - can be enhanced with port type checking
    if (sourceNodeId === targetNodeId) return false;
    
    // Check if connection already exists
    const existing = this.state.connections.find(c => 
      c.source === sourceNodeId && c.sourcePort === sourcePortId &&
      c.target === targetNodeId && c.targetPort === targetPortId
    );
    
    return !existing;
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 9);
  }

  private render(): void {
    if (this.renderCallback) {
      Logger.time('performance', 'render-cycle');
      const startTime = performance.now();
      
      this.renderCallback();
      
      const duration = performance.now() - startTime;
      Logger.timeEnd('performance', 'render-cycle');
      
      if (duration > 16) { // Log slow renders (>1 frame at 60fps)
        logPerformance('Slow render detected', {
          duration: Math.round(duration * 100) / 100,
          threshold: 16,
          action: 'render'
        });
      }
    }
  }
}