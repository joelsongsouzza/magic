import { useCallback, useEffect, useRef, useState } from "react";

import { dropIndexAt } from "./dropIndex";

/** Pixels the pointer must travel before a press becomes a drag (so plain clicks still click). */
const DRAG_THRESHOLD = 6;

export interface DragState {
  keys: string[];
  x: number;
  y: number;
  /** Column and position the card would land at right now; null over no column. */
  over: { categoryId: string; index: number } | null;
}

interface Options {
  /** Cards being dragged when a drag starts from `key` (the whole selection when `key` is part of it). */
  keysFor: (key: string) => string[];
  onDrop: (keys: string[], categoryId: string, index: number) => void;
}

/**
 * Pointer-based drag and drop for the category board, for mouse, pen and touch alike (no extra dependency).
 * Columns are marked `data-drop-category="<id>"` and their tiles `data-tile-key="<key>"`. Mouse and pen drag from
 * anywhere on a tile; touch drags only from an element marked `data-drag-handle`, so a finger can still scroll.
 */
export function useBoardDrag({ keysFor, onDrop }: Options) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const pending = useRef<{ key: string; x: number; y: number; id: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClick = useRef(false);
  const optionsRef = useRef({ keysFor, onDrop });
  optionsRef.current = { keysFor, onDrop };

  const overAt = (x: number, y: number, keys: string[]): DragState["over"] => {
    const column = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop-category]");
    if (!column) return null;
    const tiles = [...column.querySelectorAll<HTMLElement>("[data-tile-key]")]
      .filter((el) => !keys.includes(el.dataset.tileKey ?? ""))
      .map((el) => el.getBoundingClientRect());
    return { categoryId: column.dataset.dropCategory ?? "", index: dropIndexAt(tiles, y) };
  };

  const finish = useCallback((commit: boolean) => {
    const current = dragRef.current;
    pending.current = null;
    dragRef.current = null;
    setDrag(null);
    if (commit && current?.over) optionsRef.current.onDrop(current.keys, current.over.categoryId, current.over.index);
  }, []);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const start = pending.current;
      if (!start || event.pointerId !== start.id) return;
      if (!dragRef.current) {
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_THRESHOLD) return;
        suppressClick.current = true;
        dragRef.current = { keys: optionsRef.current.keysFor(start.key), x: event.clientX, y: event.clientY, over: null };
      }
      const keys = dragRef.current.keys;
      dragRef.current = { keys, x: event.clientX, y: event.clientY, over: overAt(event.clientX, event.clientY, keys) };
      setDrag(dragRef.current);
    };
    const up = (event: PointerEvent) => {
      if (!pending.current || event.pointerId !== pending.current.id) return;
      finish(dragRef.current !== null);
      // The click that follows a drag must not open the card.
      setTimeout(() => (suppressClick.current = false), 0);
    };
    const cancel = () => finish(false);
    const escape = (event: KeyboardEvent) => event.key === "Escape" && dragRef.current && finish(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape);
    };
  }, [finish]);

  /** Props for a draggable tile. */
  const tileProps = (key: string) => ({
    "data-tile-key": key,
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      if (event.pointerType === "touch" && !(event.target as HTMLElement).closest("[data-drag-handle]")) return;
      if ((event.target as HTMLElement).closest("button:not([data-drag-handle]), select, input, a")) return;
      pending.current = { key, x: event.clientX, y: event.clientY, id: event.pointerId };
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (suppressClick.current) {
        event.stopPropagation();
        event.preventDefault();
      }
    },
  });

  return { drag, tileProps };
}
