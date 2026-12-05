type Point = { x: number; y: number };

interface TouchActions {
  orbit(deltaX: number): void;
  zoom(factor: number): void;
  tap(x: number, y: number): void;
}

const dragThreshold = 8;
const minPinchDistance = 12;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function createContinentTouch(actions: TouchActions) {
  const pointers = new Map<number, Point>();
  let start: Point | undefined;
  let mode: 'tap' | 'orbit' | 'pinch' = 'tap';

  return {
    start(id: number, x: number, y: number) {
      if (pointers.has(id) || pointers.size === 2) return false;
      const point = { x, y };
      pointers.set(id, point);
      if (pointers.size === 1) {
        start = point;
        mode = 'tap';
      } else {
        mode = 'pinch';
      }
      return true;
    },
    move(id: number, x: number, y: number) {
      const last = pointers.get(id);
      if (!last) return;
      const point = { x, y };
      pointers.set(id, point);
      if (mode === 'pinch') {
        const other = [...pointers.entries()].find(([key]) => key !== id)?.[1];
        if (!other) return;
        const before = distance(last, other);
        const after = distance(point, other);
        if (before >= minPinchDistance && after >= minPinchDistance) actions.zoom(before / after);
        return;
      }
      if (mode === 'tap' && start) {
        if (distance(start, point) < dragThreshold) return;
        mode = 'orbit';
        actions.orbit(x - start.x);
        return;
      }
      actions.orbit(x - last.x);
    },
    finish(id: number, x: number, y: number, allowTap: boolean) {
      if (!pointers.delete(id)) return;
      if (allowTap && mode === 'tap' && start && distance(start, { x, y }) < dragThreshold) {
        actions.tap(x, y);
      }
      if (pointers.size) mode = 'orbit';
    },
    reset() {
      const ids = [...pointers.keys()];
      pointers.clear();
      start = undefined;
      mode = 'tap';
      return ids;
    },
    dragging: () => pointers.size > 0 && mode !== 'tap',
  };
}
