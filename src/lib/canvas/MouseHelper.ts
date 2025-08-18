// MouseHelper - Lightweight event translator for the hybrid architecture
// Converts raw mouse events to clean Interaction objects

import { settingsManager, logMouse, logPerformance, logState, Logger } from '../settings';
import {
  Interaction,
  Point,
  MouseState,
  Transform,
  HitTestResult,
  PortInfo,
  pointUtils,
} from './types';
import { BaseNode } from '../types';

export class MouseHelper {
  private canvasElement: HTMLElement;
  private onInteraction: (interaction: Interaction) => void;
  private mouseState: MouseState;
  private nodes: BaseNode[] = [];
  private transform: Transform;
  private dragThreshold: number;

  // Port hover tracking
  private currentHoveredPort: { nodeId: string; portId: string; type: 'input' | 'output' } | null = null;
  
  // Track what was initially clicked to prevent duplicate operations
  private initialClickType: 'node' | 'port' | 'canvas' | null = null;

  // Performance optimization with RAF
  private rafId: number | null = null;
  private pendingMouseEvent: MouseEvent | null = null;

  constructor(
    canvasElement: HTMLElement,
    onInteraction: (interaction: Interaction) => void,
    transform: Transform,
    dragThreshold: number = 5
  ) {
    this.canvasElement = canvasElement;
    this.onInteraction = onInteraction;
    this.transform = transform;
    this.dragThreshold = dragThreshold;

    this.mouseState = {
      isDown: false,
      button: -1,
      startPosition: null,
      currentPosition: null,
      dragThreshold,
      isDragging: false,
      dragType: null,
      dragNodeId: null,
      keys: {
        ctrl: false,
        shift: false,
        alt: false,
        meta: false,
      },
    };

    // RAF-based mouse move scheduling
    this.scheduleMouseMove = this.scheduleMouseMove.bind(this);

    this.bindEvents();
    
    logMouse('MouseHelper initialized', { 
      dragThreshold 
    });
  }

  // === PUBLIC API ===

  updateNodes(nodes: BaseNode[]): void {
    this.nodes = [...nodes];
  }

  updateTransform(transform: Transform): void {
    this.transform = transform;
  }

  updateDragThreshold(threshold: number): void {
    this.dragThreshold = threshold;
    this.mouseState.dragThreshold = threshold;
  }

  destroy(): void {
    this.unbindEvents();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    logMouse('MouseHelper destroyed');
  }

  // === EVENT BINDING ===

  private bindEvents(): void {
    // Mouse events
    this.canvasElement.addEventListener('mousedown', this.handleMouseDown.bind(this));
    document.addEventListener('mousemove', this.scheduleMouseMove);
    document.addEventListener('mouseup', this.handleMouseUp.bind(this));
    
    // Keyboard events for modifier keys
    document.addEventListener('keydown', this.handleKeyDown.bind(this));
    document.addEventListener('keyup', this.handleKeyUp.bind(this));
    
    // Wheel events for zooming
    this.canvasElement.addEventListener('wheel', this.handleWheel.bind(this), { passive: false });
    
    // Context menu prevention
    this.canvasElement.addEventListener('contextmenu', this.handleContextMenu.bind(this));
    
    // Focus management
    this.canvasElement.addEventListener('mouseenter', this.handleMouseEnter.bind(this));
    this.canvasElement.addEventListener('mouseleave', this.handleMouseLeave.bind(this));
  }

  private unbindEvents(): void {
    this.canvasElement.removeEventListener('mousedown', this.handleMouseDown.bind(this));
    document.removeEventListener('mousemove', this.scheduleMouseMove);
    document.removeEventListener('mouseup', this.handleMouseUp.bind(this));
    document.removeEventListener('keydown', this.handleKeyDown.bind(this));
    document.removeEventListener('keyup', this.handleKeyUp.bind(this));
    this.canvasElement.removeEventListener('wheel', this.handleWheel.bind(this));
    this.canvasElement.removeEventListener('contextmenu', this.handleContextMenu.bind(this));
    this.canvasElement.removeEventListener('mouseenter', this.handleMouseEnter.bind(this));
    this.canvasElement.removeEventListener('mouseleave', this.handleMouseLeave.bind(this));
  }

