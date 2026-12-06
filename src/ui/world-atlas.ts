import type { GroundPoint } from '../scenes/harbor/movement';

export interface AtlasRegion {
  id: string;
  label: string;
  anchor: string;
  level: string;
  color: string;
  polygon: number[][];
}

type AtlasBounds = { minX: number; maxX: number; minZ: number; maxZ: number };

/** North-up, local crop of the same roads and regions as the world atlas. */
export function createFieldMinimap(canvas: HTMLCanvasElement, bounds: AtlasBounds,
  regions: AtlasRegion[], sections: number[][][], landmarks: readonly GroundPoint[],
  terrain: { rows: number; columns: number; step: number; cells: string[]; heights: number[];
    waterLevel: number; harborTide: { bounds: number[]; level: number } }, buildings: readonly AtlasBounds[]) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1536;
  const source = sheet.getContext('2d');
  const context = canvas.getContext('2d');
  if (!source || !context) return () => {};
  const project = atlasProjection(bounds, sheet.width, sheet.height);
  const relief = document.createElement('canvas');
  relief.width = terrain.columns;
  relief.height = terrain.rows;
  const reliefContext = relief.getContext('2d')!;
  const pixels = reliefContext.createImageData(relief.width, relief.height);
  const [west, south, east, north] = terrain.harborTide.bounds;
  const stride = terrain.columns + 1;
  for (let row = 0; row < terrain.rows; row++) {
    for (let col = 0; col < terrain.columns; col++) {
      const index = row * stride + col;
      const height = (terrain.heights[index] + terrain.heights[index + 1] +
        terrain.heights[index + stride] + terrain.heights[index + stride + 1]) / 4;
      const x = bounds.minX + (col + 0.5) * terrain.step, z = bounds.minZ + (row + 0.5) * terrain.step;
      const tide = x >= west && x <= east && z >= south && z <= north ? terrain.harborTide.level : terrain.waterLevel;
      const wet = terrain.cells[row][col] === '0' || height <= tide;
      const slope = terrain.heights[index + 1] - terrain.heights[index + stride];
      const contour = Math.floor(height / 8) !== Math.floor(terrain.heights[index] / 8);
      const color = wet ? [52, 109, 116, 235] : slope > 0 ? [255, 242, 194, Math.min(88, 5 + slope * 3)] :
        [68, 52, 33, contour ? 95 : Math.min(82, 5 - slope * 4)];
      pixels.data.set(color, 4 * ((terrain.rows - row - 1) * terrain.columns + col));
    }
  }
  reliefContext.putImageData(pixels, 0, 0);
  paintAtlas(source, sheet.width, sheet.height, 1, project, regions, sections, () => {
    const nw = project({ x: bounds.minX, z: bounds.maxZ }), se = project({ x: bounds.maxX, z: bounds.minZ });
    source.drawImage(relief, nw.x, nw.y, se.x - nw.x, se.y - nw.y);
    source.fillStyle = '#725039';
    source.strokeStyle = '#e3c798';
    source.lineWidth = 0.7;
    for (const box of buildings) {
      const a = project({ x: box.minX, z: box.maxZ }), b = project({ x: box.maxX, z: box.minZ });
      if (b.x - a.x < 1 || b.y - a.y < 1) continue;
      source.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      source.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
  });
  const markerScale = project({ x: 1, z: 0 }).x - project({ x: 0, z: 0 }).x;
  for (const landmark of landmarks) {
    const { x, y } = project(landmark);
    source.fillStyle = '#ffcf74';
    source.strokeStyle = '#463323';
    source.beginPath();
    source.arc(x, y, 3, 0, 2 * Math.PI);
    source.fill();
    source.stroke();
  }
  const width = canvas.width, height = canvas.height;
  const span = 145 * markerScale;
  const depth = span * height / width;
  let lastX = Infinity, lastY = Infinity, lastYaw = Infinity;
  return (position: GroundPoint, yaw: number) => {
    const { x, y } = project(position);
    if (Math.abs(x - lastX) + Math.abs(y - lastY) < 0.25 && Math.abs(yaw - lastYaw) < 0.02) return;
    lastX = x; lastY = y; lastYaw = yaw;
    context.fillStyle = '#243e43';
    context.fillRect(0, 0, width, height);
    context.drawImage(sheet, x - span / 2, y - depth / 2, span, depth, 0, 0, width, height);
    context.save();
    context.translate(width / 2, height / 2);
    context.rotate(yaw);
    context.beginPath();
    context.moveTo(0, -9);
    context.lineTo(6, 7);
    context.lineTo(0, 4);
    context.lineTo(-6, 7);
    context.closePath();
    context.fillStyle = '#fff6ce';
    context.lineWidth = 2.5;
    context.strokeStyle = '#453422';
    context.stroke();
    context.fill();
    context.restore();
  };
}

