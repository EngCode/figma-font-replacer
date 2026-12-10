import { useRef } from 'react';

export interface ResizeHandleProps {
  onResize: (width: number, height: number, final: boolean) => void;
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Figma plugin windows are not resizable natively. This bottom-right grip sends
 * width/height back to the plugin, which calls `figma.ui.resize`.
 */
export function ResizeHandle({
  onResize,
  minWidth = 360,
  minHeight = 320,
  maxWidth = 1400,
  maxHeight = 1000,
}: ResizeHandleProps): JSX.Element {
  const dragging = useRef(false);
  const frame = useRef<number | null>(null);
  const lastSize = useRef<{ width: number; height: number } | null>(null);

  const send = (width: number, height: number, final: boolean): void => {
    onResize(width, height, final);
  };

  const flush = (final: boolean): void => {
    if (frame.current !== null) {
      window.cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    const size = lastSize.current;
    if (size) send(size.width, size.height, final);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    event.preventDefault();
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    lastSize.current = { width: window.innerWidth, height: window.innerHeight };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) return;
    lastSize.current = {
      width: clamp(event.clientX + 4, minWidth, maxWidth),
      height: clamp(event.clientY + 4, minHeight, maxHeight),
    };
    if (frame.current !== null) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      const size = lastSize.current;
      if (size) send(size.width, size.height, false);
    });
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) return;
    dragging.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    flush(true);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const step = event.shiftKey ? 64 : 16;
    let width = window.innerWidth;
    let height = window.innerHeight;
    if (event.key === 'ArrowRight') width += step;
    else if (event.key === 'ArrowLeft') width -= step;
    else if (event.key === 'ArrowDown') height += step;
    else if (event.key === 'ArrowUp') height -= step;
    else return;
    event.preventDefault();
    send(clamp(width, minWidth, maxWidth), clamp(height, minHeight, maxHeight), true);
  };

  return (
    <div
      className="resizeHandle"
      role="separator"
      aria-label="Resize Font Swap window"
      aria-orientation="horizontal"
      tabIndex={0}
      title="Drag to resize"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
        <path
          d="M11 1 1 11M11 5 5 11M11 9 9 11"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