  // === RAF SCHEDULING ===

  private scheduleMouseMove = (e: MouseEvent): void => {
    this.pendingMouseEvent = e;
    if (!this.rafId) {
      this.rafId = requestAnimationFrame(() => {
        if (this.pendingMouseEvent) {
          this.handleMouseMove(this.pendingMouseEvent);
          this.pendingMouseEvent = null;
        }
        this.rafId = null;
      });
    }
  };

  // === MOUSE EVENT HANDLERS ===

  private handleMouseDown(e: MouseEvent): void {
    logPerformance('mousedown start');
    logMouse('Mouse down', { 
      button: e.button, 
      position: this.screenToCanvas(e), 
      keys: { ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey }
    });
    
    this.updateKeyState(e);
    const canvasPos = this.screenToCanvas(e);
    
    this.mouseState.isDown = true;
    this.mouseState.button = e.button;
    this.mouseState.startPosition = canvasPos;
    this.mouseState.currentPosition = canvasPos;
    this.mouseState.isDragging = false;

    // Hit testing
    const hitResult = this.hitTest(canvasPos);
    
    // Remember what we initially clicked on
    this.initialClickType = hitResult.type;
    
    switch (hitResult.type) {
      case 'port':
        e.preventDefault();
        this.onInteraction({
          type: 'port-click',
          nodeId: hitResult.portInfo!.nodeId,
          portId: hitResult.portInfo!.portId,
          portType: hitResult.portInfo!.type,
          position: canvasPos,
        });
        break;

      case 'node':
        e.preventDefault();
        this.onInteraction({
          type: 'node-click',
          nodeId: hitResult.nodeId!,
          position: canvasPos,
          additive: this.mouseState.keys.ctrl || this.mouseState.keys.meta,
        });
        break;

      case 'canvas':
        if (e.button === 0) { // Left click
          this.onInteraction({
            type: 'selection-box-start',
            position: canvasPos,
          });
        } else if (e.button === 1) { // Middle click - pan
          e.preventDefault();
          this.onInteraction({
            type: 'canvas-drag-start',
            startPosition: canvasPos,
          });
        }
        break;
    }
    
    logPerformance('mousedown end');
  }

