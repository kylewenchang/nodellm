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
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
  };

  const handleKeyUp = (e: React.KeyboardEvent) => {
    e.stopPropagation();
  };

  const handleFocus = (e: React.FocusEvent) => {
    e.stopPropagation();
  };

  const handleBlur = (e: React.FocusEvent) => {
    e.stopPropagation();
  };

  const handleInput = (e: React.FormEvent) => {
    e.stopPropagation();
  };

  const handleChange = (e: React.ChangeEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      className={className}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onInput={handleInput}
      onChange={handleChange}
    >
      {children}
    </div>
  );
}