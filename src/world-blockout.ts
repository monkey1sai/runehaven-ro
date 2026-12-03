import { Camera } from '@babylonjs/core/Cameras/camera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import '@babylonjs/core/Culling/ray';
import { Engine } from '@babylonjs/core/Engines/engine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import layout from './data/world/world-blockout.json';
import { harborAssets } from './data/world/harbor-assets';
import { HarborMovementClock, MOVE_SPEED, type GroundPoint } from './scenes/harbor/movement';
import {
  blockoutClickPath, blockoutLength, blockoutStart, closestBlockoutRoad, walkBlockoutStep,
} from './scenes/harbor/world-blockout-navigation';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const mapView = document.querySelector<HTMLButtonElement>('#map-view')!;
const mapLandmarks = document.querySelector<HTMLElement>('#overview-landmarks')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const keys = new Set<string>();
const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const mapStopIds = ['gate', 'fork', 'dock', 'mine', 'town', 'summit'];

function walkMinutes(branch: 'dock' | 'mine') {
  return Math.round(blockoutLength(branch) / MOVE_SPEED / 60 * 10) / 10;
}

async function start() {
  mapView.disabled = true;
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  const scope = new AbortController();
  const input = { signal: scope.signal };
  let resizeObserver: ResizeObserver | undefined;
  const stop = () => {
    scope.abort();
    resizeObserver?.disconnect();
    engine.dispose();
  };
  window.addEventListener('pagehide', event => { if (!event.persisted) stop(); }, input);

  try {
    if (engine.webGLVersion < 2) throw new Error('WebGL 2 is required');
    const mist = Color3.FromHexString('#bacacc');
    scene.clearColor = new Color4(mist.r, mist.g, mist.b, 1);
    scene.fogColor = mist;
    const sky = new HemisphericLight('Sky', new Vector3(0, 1, 0), scene);
    sky.intensity = 0.85;
    sky.groundColor = Color3.FromHexString('#727971');
    const sun = new DirectionalLight('Sun', new Vector3(0.5, -1, 0.28), scene);
    sun.intensity = 1.4;
    sun.diffuse = Color3.FromHexString('#fff1d7');

    const { minX, maxX, minZ, maxZ } = layout.bounds;
    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;
    const map = new FreeCamera('Map', new Vector3(centerX, 1700, centerZ - 0.1), scene);
    map.setTarget(new Vector3(centerX, 0, centerZ));
    map.maxZ = 3000;
    map.mode = Camera.ORTHOGRAPHIC_CAMERA;
    const trail = new FreeCamera('Trail', Vector3.Zero(), scene);
    trail.maxZ = 700;
    trail.minZ = 0.15;
    trail.fov = 0.84;

    const [world, traveler] = await Promise.all([
      ImportMeshAsync(layout.source.glb, scene),
      ImportMeshAsync(harborAssets.traveler.url, scene),
    ]);
    if (scope.signal.aborted) return;
    function faceWorld(name: string, meshes: AbstractMesh[]) {
      const holder = new TransformNode(name, scene);
      for (const mesh of meshes) if (!mesh.parent) mesh.parent = holder;
      holder.rotation.y = Math.PI;
      return holder;
    }
    faceWorld('Blockout world', world.meshes);
    const player = faceWorld('Traveler', traveler.meshes);
    const marker = world.meshes.find(mesh => mesh.name === 'Study_Walker_Marker');
    if (!marker) throw new Error('The Blender walker marker was not exported');
    marker.setParent(null);
    const clickable = new Set(world.meshes.filter(mesh =>
      mesh.name.startsWith('Road_') || mesh.name.startsWith('Study_Terrain')));

    const movement = new HarborMovementClock();
    let position = { ...blockoutStart };
    let followPath: GroundPoint[] = [];
    let overview = false;
    let lastHud = '';
    let lastHudUpdate = 0;
    const mapStops = layout.landmarks.filter(landmark => mapStopIds.includes(landmark.id)).map(landmark => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-waypoint';
      button.textContent = landmark.label;
      button.addEventListener('click', () => {
        followPath = blockoutClickPath(position, landmark, true);
        showOverview(false);
        canvas.focus({ preventScroll: true });
      }, input);
      mapLandmarks.appendChild(button);
      return { landmark, button };
    });

    function syncCamera() {
      const { height } = closestBlockoutRoad(position);
      player.position.set(position.x, height, position.z);
      const markerPosition = player.position;
      marker!.position.set(markerPosition.x, markerPosition.y, markerPosition.z);
      trail.position.set(position.x, height + 8.2, position.z - 14);
      trail.setTarget(new Vector3(position.x, height + 0.9, position.z + 7.5));
    }

    function showOverview(next: boolean) {
      overview = next;
      scene.activeCamera = next ? map : trail;
      marker!.setEnabled(next);
      scene.fogMode = next ? Scene.FOGMODE_NONE : Scene.FOGMODE_LINEAR;
      scene.fogStart = 70;
      scene.fogEnd = 425;
      mapLandmarks.hidden = !next;
      mapView.textContent = next ? '回到行走視角' : '全路線俯瞰';
      mapView.setAttribute('aria-pressed', String(next));
      lastHudUpdate = 0;
    }

    function resize() {
      engine.resize();
      const aspect = Math.max(0.1, canvas.clientWidth / Math.max(1, canvas.clientHeight));
      const halfHeight = Math.max((maxZ - minZ) * 0.53, (maxX - minX) * 0.55 / aspect);
      map.orthoTop = halfHeight;
      map.orthoBottom = -halfHeight;
      map.orthoLeft = -halfHeight * aspect;
      map.orthoRight = halfHeight * aspect;
      for (const { landmark, button } of mapStops) {
        button.style.left = 50 + (landmark.x - centerX) / (halfHeight * aspect * 2) * 100 + '%';
        button.style.top = 50 - (landmark.z - centerZ) / (halfHeight * 2) * 100 + '%';
      }
    }
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();
    syncCamera();
    showOverview(false);
    mapView.disabled = false;

    function clearKeys() {
      keys.clear();
      movement.reset();
    }

    mapView.addEventListener('click', () => {
      showOverview(!overview);
      canvas.focus({ preventScroll: true });
    }, input);
    canvas.addEventListener('click', event => {
      const rect = canvas.getBoundingClientRect();
      const result = scene.pick(event.clientX - rect.left, event.clientY - rect.top, mesh => clickable.has(mesh));
      if (!result?.pickedPoint) return;
      const path = blockoutClickPath(position, result.pickedPoint, overview);
      if (!path.length) return;
      followPath = path;
      if (overview) showOverview(false);
      canvas.focus({ preventScroll: true });
    }, input);
    window.addEventListener('keydown', event => {
      if (!moveKeys.includes(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.activeElement !== canvas && document.activeElement !== document.body) return;
      event.preventDefault();
      followPath = [];
      keys.add(event.code);
    }, input);
    window.addEventListener('keyup', event => { keys.delete(event.code); }, input);
    window.addEventListener('blur', clearKeys, input);
    canvas.addEventListener('blur', clearKeys, input);
    document.addEventListener('visibilitychange', clearKeys, input);

    function walk(seconds: number) {
      const next = walkBlockoutStep(position, followPath, {
        x: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
        z: Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      }, seconds);
      const movedX = next.x - position.x;
      const movedZ = next.z - position.z;
      if (Math.hypot(movedX, movedZ) <= 0.00001) return;
      player.rotation.y = Math.atan2(movedX, movedZ);
      position = next;
    }

    engine.runRenderLoop(() => {
      if (document.hidden) return;
      const now = performance.now();
      movement.advance(now, walk);
      syncCamera();
      if (now - lastHudUpdate > 200) {
        lastHudUpdate = now;
        const nearby = layout.landmarks.reduce<(typeof layout.landmarks)[number] | undefined>((closest, landmark) => {
          const gap = Math.hypot(landmark.x - position.x, landmark.z - position.z);
          if (gap > landmark.radius) return closest;
          if (closest && Math.hypot(closest.x - position.x, closest.z - position.z) <= gap) return closest;
          return landmark;
        }, undefined);
        const text = overview
          ? `暫定徒步　舊船塢 ${walkMinutes('dock')} 分鐘　·　迴音礦道 ${walkMinutes('mine')} 分鐘`
          : [nearby?.label, followPath.length ? '沿道路前進' : undefined].filter(Boolean).join(' · ') || '沿途探索';
        if (text !== lastHud) status.value = lastHud = text;
      }
      scene.render();
    });
  } catch (error) {
    stop();
    throw error;
  }
}

start().catch(error => {
  console.error(error);
  status.value = '地圖載入失敗，請確認瀏覽器啟用 WebGL 2 後重新載入。';
});