  private handleMouseMove(e: MouseEvent): void {
    const canvasPos = this.screenToCanvas(e);
    
    // Handle hover detection when not dragging or when dragging a connection
    if (!this.mouseState.isDown || this.mouseState.dragType === 'port') {
      this.handlePortHover(canvasPos);
      if (!this.mouseState.isDown) {
        return;
      }
    }
    
    this.updateKeyState(e);
    const previousPos = this.mouseState.currentPosition;
    this.mouseState.currentPosition = canvasPos;

    if (!this.mouseState.isDragging && this.mouseState.startPosition) {
      // Port connections start dragging immediately (no threshold)
      if (this.initialClickType === 'port') {
        this.mouseState.isDragging = true;
        this.mouseState.dragType = 'port';
        // Connection already started in mousedown, no need to start again
      } else {
        // Nodes and canvas need to exceed drag threshold
        const distance = pointUtils.distance(this.mouseState.startPosition, canvasPos);
        
        if (distance > this.dragThreshold) {
          this.mouseState.isDragging = true;
          logMouse('Drag threshold exceeded', {
            distance: Math.round(distance),
            threshold: this.dragThreshold,
            initialClickType: this.initialClickType
          });
          
          // Start appropriate drag operation based on what was initially clicked
          if (this.initialClickType === 'node') {
            const hitResult = this.hitTest(this.mouseState.startPosition);
            if (hitResult.type === 'node') {
              this.mouseState.dragType = 'node';
              this.mouseState.dragNodeId = hitResult.nodeId!;
              this.onInteraction({
                type: 'node-drag-start',
                nodeIds: [hitResult.nodeId!], // Controller will handle multiple selected nodes
                startPosition: this.mouseState.startPosition,
              });
            }
          } else {
            this.mouseState.dragType = 'canvas';
          }
        }
      }
    }

    if (this.mouseState.isDragging && this.mouseState.startPosition && previousPos) {
      const delta = pointUtils.subtract(canvasPos, this.mouseState.startPosition);
      
      // Use the remembered drag type instead of re-testing hit
      if (this.mouseState.dragType === 'node' && this.mouseState.dragNodeId) {
        this.onInteraction({
          type: 'node-drag-move',
          nodeIds: [this.mouseState.dragNodeId],
          delta,
          currentPosition: canvasPos,
        });
      } else if (this.mouseState.dragType === 'port') {
        // Check if we're over a valid drop target
        this.onInteraction({
          type: 'connection-drag-move',
          currentPosition: canvasPos,
        });
      } else if (this.mouseState.dragType === 'canvas') {
        if (this.mouseState.button === 0) { // Left drag - selection box
          this.onInteraction({
            type: 'selection-box-update',
            startPosition: this.mouseState.startPosition,
            currentPosition: canvasPos,
          });
        } else if (this.mouseState.button === 1) { // Middle drag - pan
          const moveDelta = pointUtils.subtract(canvasPos, previousPos);
          this.onInteraction({
            type: 'canvas-drag-move',
            delta: moveDelta,
          });
        }
      }
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (!this.mouseState.isDown) return;
    
    Logger.time('performance', 'mouseup-processing');
    const startTime = performance.now();
    
    logMouse('Mouse up', { 
      button: e.button, 
      position: this.screenToCanvas(e), 
      wasDragging: this.mouseState.isDragging 
    });
    
    this.updateKeyState(e);
    const canvasPos = this.screenToCanvas(e);

    if (this.mouseState.isDragging && this.mouseState.startPosition) {
      // Use the remembered drag type instead of re-testing hit
      if (this.mouseState.dragType === 'node' && this.mouseState.dragNodeId) {
        this.onInteraction({
          type: 'node-drag-end',
          nodeIds: [this.mouseState.dragNodeId],
          finalPosition: canvasPos,
        });
      } else if (this.mouseState.dragType === 'port') {
        // Check if we're dropping on a valid target
        const currentHit = this.hitTest(canvasPos);
        if (currentHit.type === 'port') {
          this.onInteraction({
            type: 'connection-drag-end',
            targetNodeId: currentHit.portInfo!.nodeId,
            targetPortId: currentHit.portInfo!.portId,
            position: canvasPos,
          });
        } else {
          this.onInteraction({
            type: 'connection-drag-end',
            position: canvasPos,
          });
        }
      } else if (this.mouseState.dragType === 'canvas') {
        if (this.mouseState.button === 0) { // Left drag end - selection box
          this.onInteraction({
            type: 'selection-box-end',
            area: {
              x: Math.min(this.mouseState.startPosition.x, canvasPos.x),
              y: Math.min(this.mouseState.startPosition.y, canvasPos.y),
              width: Math.abs(canvasPos.x - this.mouseState.startPosition.x),
              height: Math.abs(canvasPos.y - this.mouseState.startPosition.y),
            },
          });
        } else if (this.mouseState.button === 1) { // Middle drag end - pan
          this.onInteraction({
            type: 'canvas-drag-end',
            finalPosition: canvasPos,
          });
        }
      }
    } else if (!this.mouseState.isDragging) {
      // Simple click without drag
      const hitResult = this.hitTest(canvasPos);
      if (hitResult.type === 'canvas') {
        this.onInteraction({
          type: 'canvas-click',
          position: canvasPos,
        });
      }
    }

    // Reset mouse state
    this.mouseState.isDown = false;
    this.mouseState.button = -1;
    this.mouseState.startPosition = null;
    this.mouseState.currentPosition = null;
    this.mouseState.isDragging = false;
    this.mouseState.dragType = null;
    this.mouseState.dragNodeId = null;
    this.initialClickType = null;
    
    const duration = performance.now() - startTime;
    Logger.timeEnd('performance', 'mouseup-processing');
    
    if (duration > 10) { // Log slow mouse processing
      logPerformance('Slow mouseup processing', {
        duration: Math.round(duration * 100) / 100,
        button: e.button,
        wasDragging: this.mouseState.isDragging
      });
    }
  }

  // === KEYBOARD EVENT HANDLERS ===

  private handleKeyDown(e: KeyboardEvent): void {
    this.updateKeyStateFromKeyboard(e);
    
    // Handle special keys
    switch (e.key) {
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        this.onInteraction({
          type: 'key-delete',
          selectedNodes: [], // Controller will provide the actual selected nodes
        });
        break;
        
      case 'Escape':
        e.preventDefault();
        this.onInteraction({
          type: 'key-escape',
        });
        break;
        
      case 'a':
      case 'A':
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          this.onInteraction({
            type: 'key-select-all',
          });
        }
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.updateKeyStateFromKeyboard(e);
  }

  // === OTHER EVENT HANDLERS ===

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    
    const canvasPos = this.screenToCanvas(e);
    const delta = -e.deltaY * 0.001; // Normalize wheel delta
    
    logMouse('Wheel event', { delta, center: canvasPos });
    
    this.onInteraction({
      type: 'canvas-zoom',
      delta,
      center: canvasPos,
    });
  }

