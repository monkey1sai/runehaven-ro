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
import { Axis } from '@babylonjs/core/Maths/math.axis';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Rendering/outlineRenderer';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { soundEngine } from '../../audio/roSoundEngine';
import { harborAssets } from '../../data/world/harbor-assets';
import { gateSideView, harborCameraX, harborFieldOfView, harborView, millOpeningOrbit } from './framing';
import { createHarborCameraProbe } from './camera-clearance';
import { HarborMovementClock, type GroundPoint } from './movement';
import { harborClickPath, routeLocation, stepHarborLocomotion } from './route-navigation';
import { createHarborActors, fittingRoom, type HarborActors } from './actors';

type HarborState = { mode: 'loading' | 'ready' | 'selected' | 'moving' | 'error'; location?: ReturnType<typeof routeLocation>; message?: string };

export type HarborInspection = (view: {
  scene: Scene;
  bridgeReviewProof?: string;
  camera: FreeCamera;
  shadows: ShadowGenerator;
  aim: (target: Vector3) => void;
  follow: (point: GroundPoint, seconds: number, reset: boolean) => void;
  showScenery: (visible: boolean) => void;
  updateLandmarkOccluders: (meshes: readonly AbstractMesh[]) => void;
}) => () => void;

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const CLICKABLE_SOLIDS = ['Quay_Stonework', 'Gate_Lanterns', 'Quay_Supplies', 'Rail_', 'Tree_Blocker', 'Gate_Stonework'];

