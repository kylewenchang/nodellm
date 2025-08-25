// CanvasController - Main controller implementing hybrid architecture
// Single controller with separated state management and logging integration

import { BaseNode, Connection, Workflow } from '../types';
import { ExecutionEngine, WorkflowEventCallback } from '../ExecutionEngine';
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
  private selectionCallback: ((nodeId: string | null) => void) | null = null;
  private executionEngine: ExecutionEngine;
  private unsubscribeFromEngine?: () => void;
  private clipboard: { nodes: BaseNode[]; connections: Connection[] } = { nodes: [], connections: [] };

  constructor(executionEngine: ExecutionEngine, initialWorkflow?: Workflow) {
    this.executionEngine = executionEngine;
    
    // If initial workflow provided, set it in the engine
    if (initialWorkflow) {
      executionEngine.setWorkflow(initialWorkflow);
    }
    
    // State only contains UI-specific data - no nodes/connections
    this.state = {
      nodes: [], // Will be populated from engine
      connections: [], // Will be populated from engine
      interaction: { ...defaultInteractionState },
      viewport: { ...defaultViewportState },
    };
    
    // Sync state with engine
    this.syncFromEngine();
    
    // Subscribe to engine changes
    this.unsubscribeFromEngine = executionEngine.onWorkflowEvent(this.handleEngineEvent.bind(this));
    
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
  
  // === ENGINE SYNCHRONIZATION ===
  
  private syncFromEngine(): void {
    const workflow = this.executionEngine.getWorkflow();
    this.state.nodes = [...workflow.nodes];
    this.state.connections = [...workflow.connections];
  }
  
  private handleEngineEvent: WorkflowEventCallback = (event) => {
    switch (event.type) {
      case 'nodeAdded':
      case 'nodeRemoved':
      case 'nodeUpdated':
      case 'connectionAdded':
      case 'connectionRemoved':
      case 'workflowCleared':
        // Sync UI state with engine
        this.syncFromEngine();
        this.render();
        break;
    }
  };
  
  destroy(): void {
    if (this.unsubscribeFromEngine) {
      this.unsubscribeFromEngine();
    }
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
    return this.executionEngine.getWorkflow();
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

  setSelectionCallback(callback: (nodeId: string | null) => void): void {
    this.selectionCallback = callback;
  }

  // Workflow management - delegates to ExecutionEngine
  setWorkflow(workflow: Workflow): void {
    this.executionEngine.setWorkflow(workflow);
    this.clearSelection();
    logState('Workflow set', { 
      nodeCount: workflow.nodes.length, 
      connectionCount: workflow.connections.length 
    });
    // Engine event will trigger render via handleEngineEvent
  }

  addNode(node: BaseNode): void {
    const success = this.executionEngine.addNode(node);
    if (success) {
      // Force immediate sync to prevent timing issues with connection validation
      this.syncFromEngine();
      
      logState('Node added', {
        summary: `${node.type} node`,
        nodeId: node.id,
        nodeType: node.type,
        action: "added"
      });
      
      // Trigger render immediately
      this.render();
    } else {
      logState('Node add failed', { nodeId: node.id, reason: 'Node already exists' });
    }
    // Engine event will still trigger, but we've already synced
  }

  updateNode(nodeId: string, updatedNode: BaseNode): void {
    const success = this.executionEngine.updateNode(nodeId, updatedNode);
    if (success) {
      // Force immediate sync
      this.syncFromEngine();
      logState('Node updated', { nodeId, changes: 'node data' });
      this.render();
    } else {
      logState('Node update failed', { nodeId, reason: 'Node not found or ID mismatch' });
    }
  }

  removeNode(nodeId: string): void {
    const success = this.executionEngine.removeNode(nodeId);
    if (success) {
      // Force immediate sync
      this.syncFromEngine();
      
      // Check if removed node was selected before filtering
      const wasSelected = this.state.interaction.selectedNodes.includes(nodeId);
      
      // Clear selection if removed node was selected
      this.state.interaction.selectedNodes = this.state.interaction.selectedNodes.filter(
        id => id !== nodeId
      );
      
      // If the removed node was selected, notify the React component
      if (wasSelected && this.selectionCallback) {
        // If there are still other nodes selected, select the first one, otherwise clear selection
        const remainingSelection = this.state.interaction.selectedNodes;
        this.selectionCallback(remainingSelection.length > 0 ? remainingSelection[0] : null);
      }
      
      logState('Node successfully removed from ExecutionEngine', { nodeId });
      this.render();
    } else {
      logState('Node removal failed - not found in ExecutionEngine', { nodeId, reason: 'Node not found' });
    }
  }

  // === NODE SELECTION ===
  
  selectNode(nodeId: string, additive: boolean = false): void {
    if (additive) {
      // Toggle behavior in additive mode
      if (this.state.interaction.selectedNodes.includes(nodeId)) {
        // Remove from selection
        this.state.interaction.selectedNodes = this.state.interaction.selectedNodes.filter(id => id !== nodeId);
        logState('Node removed from selection', {
          summary: `Node ${nodeId} (total: ${this.state.interaction.selectedNodes.length})`,
          nodeId: nodeId,
          nodeCount: this.state.interaction.selectedNodes.length,
          action: "removed_from_selection"
        });
      } else {
        // Add to selection
        this.state.interaction.selectedNodes.push(nodeId);
        logState('Node added to selection', {
          summary: `Node ${nodeId} (total: ${this.state.interaction.selectedNodes.length})`,
          nodeId: nodeId,
          nodeCount: this.state.interaction.selectedNodes.length,
          action: "added_to_selection"
        });
      }
      this.render();
      // For multiple selection, we don't call the selection callback since it expects a single node
    } else {
      // Clear connection selection when selecting nodes exclusively
      this.state.interaction.selectedConnections = [];
      
      // Check if node is already the only selected node
      if (this.state.interaction.selectedNodes.length === 1 && 
          this.state.interaction.selectedNodes[0] === nodeId) {
        // Already selected as the only node, no need to do anything
        return;
      }
      
      this.state.interaction.selectedNodes = [nodeId];
      logState('Node selected', {
        summary: `Node ${nodeId}`,
        nodeId: nodeId,
        action: "selected"
      });
      this.render();
      
      // Notify the React component about the selection change
      if (this.selectionCallback) {
        this.selectionCallback(nodeId);
      }
    }
  }

  selectNodes(nodeIds: string[], additive: boolean = false): void {
    if (additive) {
      const newNodes = nodeIds.filter(id => !this.state.interaction.selectedNodes.includes(id));
      this.state.interaction.selectedNodes.push(...newNodes);
    } else {
      // Clear connection selection when selecting nodes
      this.state.interaction.selectedConnections = [];
      this.state.interaction.selectedNodes = [...nodeIds];
    }
    logState(nodeIds.length === 1 ? 'Node selected' : 'Multiple nodes selected', { 
      count: nodeIds.length, 
      additive,
      nodeId: nodeIds[0],
      action: nodeIds.length === 1 ? "selected" : "multiple_selected"
    });
    this.render();
  }

  selectNodesInArea(area: Rectangle, additive: boolean = false): void {
    const nodesInArea = this.state.nodes.filter(node => 
      this.isNodeInRectangle(node, area)
    );
    
    // Also select connections that intersect with the area
    const connectionsInArea = this.state.connections.filter(connection => 
      this.isConnectionInRectangle(connection, area)
    );
    
    if (additive) {
      // Toggle behavior: for each item in area, toggle its selection state
      const nodeIdsInArea = nodesInArea.map(n => n.id);
      const connectionIdsInArea = connectionsInArea.map(c => c.id);
      
      // Handle nodes - toggle each one
      nodeIdsInArea.forEach(nodeId => {
        if (this.state.interaction.selectedNodes.includes(nodeId)) {
          // Remove from selection
          this.state.interaction.selectedNodes = this.state.interaction.selectedNodes.filter(id => id !== nodeId);
        } else {
          // Add to selection
          this.state.interaction.selectedNodes.push(nodeId);
        }
      });
      
      // Handle connections - toggle each one
      connectionIdsInArea.forEach(connectionId => {
        if (this.state.interaction.selectedConnections.includes(connectionId)) {
          // Remove from selection
          this.state.interaction.selectedConnections = this.state.interaction.selectedConnections.filter(id => id !== connectionId);
        } else {
          // Add to selection
          this.state.interaction.selectedConnections.push(connectionId);
        }
      });
      
      logState('Items toggled in area', { 
        area, 
        nodeCount: nodeIdsInArea.length,
        connectionCount: connectionIdsInArea.length,
        totalSelectedNodes: this.state.interaction.selectedNodes.length,
        totalSelectedConnections: this.state.interaction.selectedConnections.length
      });
    } else {
      // Replace behavior (existing logic)
      this.state.interaction.selectedNodes = nodesInArea.map(n => n.id);
      this.state.interaction.selectedConnections = connectionsInArea.map(c => c.id);
      
      logState('Items selected in area', { 
        area, 
        nodeCount: nodesInArea.length,
        connectionCount: connectionsInArea.length 
      });
    }
    
    this.render();
  }

  clearSelection(): void {
    const hadNodes = this.state.interaction.selectedNodes.length > 0;
    const hadConnections = this.state.interaction.selectedConnections.length > 0;
    
    if (hadNodes || hadConnections) {
      this.state.interaction.selectedNodes = [];
      this.state.interaction.selectedConnections = [];
      logState('Selection cleared');
      this.render();
      
      // Notify the React component about the selection being cleared
      if (this.selectionCallback) {
        this.selectionCallback(null);
      }
    }
  }

  isNodeSelected(nodeId: string): boolean {
    return this.state.interaction.selectedNodes.includes(nodeId);
  }

  // === CONNECTION SELECTION ===
  
  selectConnection(connectionId: string, additive: boolean = false): void {
    if (additive) {
      // Additive mode - don't clear nodes, just add/remove connection
      if (this.state.interaction.selectedConnections.includes(connectionId)) {
        // Deselect if already selected
        this.state.interaction.selectedConnections = this.state.interaction.selectedConnections.filter(id => id !== connectionId);
        logState('Connection removed from selection', {
          summary: `Connection ${connectionId} (total: ${this.state.interaction.selectedConnections.length})`,
          connectionId: connectionId,
          connectionCount: this.state.interaction.selectedConnections.length,
          action: "removed_from_selection"
        });
      } else {
        // Add to selection
        this.state.interaction.selectedConnections.push(connectionId);
        logState('Connection added to selection', {
          summary: `Connection ${connectionId} (total: ${this.state.interaction.selectedConnections.length})`,
          connectionId: connectionId,
          connectionCount: this.state.interaction.selectedConnections.length,
          action: "added_to_selection"
        });
      }
      this.render();
    } else {
      // Exclusive mode - clear nodes when selecting connections exclusively
      this.state.interaction.selectedNodes = [];
      
      // Check if connection is already the only selected connection
      if (this.state.interaction.selectedConnections.length === 1 && 
          this.state.interaction.selectedConnections[0] === connectionId) {
        return; // Already selected as the only connection
      }
      
      this.state.interaction.selectedConnections = [connectionId];
      logState('Connection selected', {
        summary: `Connection ${connectionId}`,
        connectionId: connectionId,
        action: "selected"
      });
      this.render();
      
      // Clear the node selection callback since we're selecting a connection
      if (this.selectionCallback) {
        this.selectionCallback(null);
      }
    }
  }

  isConnectionSelected(connectionId: string): boolean {
    return this.state.interaction.selectedConnections.includes(connectionId);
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
      nodeId: nodeIds[0],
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
      nodeId: nodeIds[0],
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

    // Apply final positions with grid snap if enabled and sync to ExecutionEngine
    nodeIds.forEach(nodeId => {
      const node = this.state.nodes.find(n => n.id === nodeId);
      if (node) {
        if (this.config.snapToGrid) {
          node.position = pointUtils.snapToGrid(node.position, this.config.gridSize);
        }
        // Sync the final position back to ExecutionEngine
        this.executionEngine.updateNode(nodeId, { ...node });
      }
    });

    Logger.timeEnd('performance', 'drag-operation');

    // End the collapsible group for drag progress
    Logger.groupEnd('stateChanges');
    
    logState('Drag completed', {
      summary: `${nodeIds.length} node(s) to (${Math.round(finalPosition.x)}, ${Math.round(finalPosition.y)})`,
      nodeId: nodeIds[0],
      nodeCount: nodeIds.length,
      position: finalPosition,
      snapped: this.config.snapToGrid,
      action: "completed"
    });

    this.state.interaction.dragOperation = null;
    this.render();
    
    // If we snapped nodes, trigger an additional render after DOM updates
    if (this.config.snapToGrid && nodeIds.length > 0) {
      // Use requestAnimationFrame to ensure DOM has updated before re-rendering connections
      requestAnimationFrame(() => {
        this.render();
      });
    }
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

      // Add to ExecutionEngine (which will emit event and sync back to local state)
      const success = this.executionEngine.addConnection(connection);
      if (success) {
        logConnection('Connection created', connection);
      } else {
        logConnection('Connection failed to add to ExecutionEngine', connection);
      }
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
    // Remove from ExecutionEngine (which will emit event and sync back to local state)
    const success = this.executionEngine.removeConnection(connectionId);
    if (success) {
      logConnection('Connection removed', { connectionId });
    } else {
      logConnection('Connection removal failed - not found in ExecutionEngine', { connectionId });
    }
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
    this.state.interaction.selectionPreview = null; // Clear any existing preview
    this.state.interaction.connectionSelectionPreview = null;
    this.render();
  }

  updateSelectionBox(startPosition: Point, currentPosition: Point, additive: boolean = false): void {
    this.state.interaction.selectionBox = rectangleUtils.fromPoints(startPosition, currentPosition);
    this.state.interaction.selectionBoxAdditive = additive;
    
    // Calculate selection preview based on current selection and what's in the box
    const nodesInArea = this.state.nodes.filter(node => 
      this.isNodeInRectangle(node, this.state.interaction.selectionBox!)
    );
    const connectionsInArea = this.state.connections.filter(connection => 
      this.isConnectionInRectangle(connection, this.state.interaction.selectionBox!)
    );
    
    const nodeIdsInArea = nodesInArea.map(n => n.id);
    const connectionIdsInArea = connectionsInArea.map(c => c.id);
    
    if (additive) {
      // In additive mode, preview = current selection with items in area toggled
      const nodePreview = [...this.state.interaction.selectedNodes];
      const connectionPreview = [...this.state.interaction.selectedConnections];
      
      // Toggle nodes
      nodeIdsInArea.forEach(nodeId => {
        const currentlySelected = nodePreview.includes(nodeId);
        if (currentlySelected) {
          // Remove from preview (will be deselected)
          const index = nodePreview.indexOf(nodeId);
          nodePreview.splice(index, 1);
        } else {
          // Add to preview (will be selected)
          nodePreview.push(nodeId);
        }
      });
      
      // Toggle connections
      connectionIdsInArea.forEach(connectionId => {
        const currentlySelected = connectionPreview.includes(connectionId);
        if (currentlySelected) {
          // Remove from preview (will be deselected)
          const index = connectionPreview.indexOf(connectionId);
          connectionPreview.splice(index, 1);
        } else {
          // Add to preview (will be selected)
          connectionPreview.push(connectionId);
        }
      });
      
      this.state.interaction.selectionPreview = nodePreview;
      this.state.interaction.connectionSelectionPreview = connectionPreview;
    } else {
      // In replace mode, preview = only items in area
      this.state.interaction.selectionPreview = nodeIdsInArea;
      this.state.interaction.connectionSelectionPreview = connectionIdsInArea;
    }
    
    this.render();
  }

  endSelectionBox(additive: boolean = false): void {
    if (this.state.interaction.selectionBox) {
      this.selectNodesInArea(this.state.interaction.selectionBox, additive);
      this.state.interaction.selectionBox = null;
      this.state.interaction.selectionPreview = null;
      this.state.interaction.connectionSelectionPreview = null;
      this.state.interaction.selectionBoxAdditive = false;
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
        // Always select the node when clicked (not dragged)
        // This allows clicking on a selected node to deselect others and select just that node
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
        // Use the nodeIds from the active drag operation, not from the interaction
        const moveNodeIds = this.state.interaction.dragOperation?.nodeIds || interaction.nodeIds;
        this.moveNodes(moveNodeIds, interaction.delta);
        break;

      case 'node-drag-end':
        // Use the nodeIds from the active drag operation, not from the interaction
        const endNodeIds = this.state.interaction.dragOperation?.nodeIds || interaction.nodeIds;
        this.endDrag(endNodeIds, interaction.finalPosition);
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
        this.clearSelection(); // This now clears both nodes and connections
        break;

      case 'selection-box-start':
        this.startSelectionBox(interaction.position);
        break;

      case 'selection-box-update':
        this.updateSelectionBox(interaction.startPosition, interaction.currentPosition, interaction.additive);
        break;

      case 'selection-box-end':
        this.endSelectionBox(interaction.additive);
        break;

      case 'selection-clear':
        this.clearSelection();
        break;

      case 'key-delete':
        // Delete currently selected nodes and connections
        this.state.interaction.selectedNodes.forEach(nodeId => this.removeNode(nodeId));
        this.state.interaction.selectedConnections.forEach(connectionId => this.removeConnection(connectionId));
        break;

      case 'key-escape':
        this.cancelDrag();
        this.cancelConnection();
        this.clearPortHover();
        this.clearSelection();
        // Also clear selection box and preview if active
        if (this.state.interaction.selectionBox) {
          this.state.interaction.selectionBox = null;
          this.state.interaction.selectionPreview = null;
          this.state.interaction.connectionSelectionPreview = null;
          this.state.interaction.selectionBoxAdditive = false;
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
        // Select all nodes
        this.state.interaction.selectedNodes = this.state.nodes.map(n => n.id);
        // Select all connections
        this.state.interaction.selectedConnections = this.state.connections.map(c => c.id);
        
        logState('Selected all nodes and connections', {
          nodeCount: this.state.interaction.selectedNodes.length,
          connectionCount: this.state.interaction.selectedConnections.length,
          action: "select_all"
        });
        this.render();
        break;
        
      case 'key-copy':
        this.copySelectedNodes();
        break;
        
      case 'key-paste':
        this.pasteNodes(interaction.position);
        break;
        
      case 'connection-click':
        this.selectConnection(interaction.connectionId, interaction.additive);
        break;

      default:
        // TypeScript exhaustiveness check
        const _exhaustive: never = interaction;
        break;
    }
  }

  // === CLIPBOARD OPERATIONS ===
  
  private copySelectedNodes(): void {
    const selectedNodes = this.state.interaction.selectedNodes;
    const selectedConnections = this.state.interaction.selectedConnections;
    
    if (selectedNodes.length === 0 && selectedConnections.length === 0) {
      logState('Copy attempted with no selected items');
      return;
    }
    
    // Copy the selected nodes to clipboard with deep copy
    const nodesToCopy = selectedNodes
      .map(nodeId => this.state.nodes.find(n => n.id === nodeId))
      .filter((node): node is BaseNode => node !== undefined)
      .map(node => JSON.parse(JSON.stringify(node))); // Deep copy to avoid reference issues
    
    // Find connections to copy
    const connectionsToCopy = new Set<Connection>();
    const copiedNodeIds = new Set(selectedNodes);
    
    // Add explicitly selected connections
    selectedConnections.forEach(connectionId => {
      const connection = this.state.connections.find(c => c.id === connectionId);
      if (connection) {
        connectionsToCopy.add(connection);
      }
    });
    
    // Special case: if a connection and its target node are selected, but NOT the source node,
    // we want to enable fan-out behavior (copy the connection for recreation)
    selectedConnections.forEach(connectionId => {
      const connection = this.state.connections.find(c => c.id === connectionId);
      if (connection) {
        // Check if this is an input connection case: target node selected, source node NOT selected
        const targetSelected = copiedNodeIds.has(connection.target);
        const sourceSelected = copiedNodeIds.has(connection.source);
        
        if (targetSelected && !sourceSelected) {
          // This connection should be recreated to enable fan-out from the original source
          // to both the original target and the pasted target
          // The connection is already in connectionsToCopy from explicit selection above
        }
      }
    });
    
    // Convert to array and deep copy
    const connectionsArray = Array.from(connectionsToCopy)
      .map(connection => JSON.parse(JSON.stringify(connection))); // Deep copy to avoid reference issues
    
    this.clipboard = {
      nodes: nodesToCopy,
      connections: connectionsArray
    };
    
    logState('Items copied to clipboard', {
      summary: `${nodesToCopy.length} node(s), ${connectionsArray.length} connection(s)`,
      nodeCount: nodesToCopy.length,
      connectionCount: connectionsArray.length,
      action: "copied"
    });
  }
  
  private pasteNodes(position: Point): void {
    if (this.clipboard.nodes.length === 0 && this.clipboard.connections.length === 0) {
      logState('Paste attempted with empty clipboard');
      return;
    }
    
    // Calculate offset from the first clipboard node to the paste position (if nodes exist)
    let offset = { x: 0, y: 0 };
    if (this.clipboard.nodes.length > 0) {
      const firstNode = this.clipboard.nodes[0];
      offset = {
        x: position.x - firstNode.position.x,
        y: position.y - firstNode.position.y
      };
    }
    
    // Clear current selection and prepare to select pasted items
    this.clearSelection();
    const pastedNodeIds: string[] = [];
    const pastedConnectionIds: string[] = [];
    
    // Create mapping from old node IDs to new node IDs
    const nodeIdMapping = new Map<string, string>();
    
    // Paste each node with offset position and new ID
    this.clipboard.nodes.forEach(originalNode => {
      const newNodeId = this.generateId();
      const newNode: BaseNode = {
        ...originalNode,
        id: newNodeId,
        position: {
          x: originalNode.position.x + offset.x,
          y: originalNode.position.y + offset.y
        }
      };
      
      const success = this.executionEngine.addNode(newNode);
      if (success) {
        pastedNodeIds.push(newNodeId);
        nodeIdMapping.set(originalNode.id, newNodeId);
      }
    });
    
    // Paste connections, handling both normal connections and fan-out scenarios
    this.clipboard.connections.forEach(originalConnection => {
      const newSourceId = nodeIdMapping.get(originalConnection.source);
      const newTargetId = nodeIdMapping.get(originalConnection.target);
      
      // Case 1: Both source and target nodes were pasted (normal internal connection)
      if (newSourceId && newTargetId) {
        const newConnection: Connection = {
          id: this.generateId(),
          source: newSourceId,
          sourcePort: originalConnection.sourcePort,
          target: newTargetId,
          targetPort: originalConnection.targetPort,
        };
        
        const success = this.executionEngine.addConnection(newConnection);
        if (success) {
          pastedConnectionIds.push(newConnection.id);
        }
      }
      // Case 2: Only target node was pasted, source node exists in workflow (fan-out scenario)
      else if (!newSourceId && newTargetId) {
        // Check if the original source node still exists in the current workflow
        const originalSourceExists = this.state.nodes.find(n => n.id === originalConnection.source);
        if (originalSourceExists) {
          const fanOutConnection: Connection = {
            id: this.generateId(),
            source: originalConnection.source, // Keep original source
            sourcePort: originalConnection.sourcePort,
            target: newTargetId, // Use new pasted target
            targetPort: originalConnection.targetPort,
          };
          
          const success = this.executionEngine.addConnection(fanOutConnection);
          if (success) {
            pastedConnectionIds.push(fanOutConnection.id);
          }
        }
      }
      // Case 3: Only source node was pasted, target node exists (potential fan-out to existing target)
      // We don't handle this case as per user requirements - this would create fan-in which is not allowed
    });
    
    // Select the newly pasted items
    if (pastedNodeIds.length > 0) {
      // Always select the first node individually to ensure properties panel updates
      this.selectNode(pastedNodeIds[0]);
      
      // If multiple nodes, add the rest to selection additively
      if (pastedNodeIds.length > 1) {
        for (let i = 1; i < pastedNodeIds.length; i++) {
          this.selectNode(pastedNodeIds[i], true); // additive selection
        }
      }
      
      // Also select the pasted connections additively
      pastedConnectionIds.forEach(connectionId => {
        this.selectConnection(connectionId, true); // additive selection
      });
    } else if (pastedConnectionIds.length > 0) {
      // If only connections were pasted (no nodes), select the first connection
      this.selectConnection(pastedConnectionIds[0]);
      
      // Add the rest additively
      for (let i = 1; i < pastedConnectionIds.length; i++) {
        this.selectConnection(pastedConnectionIds[i], true);
      }
    }
    
    // Update clipboard positions for cascade effect on NEXT paste (offset by 20px)
    this.clipboard.nodes.forEach(node => {
      node.position.x += 20;
      node.position.y += 20;
    });
    
    logState('Items pasted from clipboard', {
      summary: `${pastedNodeIds.length} node(s), ${pastedConnectionIds.length} connection(s)`,
      nodeCount: pastedNodeIds.length,
      connectionCount: pastedConnectionIds.length,
      position: position,
      action: "pasted"
    });
    
    // Ensure connections render correctly after DOM updates (similar to endDrag fix)
    if (pastedConnectionIds.length > 0) {
      requestAnimationFrame(() => {
        this.render();
      });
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

  private isConnectionInRectangle(connection: Connection, rect: Rectangle): boolean {
    // Find source and target nodes
    const sourceNode = this.state.nodes.find(n => n.id === connection.source);
    const targetNode = this.state.nodes.find(n => n.id === connection.target);
    
    if (!sourceNode || !targetNode) return false;
    
    // Check if either endpoint is in the rectangle
    if (rectangleUtils.contains(rect, sourceNode.position) || 
        rectangleUtils.contains(rect, targetNode.position)) {
      return true;
    }
    
    // Check if the line intersects the rectangle (simplified - just check if line crosses rectangle bounds)
    return this.lineIntersectsRectangle(
      sourceNode.position, 
      targetNode.position, 
      rect
    );
  }
  
  private lineIntersectsRectangle(start: Point, end: Point, rect: Rectangle): boolean {
    // Simple line-rectangle intersection test
    // Check if line intersects any of the rectangle edges
    const rectPoints = [
      { x: rect.x, y: rect.y }, // top-left
      { x: rect.x + rect.width, y: rect.y }, // top-right
      { x: rect.x + rect.width, y: rect.y + rect.height }, // bottom-right
      { x: rect.x, y: rect.y + rect.height }, // bottom-left
    ];
    
    // Check intersection with each edge of rectangle
    for (let i = 0; i < 4; i++) {
      const rectStart = rectPoints[i];
      const rectEnd = rectPoints[(i + 1) % 4];
      
      if (this.linesIntersect(start, end, rectStart, rectEnd)) {
        return true;
      }
    }
    
    return false;
  }
  
  private linesIntersect(line1Start: Point, line1End: Point, line2Start: Point, line2End: Point): boolean {
    // Line intersection using cross products
    const d1 = this.crossProduct(line2End, line2Start, line1Start);
    const d2 = this.crossProduct(line2End, line2Start, line1End);
    const d3 = this.crossProduct(line1End, line1Start, line2Start);
    const d4 = this.crossProduct(line1End, line1Start, line2End);
    
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
        ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
      return true;
    }
    
    return false;
  }
  
  private crossProduct(a: Point, b: Point, c: Point): number {
    return (c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x);
  }

  private canConnect(sourceNodeId: string, sourcePortId: string, targetNodeId: string, targetPortId: string): boolean {
    // Safety check: ensure nodes exist in local state (they should be synced with engine)
    const sourceNode = this.state.nodes.find(n => n.id === sourceNodeId);
    const targetNode = this.state.nodes.find(n => n.id === targetNodeId);
    
    if (!sourceNode || !targetNode) {
      console.warn('CanvasController: Nodes not found in local state during validation', {
        sourceNodeId,
        targetNodeId,
        sourceExists: !!sourceNode,
        targetExists: !!targetNode
      });
      return false;
    }
    
    // Delegate to ExecutionEngine for validation
    return this.executionEngine.canConnect(sourceNodeId, sourcePortId, targetNodeId, targetPortId);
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