  private handleContextMenu(e: MouseEvent): void {
    e.preventDefault(); // Prevent browser context menu
  }

  private handleMouseEnter(e: MouseEvent): void {
    // Could be used for cursor management
  }

  private handleMouseLeave(e: MouseEvent): void {
    // Cancel any ongoing operations when mouse leaves canvas
    if (this.mouseState.isDragging) {
      logMouse('Mouse left canvas during drag, cancelling operations');
      this.onInteraction({ type: 'key-escape' });
    }
    
    // Clear any port hover state
    if (this.currentHoveredPort) {
      const hoveredPort = this.currentHoveredPort;
      this.currentHoveredPort = null;
      this.onInteraction({
        type: 'port-hover-end',
        nodeId: hoveredPort.nodeId,
        portId: hoveredPort.portId,
        portType: hoveredPort.type,
        position: { x: 0, y: 0 }, // Mouse is leaving, position doesn't matter
      });
    }
  }

  // === COORDINATE TRANSFORMATION ===

  private screenToCanvas(e: MouseEvent): Point {
    const rect = this.canvasElement.getBoundingClientRect();
    const screenPoint: Point = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    
    return this.transform.screenToCanvas(screenPoint);
  }

  // === PORT HOVER DETECTION ===

  private handlePortHover(position: Point): void {
    // Early exit: only check for ports when mouse is over a node
    let foundPort: { nodeId: string; portId: string; type: 'input' | 'output' } | null = null;
    
    // First check if we're over any node
    for (const node of this.nodes) {
      if (this.testNodeBounds(node, position)) {
        // We're over a node, check for ports
        const portHit = this.testNodePorts(node, position);
        if (portHit) {
          foundPort = {
            nodeId: portHit.nodeId,
            portId: portHit.portId,
            type: portHit.type,
          };
        }
        break; // Only check the first node we're over
      }
    }
    
    // Compare with current hovered port for smart filtering
    const prevHovered = this.currentHoveredPort;
    
    if (!foundPort && prevHovered) {
      // Mouse left a port
      this.currentHoveredPort = null;
      logMouse('Mouse left port area', { 
        nodeId: prevHovered.nodeId, 
        portId: prevHovered.portId, 
        position 
      });
      this.onInteraction({
        type: 'port-hover-end',
        nodeId: prevHovered.nodeId,
        portId: prevHovered.portId,
        portType: prevHovered.type,
        position,
      });
    } else if (foundPort && (!prevHovered || 
               prevHovered.nodeId !== foundPort.nodeId || 
               prevHovered.portId !== foundPort.portId)) {
      // Mouse entered a new port
      if (prevHovered) {
        // First send hover-end for previous port
        logMouse('Mouse left port area', { 
          nodeId: prevHovered.nodeId, 
          portId: prevHovered.portId, 
          position 
        });
        this.onInteraction({
          type: 'port-hover-end',
          nodeId: prevHovered.nodeId,
          portId: prevHovered.portId,
          portType: prevHovered.type,
          position,
        });
      }
      
      this.currentHoveredPort = foundPort;
      logMouse('Mouse entered port area', { 
        nodeId: foundPort.nodeId, 
        portId: foundPort.portId, 
        position 
      });
      this.onInteraction({
        type: 'port-hover-start',
        nodeId: foundPort.nodeId,
        portId: foundPort.portId,
        portType: foundPort.type,
        position,
      });
    }
  }

