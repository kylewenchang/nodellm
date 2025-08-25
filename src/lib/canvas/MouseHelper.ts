// MouseHelper - Lightweight event translator for the hybrid architecture
// Converts raw mouse events to clean Interaction objects

import { logMouse, logPerformance, logState, Logger } from '../settings';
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

  // Port hover tracking - moved to CanvasController
  // Remove currentHoveredPort - CanvasController now manages this state
  
  // Track what was initially clicked to prevent duplicate operations
  private initialClickType: 'node' | 'port' | 'canvas' | 'connection' | null = null;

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

  // Store bound methods for proper cleanup
  private boundHandlers = {
    mouseDown: this.handleMouseDown.bind(this),
    mouseUp: this.handleMouseUp.bind(this),
    keyDown: this.handleKeyDown.bind(this),
    keyUp: this.handleKeyUp.bind(this),
    wheel: this.handleWheel.bind(this),
    contextMenu: this.handleContextMenu.bind(this),
    mouseEnter: this.handleMouseEnter.bind(this),
    mouseLeave: this.handleMouseLeave.bind(this)
  };

  private bindEvents(): void {
    // Mouse events
    this.canvasElement.addEventListener('mousedown', this.boundHandlers.mouseDown);
    document.addEventListener('mousemove', this.scheduleMouseMove);
    document.addEventListener('mouseup', this.boundHandlers.mouseUp);
    
    // Keyboard events for modifier keys
    document.addEventListener('keydown', this.boundHandlers.keyDown);
    document.addEventListener('keyup', this.boundHandlers.keyUp);
    
    // Wheel events for zooming
    this.canvasElement.addEventListener('wheel', this.boundHandlers.wheel, { passive: false });
    
    // Context menu prevention
    this.canvasElement.addEventListener('contextmenu', this.boundHandlers.contextMenu);
    
    // Focus management
    this.canvasElement.addEventListener('mouseenter', this.boundHandlers.mouseEnter);
    this.canvasElement.addEventListener('mouseleave', this.boundHandlers.mouseLeave);
  }

  private unbindEvents(): void {
    this.canvasElement.removeEventListener('mousedown', this.boundHandlers.mouseDown);
    document.removeEventListener('mousemove', this.scheduleMouseMove);
    document.removeEventListener('mouseup', this.boundHandlers.mouseUp);
    document.removeEventListener('keydown', this.boundHandlers.keyDown);
    document.removeEventListener('keyup', this.boundHandlers.keyUp);
    this.canvasElement.removeEventListener('wheel', this.boundHandlers.wheel);
    this.canvasElement.removeEventListener('contextmenu', this.boundHandlers.contextMenu);
    this.canvasElement.removeEventListener('mouseenter', this.boundHandlers.mouseEnter);
    this.canvasElement.removeEventListener('mouseleave', this.boundHandlers.mouseLeave);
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
        // Node selection now happens on mouse up to distinguish between clicks and drags
        // This just prevents the default action and marks the initial click type
        break;

      case 'connection':
        e.preventDefault();
        this.onInteraction({
          type: 'connection-click',
          connectionId: hitResult.connectionId!,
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
    
    // Exit early if mouse is not down - no idle detection (CSS handles hover)
    if (!this.mouseState.isDown) {
      return;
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
      // Context-aware detection - only run expensive operations when needed
      switch (this.mouseState.dragType) {
        case 'port':
          // Only do hit testing during connection dragging
          const currentHit = this.hitTest(canvasPos);
          this.onInteraction({
            type: 'connection-drag-move',
            currentPosition: canvasPos,
            currentHit, // Let CanvasController interpret what this means
          });
          break;

        case 'node':
          // Node dragging - no hit testing needed, just position updates
          const delta = pointUtils.subtract(canvasPos, this.mouseState.startPosition);
          this.onInteraction({
            type: 'node-drag-move',
            nodeIds: [this.mouseState.dragNodeId!],
            delta,
            currentPosition: canvasPos,
          });
          break;

        case 'canvas':
          // Canvas operations - no hit testing needed
          if (this.mouseState.button === 0) { // Left drag - selection box
            this.onInteraction({
              type: 'selection-box-update',
              startPosition: this.mouseState.startPosition,
              currentPosition: canvasPos,
              additive: this.mouseState.keys.ctrl || this.mouseState.keys.meta,
            });
          } else if (this.mouseState.button === 1) { // Middle drag - pan
            const moveDelta = pointUtils.subtract(canvasPos, previousPos);
            this.onInteraction({
              type: 'canvas-drag-move',
              delta: moveDelta,
            });
          }
          break;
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

    // Handle port connections first - they complete regardless of isDragging state
    if (this.initialClickType === 'port' && this.mouseState.startPosition) {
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
    } else if (this.mouseState.isDragging && this.mouseState.startPosition) {
      // Handle other drag operations that require threshold-based dragging
      if (this.mouseState.dragType === 'node' && this.mouseState.dragNodeId) {
        this.onInteraction({
          type: 'node-drag-end',
          nodeIds: [this.mouseState.dragNodeId],
          finalPosition: canvasPos,
        });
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
            additive: this.mouseState.keys.ctrl || this.mouseState.keys.meta,
          });
        } else if (this.mouseState.button === 1) { // Middle drag end - pan
          this.onInteraction({
            type: 'canvas-drag-end',
            finalPosition: canvasPos,
          });
        }
      }
    } else if (!this.mouseState.isDragging && this.initialClickType !== 'port') {
      // Simple click without drag (excluding port clicks which are handled above)
      const hitResult = this.hitTest(canvasPos);
      if (hitResult.type === 'node') {
        // Node was clicked without dragging - this should trigger selection
        this.onInteraction({
          type: 'node-click',
          nodeId: hitResult.nodeId!,
          position: canvasPos,
          additive: this.mouseState.keys.ctrl || this.mouseState.keys.meta,
        });
      } else if (hitResult.type === 'canvas') {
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
    const oldCtrlMeta = this.mouseState.keys.ctrl || this.mouseState.keys.meta;
    this.updateKeyStateFromKeyboard(e);
    const newCtrlMeta = this.mouseState.keys.ctrl || this.mouseState.keys.meta;
    
    // If Ctrl/Cmd state changed during active selection box, update preview immediately
    if (oldCtrlMeta !== newCtrlMeta && this.mouseState.isDragging && this.mouseState.dragType === 'canvas' && this.mouseState.startPosition && this.mouseState.currentPosition) {
      this.onInteraction({
        type: 'selection-box-update',
        startPosition: this.mouseState.startPosition,
        currentPosition: this.mouseState.currentPosition,
        additive: newCtrlMeta,
      });
    }
    
    // Handle special keys
    switch (e.key) {
      case 'Delete':
      case 'Backspace':
        // Only handle delete/backspace if not typing in an input field
        if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
          e.preventDefault();
          this.onInteraction({
            type: 'key-delete',
            selectedNodes: [], // Controller will provide the actual selected nodes
            selectedConnections: [], // Controller will provide the actual selected connections
          });
        }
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
          // Only handle select-all if not typing in an input field
          if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
            e.preventDefault();
            this.onInteraction({
              type: 'key-select-all',
            });
          }
        }
        break;
        
      case 'c':
      case 'C':
        if (e.ctrlKey || e.metaKey) {
          // Only handle copy if not typing in an input field
          if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
            e.preventDefault();
            this.onInteraction({
              type: 'key-copy',
              selectedNodes: [], // Controller will provide the actual selected nodes
            });
          }
        }
        break;
        
      case 'v':
      case 'V':
        if (e.ctrlKey || e.metaKey) {
          // Only handle paste if not typing in an input field
          if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
            e.preventDefault();
            // Get current mouse position or use center of canvas as paste location
            const pastePosition = this.mouseState.currentPosition || { x: 400, y: 300 };
            this.onInteraction({
              type: 'key-paste',
              position: pastePosition,
            });
          }
        }
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const oldCtrlMeta = this.mouseState.keys.ctrl || this.mouseState.keys.meta;
    this.updateKeyStateFromKeyboard(e);
    const newCtrlMeta = this.mouseState.keys.ctrl || this.mouseState.keys.meta;
    
    // If Ctrl/Cmd state changed during active selection box, update preview immediately
    if (oldCtrlMeta !== newCtrlMeta && this.mouseState.isDragging && this.mouseState.dragType === 'canvas' && this.mouseState.startPosition && this.mouseState.currentPosition) {
      this.onInteraction({
        type: 'selection-box-update',
        startPosition: this.mouseState.startPosition,
        currentPosition: this.mouseState.currentPosition,
        additive: newCtrlMeta,
      });
    }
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
    // No hover state to clear - CSS handles hover effects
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

  // === HIT TESTING ===
  // Port hover detection removed - CSS handles hover effects
  // Hit testing only used during active interactions (clicks, connection dragging)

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
    
    // Test connections (before nodes, so connections can be selected even if overlapping nodes)
    const connectionHit = this.testConnections(position);
    if (connectionHit) {
      const duration = performance.now() - startTime;
      Logger.timeEnd('performance', 'hit-test');
      
      if (duration > 5) { // Log slow hit tests
        logPerformance('Slow hit test (connection)', {
          duration: Math.round(duration * 100) / 100,
          hitType: 'connection',
          nodeCount: this.nodes.length
        });
      }
      
      return {
        type: 'connection',
        connectionId: connectionHit,
        position,
      };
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

  private testConnections(position: Point): string | null {
    // Convert canvas position to screen coordinates for DOM hit testing
    const screenPos = this.transform.canvasToScreen(position);
    const canvasRect = this.canvasElement.getBoundingClientRect();
    
    const elements = document.elementsFromPoint(
      screenPos.x + canvasRect.left,
      screenPos.y + canvasRect.top
    );
    
    // Look for connection elements in the hit test results
    for (const element of elements) {
      const connectionId = (element as HTMLElement).getAttribute('data-connection-id');
      
      if (connectionId) {
        return connectionId;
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