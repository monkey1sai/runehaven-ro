import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Viewport } from '@babylonjs/core/Maths/math.viewport';
import './continent-combat-numbers.css';

export function createCombatNumbers(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const layer = document.createElement('div');
  layer.className = 'continent-hit-numbers';
  layer.setAttribute('aria-hidden', 'true');
  canvas.after(layer);
  const active: { anchor: Vector3; element: HTMLSpanElement; expires: number }[] = [];
  const identity = Matrix.Identity(), projected = Vector3.Zero();
  let lane = 0;
  signal.addEventListener('abort', () => layer.remove(), { once: true });

  return {
    show(anchor: Vector3, amount: number, kind: 'damage' | 'received' | 'heal') {
      if (amount <= 0 || signal.aborted) return;
      if (active.length >= 4) active.shift()!.element.remove();
      const element = document.createElement('span'), value = document.createElement('b');
      element.hidden = true;
      element.style.marginLeft = [0, -10, 10][lane++ % 3] + 'px';
      value.className = 'hit-' + kind;
      value.textContent = (kind === 'heal' ? '+' : kind === 'received' ? '−' : '') + amount;
      element.append(value);
      layer.append(element);
      active.push({ anchor, element, expires: performance.now() + 720 });
    },
    clear() {
      for (const { element } of active) element.remove();
      active.length = 0;
    },
    update(transform: Matrix, cameraView: Viewport, rect: DOMRect) {
      if (!active.length) return;
      const now = performance.now(), view = cameraView.toGlobal(rect.width, rect.height);
      for (let i = active.length - 1; i >= 0; i--) {
        const { anchor, element, expires } = active[i];
        if (now >= expires) {
          element.remove();
          active.splice(i, 1);
          continue;
        }
        Vector3.ProjectToRef(anchor, identity, transform, view, projected);
        element.hidden = projected.z < 0 || projected.z > 1;
        element.style.transform = 'translate(' + projected.x + 'px,' + projected.y + 'px)';
      }
    },
  };
}