  // === HIT TESTING ===

  private hitTest(position: Point): HitTestResult {
    Logger.time('performance', 'hit-test');
    const startTime = performance.now();
    
    // Test ports first (smaller targets, higher priority)
    for (const node of this.nodes) {
      const portHit = this.testNodePorts(node, position);
      if (portHit) {
        const duration = performance.now() - startTime;
        Logger.timeEnd('performance', 'hit-test');
        
        if (duration > 5) { // Log slow hit tests
          logPerformance('Slow hit test (port)', {
            duration: Math.round(duration * 100) / 100,
            hitType: 'port',
            nodeCount: this.nodes.length
          });
        }
        
        return {
          type: 'port',
          portInfo: portHit,
          position,
        };
      }
    }
    
    // Test nodes
    for (const node of this.nodes) {
      if (this.testNodeBounds(node, position)) {
        const duration = performance.now() - startTime;
        Logger.timeEnd('performance', 'hit-test');
        
        if (duration > 5) { // Log slow hit tests
          logPerformance('Slow hit test (node)', {
            duration: Math.round(duration * 100) / 100,
            hitType: 'node',
            nodeCount: this.nodes.length
          });
        }
        
        return {
          type: 'node',
          nodeId: node.id,
          position,
        };
      }
    }
    
    // Default to canvas
    const duration = performance.now() - startTime;
    Logger.timeEnd('performance', 'hit-test');
    
    if (duration > 5) { // Log slow hit tests
      logPerformance('Slow hit test (canvas)', {
        duration: Math.round(duration * 100) / 100,
        hitType: 'canvas',
        nodeCount: this.nodes.length
      });
    }
    
    return {
      type: 'canvas',
      position,
    };
  }

  private testNodeBounds(node: BaseNode, position: Point): boolean {
    // Convert canvas position back to screen coordinates for DOM hit testing
    const screenPos = this.transform.canvasToScreen(position);
    const canvasRect = this.canvasElement.getBoundingClientRect();
    
    const elements = document.elementsFromPoint(
      screenPos.x + canvasRect.left,
      screenPos.y + canvasRect.top
    );
    
    for (const element of elements) {
      const nodeId = (element as HTMLElement).getAttribute('data-node-id') || 
                    (element.closest('[data-node-id]') as HTMLElement)?.getAttribute('data-node-id');
      if (nodeId === node.id) {
        return true;
      }
    }
    
    return false;
  }

  private testNodePorts(node: BaseNode, position: Point): PortInfo | null {
    // Convert canvas position to screen coordinates for DOM hit testing
    const screenPos = this.transform.canvasToScreen(position);
    const canvasRect = this.canvasElement.getBoundingClientRect();
    
    const elements = document.elementsFromPoint(
      screenPos.x + canvasRect.left,
      screenPos.y + canvasRect.top
    );
    
    // Look for port elements in the hit test results
    for (const element of elements) {
      const portId = (element as HTMLElement).getAttribute('data-port-id');
      const portType = (element as HTMLElement).getAttribute('data-port-type');
      const nodeId = (element as HTMLElement).getAttribute('data-node-id');
      
      if (portId && portType && nodeId === node.id) {
        // Verify this is a valid port type
        if (portType === 'input' || portType === 'output') {
          return {
            nodeId: node.id,
            portId,
            type: portType as 'input' | 'output',
            position,
            bounds: {
              x: position.x - 8,
              y: position.y - 8,
              width: 16,
              height: 16,
            },
          };
        }
      }
    }
    
    return null;
  }


  // === UTILITY METHODS ===

  private updateKeyState(e: MouseEvent): void {
    this.mouseState.keys.ctrl = e.ctrlKey;
    this.mouseState.keys.shift = e.shiftKey;
    this.mouseState.keys.alt = e.altKey;
    this.mouseState.keys.meta = e.metaKey;
  }

  private updateKeyStateFromKeyboard(e: KeyboardEvent): void {
    this.mouseState.keys.ctrl = e.ctrlKey;
    this.mouseState.keys.shift = e.shiftKey;
    this.mouseState.keys.alt = e.altKey;
    this.mouseState.keys.meta = e.metaKey;
  }

}