export async function startHarbor(
  canvas: HTMLCanvasElement,
  onState: (state: HarborState) => void,
  onReady: (controls: HarborActors) => void,
  inspect?: HarborInspection,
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
    const seaMist = Color3.FromHexString('#c6ccd0');
    scene.clearColor = new Color4(seaMist.r, seaMist.g, seaMist.b, 1);
    scene.fogMode = Scene.FOGMODE_LINEAR;
    scene.fogColor = seaMist;
    scene.fogStart = 20;
    scene.fogEnd = 82;

    const camera = new FreeCamera('harbor camera', new Vector3(0, harborView.height, harborView.z), scene);
    camera.setTarget(new Vector3(0, harborView.targetHeight, harborView.targetZ));
    camera.minZ = 0.15;
    camera.maxZ = 200;
    scene.activeCamera = camera;

    const skylight = new HemisphericLight('harbor sky', new Vector3(0.12, 1, -0.08), scene);
    skylight.diffuse = new Color3(0.78, 0.89, 1);
    skylight.groundColor = new Color3(0.36, 0.28, 0.24);
    skylight.intensity = 0.78;

    const sun = new DirectionalLight('harbor sun', new Vector3(0.87, -1, 0.36), scene);
    sun.position = sun.direction.scale(-14);
    sun.diffuse = new Color3(1, 0.83, 0.65);
    sun.intensity = 1.85;
    // Keep shadow texels on the walkable quay as the painted coast recedes into the mist.
    sun.shadowFrustumSize = 18;
    sun.shadowMinZ = 5;
    sun.shadowMaxZ = 36;
    const shadows = new ShadowGenerator(1536, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.bias = 0.0005;
    shadows.normalBias = 0.012;
    shadows.setDarkness(0.12);
    const shadowMap = shadows.getShadowMap();
    if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;

    let horizontalSlope = 0;
    const resize = () => {
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      camera.fov = harborFieldOfView(aspect);
      horizontalSlope = Math.tan(camera.fov / 2) * aspect;
      renderer.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.resize();
    };
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const [stage, dummy, sky, road, landmarks] = await Promise.allSettled([
      ImportMeshAsync(harborAssets.stage.url, scene),
      ImportMeshAsync(harborAssets.dummy.url, scene),
      ImportMeshAsync(harborAssets.sky.url, scene),
      ImportMeshAsync(harborAssets.road.url, scene),
      ImportMeshAsync(harborAssets.landmarks.url, scene),
    ]);
    if (stage.status === 'rejected') throw stage.reason;
    if (dummy.status === 'rejected') throw dummy.reason;
    if (sky.status === 'rejected') throw sky.reason;
    if (road.status === 'rejected') throw road.reason;
    if (landmarks.status === 'rejected') throw landmarks.reason;

    const attachModel = (name: string, meshes: AbstractMesh[]) => {
      const model = new TransformNode(name, scene);
      for (const mesh of meshes) {
        if (!mesh.parent) mesh.parent = model;
      }
      return model;
    };
    const riverRoad = attachModel('river road', road.value.meshes);
    riverRoad.rotation.y = Math.PI;
    const bridgeReview = import.meta.env.DEV && import.meta.env.MODE === 'bridge-review'
      && new URLSearchParams(window.location.search).get('bridgeWood') === 'painted'
      ? await (await import('./bridge-review')).mountBridgeReview(scene, road.value, riverRoad)
      : undefined;
    const landscape = [...stage.value.meshes, ...(bridgeReview?.meshes ?? road.value.meshes), ...landmarks.value.meshes];
    const ground = new Set(landscape.filter(mesh => mesh.name.startsWith('Ground') || mesh.name.startsWith('Road_')));
    const walkTargets = new Set(landscape.filter(mesh =>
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
    const stageTextures = new Set(landscape.flatMap(mesh => mesh.material?.getActiveTextures() ?? []));
    for (const texture of stageTextures) {
      texture.anisotropicFilteringLevel = Math.min(8, renderer.getCaps().maxAnisotropy);
    }
    for (const mesh of landscape) {
      mesh.receiveShadows = true;
      const nearProp = (walkTargets.has(mesh) && !ground.has(mesh)) || mesh.name.startsWith('Harbor_Banners') || landmarks.value.meshes.includes(mesh);
      if (mesh.getTotalVertices() && nearProp) {
        shadows.addShadowCaster(mesh, false);
      }
    }
    for (const mesh of sky.value.meshes) {
      mesh.isPickable = false;
      mesh.applyFog = false;
    }
    const skyDome = attachModel('harbor dawn', sky.value.meshes);
    skyDome.rotation.y = Math.PI;
    const riverLandmarks = attachModel('river landmarks', landmarks.value.meshes);
    riverLandmarks.rotation.y = Math.PI;
    const courtyard = attachModel('harbor courtyard', stage.value.meshes);
    // The playable riverbanks replace the old horizon-only hills. Moor the cutter clear of the new bridge.
    scene.getNodeByName('Harbor_Headlands')?.setEnabled(false);
    const cutter = scene.getTransformNodeByName('Harbor_Sailboat') ?? scene.getMeshByName('Harbor_Sailboat');
    if (cutter) cutter.position.x += 5.5;
    const wheel = scene.getTransformNodeByName('Mill_Wheel') ?? scene.getMeshByName('Mill_Wheel');
    if (!wheel) throw new Error('Missing mill wheel pivot');
    const trainingDummy = attachModel('training dummy', dummy.value.meshes);
    const player = new TransformNode('harbor player', scene);
    // Face the Blender-authored viewer sides toward the courtyard camera.
    courtyard.rotation.y = Math.PI;
    trainingDummy.rotation.y = Math.PI;
    player.position.set(2.5, 0, -2);
    player.rotation.y = Math.PI + 0.45;
    for (const mesh of dummy.value.meshes) {
      mesh.receiveShadows = true;
      if (mesh.getTotalVertices()) shadows.addShadowCaster(mesh, false);
    }
    await shadows.forceCompilationAsync();
    await scene.whenReadyAsync();

    const look = Vector3.Zero();
    const torso = Vector3.Zero();
    const desiredEye = Vector3.Zero();
    const recoveringEye = Vector3.Zero();
    const cameraSolids = new Set(landscape.filter(mesh => mesh.getTotalVertices() > 0 && (
      landmarks.value.meshes.includes(mesh) || /^(Tree_Blocker|Shore_(AshGrove|East|West)|Rail_|Gate_Lanterns|Quay_Stonework|Harbor_Banners)/.test(mesh.name)
    )));
    const probe = createHarborCameraProbe(scene, cameraSolids);
    let cameraArm = 1;
    const sunOrigin = sun.position.clone();
    function follow(position: GroundPoint, viewYaw: number, zoom: number, frameSeconds: number, wheelRevision: number) {
      const { x, z } = position;
      const travel = Math.min(1, Math.max(0, (z + 0.2) / 6));
      const anchorX = harborCameraX(x, z, horizontalSlope);
      const orbit = Math.min(1, Math.abs(Math.sin(viewYaw / 2)) * 3 + Math.abs(1 - zoom) * 4);
      const support = Math.max(travel, orbit);
      look.set(anchorX + (x - anchorX) * support, harborView.targetHeight,
        harborView.targetZ + (z - harborView.targetZ) * support);
      const overhead = gateSideView(z, viewYaw);
      const distance = (harborView.targetZ - harborView.z) * zoom * (1 - overhead) + 0.95 * overhead;
      const height = (harborView.height - look.y + travel * 0.75) * zoom * (1 - overhead) + 6.5 * overhead;
      desiredEye.set(look.x - Math.sin(viewYaw) * distance,
        look.y + height, look.z - Math.cos(viewYaw) * distance);
      torso.set(x, 1.16, z);
      const recoveringArm = Math.min(1, cameraArm + frameSeconds * 1.8);
      Vector3.LerpToRef(torso, desiredEye, recoveringArm, recoveringEye);
      cameraArm = recoveringArm * probe(torso, recoveringEye, wheelRevision, z > 0.5 && z < 11.5);
      Vector3.LerpToRef(torso, desiredEye, cameraArm, camera.position);
      Vector3.LerpToRef(torso, look, cameraArm, look);
    }

    if (import.meta.env.DEV && inspect) {
      let landmarkOccluders: readonly AbstractMesh[] = [];
      const updateInspection = inspect({
        scene, camera, shadows, bridgeReviewProof: bridgeReview?.proof,
        aim(target) {
          probe.restore();
          camera.setTarget(target);
          skyDome.position.set(camera.position.x, 0, camera.position.z);
          sun.position.set(sunOrigin.x + target.x, sunOrigin.y, sunOrigin.z + target.z);
          shadowMap?.resetRefreshCounter();
        },
        follow(point, seconds, reset) {
          if (reset) cameraArm = 1;
          follow(point, 0, 1, seconds, 0);
          camera.setTarget(look);
          skyDome.position.set(camera.position.x, 0, camera.position.z);
          sun.position.set(sunOrigin.x + point.x, sunOrigin.y, sunOrigin.z + point.z);
          shadowMap?.resetRefreshCounter();
        },
        showScenery(visible) {
          for (const root of [courtyard, riverRoad, riverLandmarks, skyDome, trainingDummy]) root.setEnabled(visible);
        },
        updateLandmarkOccluders(meshes) {
          for (const mesh of landmarkOccluders) cameraSolids.delete(mesh);
          landmarkOccluders = meshes;
          for (const mesh of meshes) cameraSolids.add(mesh);
          probe.restore();
        },
      });
      onState({ mode: 'ready' });
      renderer.runRenderLoop(() => {
        if (document.hidden) return;
        updateInspection();
        scene.render();
      });
      return dispose;
    }

    let selected = false;
    let reaction = 0;
    let path: GroundPoint[] = [];
    let waypoint = 0;
    let approachingEnemy = false;
    let nextEnemyPlan = 0;
    let yaw = 0;
    let combatOrbit = 0;
    let desiredOrbit = 0;
    let fightFramed = false;
    let zoom = 1;
    let orbitStartX: number | undefined;
    let orbitPointer: number | undefined;
    let mode: HarborState['mode'] = 'loading';
    let location: ReturnType<typeof routeLocation> = 'yard';
    let contextLost = false;
    let resumeFrame = true;
    let shadowDirty = false;
    let walking = false;
    const clock = new HarborMovementClock();
    const keys = new Set<string>();
    const setMode = (next: HarborState['mode'], message?: string) => {
      const nextLocation = routeLocation(player.position);
      if (mode === next && location === nextLocation) return;
      mode = next;
      location = nextLocation;
      onState({ mode, location, message });
    };
    const select = (value: boolean) => {
      selected = value;
      for (const mesh of outline) mesh.renderOutline = value;
    };
    const resetInput = () => {
      keys.clear();
      orbitStartX = undefined;
      orbitPointer = undefined;
      clock.reset();
      walking = false;
    };
    const beginPursuit = () => {
      if (approachingEnemy) return;
      keys.clear();
      path = [];
      waypoint = 0;
      select(false);
      approachingEnemy = true;
      nextEnemyPlan = 0;
    };
    const actors = await createHarborActors(scene, player, shadows, () => {
      resetInput();
      path = [];
      waypoint = 0;
      approachingEnemy = false;
      select(false);
    }, target => {
      const route = harborClickPath(player.position, target);
      if (!route.length) return;
      keys.clear();
      approachingEnemy = false;
      select(false);
      path = route;
      waypoint = 0;
    }, beginPursuit);
    const stopCameraWatch = actors.watchBattle(view => {
      if (view.phase === 'fighting' && !fightFramed) {
        const enemy = actors.enemyMount.position;
        const bearing = Math.atan2(enemy.x - player.position.x, enemy.z - player.position.z);
        desiredOrbit = combatOrbit + millOpeningOrbit(yaw + combatOrbit, bearing);
        fightFramed = true;
      } else if (view.phase !== 'ready' && view.phase !== 'fighting') {
        approachingEnemy = false;
        path = [];
      } else if (view.phase === 'ready') {
        desiredOrbit = 0;
        fightFramed = false;
      }
    });
    scene.onDisposeObservable.addOnce(stopCameraWatch);
    const updateMotion = () => {
      if (contextLost || document.hidden || !document.hasFocus()) return;
      clock.advance(performance.now(), stepMotion);
      setMode(walking ? 'moving' : selected ? 'selected' : 'ready');
    };
    const input = { signal: listeners.signal };
    canvas.addEventListener('contextmenu', event => event.preventDefault(), input);
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 2) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      orbitStartX = event.clientX;
      orbitPointer = event.pointerId;
    }, input);
    canvas.addEventListener('pointermove', event => {
      if (orbitStartX === undefined || event.pointerId !== orbitPointer) return;
      const distance = event.clientX - orbitStartX;
      if (actors.previewing) actors.turnPreview(distance * 0.008);
      else yaw -= distance * 0.007;
      orbitStartX = event.clientX;
    }, input);
    const finishOrbit = (event: PointerEvent) => {
      if (event.pointerId !== orbitPointer) return;
      orbitStartX = undefined;
      orbitPointer = undefined;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener('pointerup', finishOrbit, input);
    canvas.addEventListener('pointercancel', finishOrbit, input);
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      if (actors.panelOpen) return;
      zoom = Math.max(0.68, Math.min(1.35, zoom * Math.exp(Math.sign(event.deltaY) * 0.10)));
    }, { ...input, passive: false });
    canvas.addEventListener('click', event => {
      if (event.button !== 0 || orbitPointer !== undefined || actors.panelOpen || !actors.travelAllowed) return;
      const rect = canvas.getBoundingClientRect();
      const pick = scene.pick(event.clientX - rect.left, event.clientY - rect.top, mesh =>
        targets.has(mesh) || walkTargets.has(mesh) || mesh.isDescendantOf(actors.enemyMount));
      if (!pick?.pickedMesh || !pick.pickedPoint) return;
      canvas.focus({ preventScroll: true });
      updateMotion();
      if (pick.pickedMesh.isDescendantOf(actors.enemyMount)) {
        beginPursuit();
        return;
      }
      if (targets.has(pick.pickedMesh)) {
        path = [];
        approachingEnemy = false;
        select(true);
        reaction = 0.46;
        setMode('selected');
        soundEngine.playUiClick();
        if (Math.hypot(player.position.x, player.position.z) < 3) actors.playPracticeAction();
        return;
      }
      const target = pick.pickedMesh.name.startsWith('Tree_Blocker') ? { x: 1, z: 22 } : pick.pickedPoint;
      const nextPath = harborClickPath(player.position, target);
      select(false);
      approachingEnemy = false;
      path = nextPath;
      waypoint = 0;
    }, input);

    window.addEventListener('keydown', event => {
      const focus = document.activeElement;
      if (focus !== canvas && focus !== document.body) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.code === 'KeyQ' || event.code === 'KeyE') {
        event.preventDefault();
        if (!event.repeat) {
          const angle = (event.code === 'KeyE' ? 1 : -1) * Math.PI / 4;
          if (actors.previewing) actors.turnPreview(angle);
          else yaw += angle;
        }
        return;
      }
      if (actors.panelOpen && !actors.previewing) return;
      if (event.code === 'Digit1' || (actors.previewing && event.code === 'Digit2')) {
        event.preventDefault();
        if (!event.repeat) {
          if (event.code === 'Digit1') actors.playAction();
          else actors.playHit();
        }
        return;
      }
      if (actors.panelOpen) return;
      if (!MOVE_KEYS.has(event.code)) return;
      event.preventDefault();
      updateMotion();
      keys.add(event.code);
      path = [];
      approachingEnemy = false;
      select(false);
    }, input);
    window.addEventListener('keyup', event => {
      if (keys.has(event.code)) updateMotion();
      keys.delete(event.code);
    }, input);
    const resetFrameClocks = () => {
      resetInput();
      resumeFrame = true;
    };
    window.addEventListener('blur', resetFrameClocks, input);
    window.addEventListener('focus', resetFrameClocks, input);
    canvas.addEventListener('blur', resetInput, input);
    document.addEventListener('visibilitychange', resetFrameClocks, input);

    renderer.onContextLostObservable.add(() => {
      contextLost = true;
      resetFrameClocks();
      setMode('error', 'WebGL 2 context lost');
    });
    renderer.onContextRestoredObservable.add(() => {
      contextLost = false;
      shadowDirty = true;
    });

    function stepMotion(step: number) {
      if (actors.panelOpen || !actors.travelAllowed) {
        walking = false;
        actors.step(step);
        return;
      }
      const position = player.position;
      if (approachingEnemy) {
        const target = actors.enemyMount.position;
        if (Math.hypot(target.x - position.x, target.z - position.z) <= actors.approachRange) {
          path = [];
          if (!fightFramed) actors.engageTarget();
        } else if ((nextEnemyPlan -= step) <= 0) {
          nextEnemyPlan = 0.45;
          path = harborClickPath(position, target);
          waypoint = 0;
        }
      }
      const destination = path[waypoint];
      const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
      const viewYaw = yaw + combatOrbit;
      const dx = destination ? destination.x - position.x : right * Math.cos(viewYaw) + forward * Math.sin(viewYaw);
      const dz = destination ? destination.z - position.z : forward * Math.cos(viewYaw) - right * Math.sin(viewYaw);
      if (destination && Math.hypot(dx, dz) < 0.03) waypoint++;
      walking = stepHarborLocomotion(position, player.rotation, dx, dz, step);
      const oldTilt = trainingDummy.rotation.x;
      reaction = Math.max(0, reaction - step);
      trainingDummy.rotation.x = Math.sin((0.46 - reaction) * 34) * reaction * 0.28;
      if (walking || oldTilt !== trainingDummy.rotation.x) shadowDirty = true;
      actors.step(step);
    }

    const wheelPosition = wheel.computeWorldMatrix(true).getTranslation();
    let wheelRevision = 0;
    let lastAnimatedShadow = 0;
    let lastWheelFrame = performance.now();
    scene.render();
    setMode('ready');
    onReady(actors);
    renderer.runRenderLoop(() => {
      if (contextLost || document.hidden || !document.hasFocus()) return;
      // Babylon measures time since the last render; discard the same inactive time as combat.
      scene.animationTimeScale = resumeFrame ? 0 : 1;
      if (resumeFrame) lastWheelFrame = performance.now();
      resumeFrame = false;
      updateMotion();
      const { x, z } = player.position;
      const now = performance.now();
      const frameSeconds = Math.min(0.1, (now - lastWheelFrame) / 1000);
      combatOrbit += (desiredOrbit - combatOrbit) * (1 - Math.exp(-6 * frameSeconds));
      const viewYaw = yaw + combatOrbit;
      actors.update(Math.min(0.5, (now - lastWheelFrame) / 1000), walking);
      const nearWheel = Math.hypot(x - wheelPosition.x, z - wheelPosition.z) < 17;
      wheel.rotate(Axis.X, frameSeconds * 0.52);
      if (nearWheel) wheelRevision++;
      if (actors.previewing) {
        // A dedicated fitting spot keeps the actual hand-held models readable even when the player opened the panel at a tower.
        look.set(fittingRoom.x, 0.99, fittingRoom.z);
        camera.position.set(fittingRoom.x + 0.12, 1.22, fittingRoom.z - 3.85);
        probe(look, camera.position);
      } else {
        follow(player.position, viewYaw, zoom, frameSeconds, wheelRevision);
      }
      camera.setTarget(look);
      skyDome.position.set(camera.position.x, 0, camera.position.z);
      sun.position.set(sunOrigin.x + (actors.previewing ? fittingRoom.x : x), sunOrigin.y, sunOrigin.z + (actors.previewing ? fittingRoom.z : z));
      lastWheelFrame = now;
      if (now - lastAnimatedShadow > 100) {
        shadowDirty = true;
        lastAnimatedShadow = now;
      }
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
