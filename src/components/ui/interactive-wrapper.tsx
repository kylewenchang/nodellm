import React from 'react';

interface InteractiveWrapperProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Wrapper component that prevents mouse and keyboard events from bubbling up
 * to the canvas controller, allowing interactive elements to work inside nodes
 */
export function InteractiveWrapper({ children, className = '' }: InteractiveWrapperProps) {
  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Ensure any clicked input gets focus
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
      target.focus();
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Only stop propagation for specific keys that might interfere with canvas
    if (['Delete', 'Backspace', 'Escape'].includes(e.key)) {
      e.stopPropagation();
    }
    // Let other keys through (typing, etc.)
  };

  return (
    <div
      className={className}
      data-interactive-zone="true"
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>
  );
}