function containsPoint(polygon: number[][], point: GroundPoint) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [x, z] = polygon[i];
    const [previousX, previousZ] = polygon[j];
    if ((z > point.z) !== (previousZ > point.z) &&
        point.x < x + (previousX - x) * (point.z - z) / (previousZ - z)) inside = !inside;
  }
  return inside;
}

export function regionAt(regions: AtlasRegion[], point: GroundPoint) {
  return regions.find(({ polygon }) => containsPoint(polygon, point));
}

export function atlasProjection(bounds: AtlasBounds, width: number, height: number) {
  const scale = Math.min((width - 20) / (bounds.maxX - bounds.minX), (height - 42) / (bounds.maxZ - bounds.minZ));
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  return ({ x, z }: GroundPoint) => ({ x: width / 2 + (x - centerX) * scale, y: height / 2 - (z - centerZ) * scale });
}

export function paintAtlas(
  context: CanvasRenderingContext2D, width: number, height: number, dpr: number,
  project: ReturnType<typeof atlasProjection>, regions: AtlasRegion[], sections: number[][][],
  drawTerrain?: () => void,
) {
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sea = context.createLinearGradient(0, 0, width, height);
  sea.addColorStop(0, '#204e59');
  sea.addColorStop(1, '#122e3b');
  context.fillStyle = sea;
  context.fillRect(0, 0, width, height);
  context.beginPath();
  for (let y = 26; y < height; y += 27) {
    for (let x = 16 + (y % 2) * 16; x < width; x += 33) {
      context.moveTo(x, y);
      context.quadraticCurveTo(x + 5, y - 3, x + 10, y);
    }
  }
  context.strokeStyle = '#a0c8cd21';
  context.lineWidth = 1;
  context.stroke();

  function trace(points: number[][]) {
    context.beginPath();
    for (const [i, [x, z]] of points.entries()) {
      const point = project({ x, z });
      if (i === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    }
  }

  for (const region of regions) {
    trace(region.polygon);
    context.closePath();
    context.fillStyle = region.color;
    context.fill();
    context.lineJoin = 'round';
    context.lineWidth = 1.5;
    context.strokeStyle = '#e2e4ba65';
    context.stroke();

    if (region.anchor === 'lumber' || region.anchor === 'watch') {
      const density = region.anchor === 'watch' ? 150 : 105;
      const west = Math.min(...region.polygon.map(([x]) => x));
      const east = Math.max(...region.polygon.map(([x]) => x));
      const south = Math.min(...region.polygon.map(([, z]) => z));
      const north = Math.max(...region.polygon.map(([, z]) => z));
      context.fillStyle = region.anchor === 'watch' ? '#30475c88' : '#102f2779';
      for (let z = south + 45; z < north - 30; z += density) {
        for (let x = west + 45 + (z % 3) * 13; x < east - 30; x += density) {
          const point = { x, z };
          if (!containsPoint(region.polygon, point)) continue;
          const marker = project(point);
          const size = region.anchor === 'watch' ? 9 : 5;
          context.beginPath();
          context.moveTo(marker.x - size, marker.y + size / 2);
          context.lineTo(marker.x, marker.y - size);
          context.lineTo(marker.x + size, marker.y + size / 2);
          context.fill();
        }
      }
    }
  }

  drawTerrain?.();
  context.lineCap = 'round';
  for (const section of sections) {
    trace(section);
    context.lineWidth = 4;
    context.strokeStyle = '#28302776';
    context.stroke();
    context.lineWidth = 2;
    context.strokeStyle = '#f6dfaa';
    context.setLineDash([5, 5]);
    context.stroke();
    context.setLineDash([]);
  }
}
