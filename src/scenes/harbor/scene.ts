import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import '@babylonjs/core/Culling/ray';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Rendering/outlineRenderer';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { soundEngine } from '../../audio/roSoundEngine';
import { harborAssets } from '../../data/world/harbor-assets';
import { HarborMovementClock, MOVE_SPEED, moveOnGround, reachableGround, type GroundPoint } from './movement';

type HarborState = { mode: 'loading' | 'ready' | 'selected' | 'moving' | 'error'; message?: string };

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const CLICKABLE_SOLIDS = ['Quay_Stonework', 'Gate_Lanterns', 'Quay_Supplies'];

export async function startHarbor(
  canvas: HTMLCanvasElement,
  onState: (state: HarborState) => void,
): Promise<() => void> {
  onState({ mode: 'loading' });
  const listeners = new AbortController();
  let engine: Engine | undefined;
  let observer: ResizeObserver | undefined;
  const dispose = () => {
    listeners.abort();
    observer?.disconnect();
    engine?.dispose();
    engine = undefined;
  };

  try {
    const renderer = engine = new Engine(canvas, true);
    if (renderer.webGLVersion < 2) throw new Error('WebGL 2');
    const scene = new Scene(renderer);
    scene.skipPointerMovePicking = true;
    scene.clearColor = new Color4(0.21, 0.34, 0.39, 1);
    scene.imageProcessingConfiguration.contrast = 1.14;

    const camera = new FreeCamera('harbor camera', new Vector3(0, 6.4, -10.3), scene);
    camera.setTarget(new Vector3(0, 0.85, 0.6));
    camera.minZ = 0.15;
    camera.maxZ = 80;
    scene.activeCamera = camera;

    const skylight = new HemisphericLight('harbor sky', new Vector3(0.12, 1, -0.08), scene);
    skylight.diffuse = new Color3(0.85, 0.94, 1);
    skylight.groundColor = new Color3(0.33, 0.28, 0.23);
    skylight.intensity = 1.28;

    const sun = new DirectionalLight('harbor sun', new Vector3(0.45, -1, 0.62), scene);
    sun.position = new Vector3(-5.4, 12, -7.44);
    sun.diffuse = new Color3(1, 0.89, 0.72);
    sun.intensity = 2.1;
    const shadows = new ShadowGenerator(1024, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.bias = 0.0005;
    shadows.normalBias = 0.025;
    shadows.setDarkness(0.23);
    const shadowMap = shadows.getShadowMap();
    if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;

    const resize = () => {
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      camera.fov = Math.min(1.6, Math.max(0.68, 2 * Math.atan(0.63 / Math.max(0.1, aspect))));
      renderer.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.resize();
    };
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const [stage, dummy, traveler] = await Promise.allSettled([
      ImportMeshAsync(harborAssets.stage.url, scene),
      ImportMeshAsync(harborAssets.dummy.url, scene),
      ImportMeshAsync(harborAssets.traveler.url, scene),
    ]);
    if (stage.status === 'rejected') throw stage.reason;
    if (dummy.status === 'rejected') throw dummy.reason;
    if (traveler.status === 'rejected') throw traveler.reason;

    const attachModel = (name: string, meshes: AbstractMesh[]) => {
      const model = new TransformNode(name, scene);
      for (const mesh of meshes) {
        if (!mesh.parent) mesh.parent = model;
      }
      return model;
    };
    const ground = new Set(stage.value.meshes.filter(mesh => mesh.name.startsWith('Ground')));
    const walkTargets = new Set(stage.value.meshes.filter(mesh =>
      ground.has(mesh) || CLICKABLE_SOLIDS.some(name => mesh.name.startsWith(name)),
    ));
    const targets = new Set(dummy.value.meshes.filter(mesh => mesh.getTotalVertices() > 0));
    const cloth = dummy.value.meshes.filter(mesh => mesh.name.startsWith('SM_Cloth_Target') && mesh.getTotalVertices() > 0);
    if (!ground.size || !targets.size) throw new Error('Harbor model has no pickable ground or training dummy');
    const outline = cloth.length ? cloth : targets;
    for (const mesh of outline) {
      mesh.outlineColor = new Color3(1, 0.74, 0.25);
      mesh.outlineWidth = 0.032;
    }
    for (const mesh of stage.value.meshes) {
      mesh.receiveShadows = true;
      if (mesh.getTotalVertices() && !ground.has(mesh) && !mesh.name.startsWith('Harbor_Water')) {
        shadows.addShadowCaster(mesh, false);
      }
    }
    const courtyard = attachModel('harbor courtyard', stage.value.meshes);
    const trainingDummy = attachModel('training dummy', dummy.value.meshes);
    const player = attachModel('traveler player', traveler.value.meshes);
    // Face the Blender-authored viewer sides toward the courtyard camera.
    courtyard.rotation.y = Math.PI;
    trainingDummy.rotation.y = Math.PI;
    player.position.set(2.5, 0, -2);
    player.rotation.y = Math.PI + 0.45;
    for (const mesh of [...dummy.value.meshes, ...traveler.value.meshes]) {
      if (mesh.getTotalVertices()) shadows.addShadowCaster(mesh, false);
    }

    let selected = false;
    let reaction = 0;
    let destination: GroundPoint | undefined;
    let stride = 0;
    let mode: HarborState['mode'] = 'loading';
    let contextLost = false;
    let shadowDirty = false;
    let walking = false;
    const clock = new HarborMovementClock();
    const keys = new Set<string>();
    const setMode = (next: HarborState['mode'], message?: string) => {
      if (mode === next) return;
      mode = next;
      onState(message ? { mode, message } : { mode });
    };
    const select = (value: boolean) => {
      selected = value;
      for (const mesh of outline) mesh.renderOutline = value;
    };
    const resetInput = () => {
      keys.clear();
      clock.reset();
      walking = false;
    };
    const updateMotion = () => {
      if (contextLost || document.hidden) return;
      clock.advance(performance.now(), stepMotion);
      setMode(walking ? 'moving' : selected ? 'selected' : 'ready');
    };
    const input = { signal: listeners.signal };
    canvas.addEventListener('click', event => {
      const rect = canvas.getBoundingClientRect();
      const pick = scene.pick(event.clientX - rect.left, event.clientY - rect.top, mesh => targets.has(mesh) || walkTargets.has(mesh));
      if (!pick?.pickedMesh || !pick.pickedPoint) return;
      canvas.focus({ preventScroll: true });
      updateMotion();
      if (targets.has(pick.pickedMesh)) {
        destination = undefined;
        select(true);
        reaction = 0.46;
        setMode('selected');
        soundEngine.playUiClick();
        return;
      }
      select(false);
      destination = reachableGround(pick.pickedPoint, player.position);
    }, input);

    window.addEventListener('keydown', event => {
      const focus = document.activeElement;
      if (focus !== canvas && focus !== document.body) return;
      if (!MOVE_KEYS.has(event.code) || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      updateMotion();
      keys.add(event.code);
      destination = undefined;
      select(false);
    }, input);
    window.addEventListener('keyup', event => {
      if (keys.has(event.code)) updateMotion();
      keys.delete(event.code);
    }, input);
    window.addEventListener('blur', resetInput, input);
    canvas.addEventListener('blur', resetInput, input);
    document.addEventListener('visibilitychange', resetInput, input);

    renderer.onContextLostObservable.add(() => {
      contextLost = true;
      resetInput();
      setMode('error', 'WebGL 2 context lost');
    });
    renderer.onContextRestoredObservable.add(() => {
      contextLost = false;
      shadowDirty = true;
    });

    function stepMotion(step: number) {
      const position = player.position;
      const dx = destination ? destination.x - position.x : Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      const dz = destination ? destination.z - position.z : Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
      const distance = Math.hypot(dx, dz);
      if (destination && distance < 0.03) destination = undefined;
      walking = false;
      if (distance >= 0.03) {
        const fraction = Math.min(1, step * MOVE_SPEED / distance);
        const next = moveOnGround(position, { x: dx * fraction, z: dz * fraction });
        const moveX = next.x - position.x;
        const moveZ = next.z - position.z;
        walking = Math.hypot(moveX, moveZ) > 0.0001;
        if (walking) {
          const angle = Math.atan2(moveX, moveZ);
          const turn = angle - player.rotation.y;
          player.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, step * 15);
          position.x = next.x;
          position.z = next.z;
          stride += step * 19;
        }
      }
      const bob = ((walking ? Math.abs(Math.sin(stride)) * 0.042 : 0) - position.y) * Math.min(1, step * 15);
      const oldTilt = trainingDummy.rotation.x;
      position.y += bob;
      reaction = Math.max(0, reaction - step);
      trainingDummy.rotation.x = Math.sin((0.46 - reaction) * 34) * reaction * 0.28;
      if (walking || Math.abs(bob) > 0.0001 || oldTilt !== trainingDummy.rotation.x) shadowDirty = true;
    }

    setMode('ready');
    renderer.runRenderLoop(() => {
      if (contextLost || document.hidden) return;
      updateMotion();
      if (shadowDirty) {
        shadowMap?.resetRefreshCounter();
        shadowDirty = false;
      }
      scene.render();
    });
    return dispose;
  } catch (failure) {
    dispose();
    const message = failure instanceof Error ? failure.message : String(failure);
    onState({ mode: 'error', message });
    return dispose;
  }
}
