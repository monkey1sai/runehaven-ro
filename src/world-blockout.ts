import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Culling/Octrees/octreeSceneComponent';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Engine } from '@babylonjs/core/Engines/engine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import layout from './data/world/world-blockout.json';
import surfaceData from './data/world/continent-surface.json';
import regionLighting from './data/world/world-blockout-lighting.json';
import { harborAssets } from './data/world/harbor-assets';
import { createContinentAdventure } from './scenes/harbor/continent-adventure';
import { millOpeningOrbit } from './scenes/harbor/framing';
import { installContinentBuildingArt } from './scenes/harbor/continent-building-art';
import { loadContinentEcology } from './scenes/harbor/continent-ecology';
import { dressContinentHilltown } from './scenes/harbor/continent-hilltown';
import { loadContinentTidalBanks } from './scenes/harbor/continent-tidal-banks';
import { bindContinentControls, chooseContinentJob } from './ui/continent-controls';
import type { FieldArmorId } from './data/world/continent-loot';
import { installContinentJournal } from './scenes/harbor/continent-journal';
import { continentHeightAt, createContinentSurface } from './scenes/harbor/continent-surface';
import { createContinentDiscoveries, CONTINENT_DISCOVERIES } from './scenes/harbor/continent-discoveries';
import { createContinentNavigation } from './scenes/harbor/continent-navigation';
import { continentSolids, continentFootprints } from './scenes/harbor/continent-obstacles';
import { loadContinentPort } from './scenes/harbor/continent-port';
import { loadContinentShipyard } from './scenes/harbor/continent-shipyard';
import { loadContinentRoadsideProps } from './scenes/harbor/continent-roadside-props';
import { blendContinentHorizon } from './scenes/harbor/continent-horizon';
import { loadContinentWorld } from './scenes/harbor/load-continent-world';
import { loadContinentFieldArt } from './scenes/harbor/continent-field-art';
import { HarborMovementClock, MOVE_SPEED, type GroundPoint } from './scenes/harbor/movement';
import { atlasProjection, createFieldMinimap, paintAtlas, regionAt } from './ui/world-atlas';
import { createCombatNumbers } from './ui/continent-combat-numbers';
import {
  blockoutLength, blockoutStart,
} from './scenes/harbor/world-blockout-navigation';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const mapView = document.querySelector<HTMLButtonElement>('#map-view')!;
const atlas = document.querySelector<HTMLElement>('#atlas')!;
const mapCanvas = document.querySelector<HTMLCanvasElement>('#atlas-drawing')!;
const mapPlayer = document.querySelector<HTMLElement>('#atlas-player')!;
const mapKey = document.querySelector<HTMLElement>('#atlas-key')!;
const mapControls = document.querySelector<HTMLElement>('#atlas-controls')!;
const walkControls = document.querySelector<HTMLElement>('#controls')!;
const mapLandmarks = document.querySelector<HTMLElement>('#overview-landmarks')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const keys = new Set<string>();
const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];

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
    const mobile = window.matchMedia('(pointer: coarse)').matches;
    const lighting = new Map(Object.entries(regionLighting).map(([id, value]) => [id, {
      mist: Color3.FromHexString(value.mist), sky: Color3.FromHexString(value.sky),
      ground: Color3.FromHexString(value.ground), sun: Color3.FromHexString(value.sun), endM: value.endM,
    }]));
    let atmosphere = lighting.get('harbor')!;
    const mist = atmosphere.mist.clone();
    scene.clearColor = new Color4(mist.r, mist.g, mist.b, 1);
    scene.fogColor = mist;
    const sky = new HemisphericLight('Sky', new Vector3(0, 1, 0), scene);
    sky.intensity = 0.85;
    sky.diffuse = atmosphere.sky.clone();
    sky.groundColor = atmosphere.ground.clone();
    const sun = new DirectionalLight('Sun', new Vector3(0.5, -1, 0.28), scene);
    sun.intensity = 1.4;
    sun.diffuse = atmosphere.sun.clone();

    const trail = new FreeCamera('Trail', Vector3.Zero(), scene);
    trail.maxZ = 700;
    trail.minZ = 0.15;
    trail.fov = 0.84;

    sun.shadowFrustumSize = 45;
    sun.shadowMinZ = 0.1;
    sun.shadowMaxZ = 100;
    const shadows = new ShadowGenerator(mobile ? 512 : 1024, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.bias = 0.0005;
    shadows.normalBias = 0.018;
    const player = new TransformNode('Expedition leader', scene);
    // Prepare the port while the player is still comparing the five classes.
    const jobChoice = chooseContinentJob(scope.signal).then(job => ({ job }), error => ({ error }));
    const [world, skyAsset] = await Promise.all([
      loadContinentWorld(layout.source.glb, scene),
      ImportMeshAsync(harborAssets.sky.url, scene),
    ]);
    if (scope.signal.aborted) return;
    function faceWorld(name: string, meshes: AbstractMesh[]) {
      const holder = new TransformNode(name, scene);
      for (const mesh of meshes) if (!mesh.parent) mesh.parent = holder;
      holder.rotation.y = Math.PI;
      return holder;
    }
    const worldRoot = faceWorld('Blockout world', world.meshes);
    const skyDome = faceWorld('Open sky', skyAsset.meshes);
    skyDome.scaling.setAll(6);
    blendContinentHorizon(scene, skyAsset.meshes, mist);
    for (const mesh of skyAsset.meshes) {
      mesh.isPickable = false;
      mesh.applyFog = false;
    }
    status.value = '正在載入碼頭、磨坊與道路…';
    const port = await loadContinentPort(scene, world.meshes, continentHeightAt);
    if (scope.signal.aborted) return;
    world.meshes.find(mesh => mesh.name === 'Study_Walker_Marker')?.setEnabled(false);
    const clickable = new Set([...port.ground, ...world.meshes.filter(mesh => mesh.isEnabled() &&
      (mesh.name.startsWith('Road_') || mesh.name.startsWith('Study_Terrain')))]);
    const shipyard = await loadContinentShipyard(scene, world.meshes);
    if (scope.signal.aborted) return;
    const worldSolids = [...continentSolids(world.meshes), ...shipyard.solids];
    const fieldProps = world.meshes.filter(mesh => mesh.name.startsWith('DecorationWorld_'));
    const solids = new Set([...worldSolids, ...port.solids, ...fieldProps]);
    for (const mesh of clickable) mesh.receiveShadows = true;
    const surface = createContinentSurface(continentFootprints(worldSolids, port.footprints));
    status.value = '正在整理屋材與地表植被…';
    const [, ecology] = await Promise.all([
      installContinentBuildingArt(scene),
      loadContinentEcology(scene, world.meshes, surface, { mobile, platforms: [...port.platforms, ...shipyard.haulway] }),
      loadContinentTidalBanks(scene).catch(error => {
        console.warn('潮岸細節載入失敗，使用原港岸', error);
      }),
    ]);
    if (scope.signal.aborted) return;
    const navigation = createContinentNavigation(surface, port.platforms);
    const roadsideProps = await loadContinentRoadsideProps(scene, navigation.heightAt);
    dressContinentHilltown(scene, world.meshes, continentHeightAt);
    if (scope.signal.aborted) return;
    const discoveries = createContinentDiscoveries();
    const tree = scene.createOrUpdateSelectionOctree(48, 4);
    tree.dynamicContent.push(...skyAsset.meshes, ...ecology.dynamicMeshes, ...roadsideProps.workerMeshes);
    const fixedCasters = [...worldSolids, ...port.solids].map(mesh => {
      mesh.computeWorldMatrix(true);
      return { mesh, bounds: mesh.getBoundingInfo().boundingBox };
    });
    const cameraScenery = [...new Set([...port.cameraOccluders, ...shipyard.solids, ...world.meshes.filter(mesh =>
      mesh.isEnabled() && mesh.getTotalVertices() && !clickable.has(mesh) &&
      !mesh.name.startsWith('Road_') && mesh.name !== 'Study_Water')])];
    let nearScenery: AbstractMesh[] = [];
    const hiddenFoliage = new Set<AbstractMesh>();
    let lastProbe: GroundPoint | undefined;
    let lastYaw = NaN;
    let boomLimit = Infinity;
    let boomDistance = Infinity;
    let shadowCenter: GroundPoint | undefined;

    const movement = new HarborMovementClock();
    let position = { ...blockoutStart };
    let followPath: GroundPoint[] = [];
    let walkingTo: string | undefined;
    let walkingGoal: GroundPoint | undefined;
    let cameraYaw = 0;
    let openingTurn = 0;
    let cameraDistance = window.matchMedia('(any-pointer: coarse) and (orientation: landscape) and (max-height: 430px)').matches ? 0.78 : 1;
    let lastTouchOrbit = -Infinity;
    let movementStick: number | undefined;
    let stickYaw = 0;
    let orbitPointer: number | undefined;
    let lastPointerX = 0;
    let lastMoved = -Infinity;
    let firstDiscoveryUntil = 0;
    let overview = false;
    let lastHud = '';
    let lastHudUpdate = 0;
    let sampledPosition: GroundPoint | undefined;
    let groundHeight = 0;
    let controls: ReturnType<typeof bindContinentControls<FieldArmorId>>;
    let reportEnemyClaim: ((id: string) => boolean) | undefined;
    const hitNumbers = createCombatNumbers(canvas, scope.signal);
    const adventure = createContinentAdventure({
      scene, shadows, player, playerPosition: () => position, heightAt: navigation.heightAt,
      clearPath: navigation.canTraverse, walkTo: point => setDestination(point, true),
      walkFlank: (side, rear) => { followPath = [side, rear]; walkingTo = undefined; },
      onCombatNumber: hitNumbers.show,
      onMeleeEngaged: opponent => {
        const bearing = Math.atan2(opponent.x - position.x, opponent.z - position.z);
        openingTurn = millOpeningOrbit(cameraYaw, bearing);
      },
      present: state => controls?.render(state),
      onEnemyClaimed: id => reportEnemyClaim?.(id) ?? false,
    });
    if (scope.signal.aborted) { adventure.dispose(); return; }
    controls = bindContinentControls<FieldArmorId>(canvas, {
      orbit: deltaX => {
        openingTurn = 0;
        cameraYaw -= deltaX * 0.008;
        lastTouchOrbit = performance.now();
      },
      zoom: factor => {
        openingTurn = 0;
        lastTouchOrbit = performance.now();
        const next = Math.max(0.62, Math.min(1.28, cameraDistance * factor));
        if (next === cameraDistance) return;
        cameraDistance = next;
        boomDistance = Infinity;
        lastProbe = undefined;
      },
      tap: interactAt,
      attack: () => adventure.attack(),
      skill: () => adventure.skill(),
      target: () => adventure.target(),
      claim: () => adventure.claim(),
      equip: () => adventure.equip(),
      equipFieldGear: id => adventure.equipFieldGear(id),
      craftFieldGear: id => adventure.craftFieldGear(id),
      allocateStat: id => adventure.allocateStat(id),
      learnSkill: id => adventure.learnSkill(id),
      selectSkill: id => adventure.selectSkill(id),
      castLearnedSkill: () => adventure.castLearnedSkill(),
      cycleSkill: () => adventure.cycleSkill(),
      practice: () => adventure.practice(),
    }, scope.signal);
    scope.signal.addEventListener('abort', () => adventure.dispose(), { once: true });
    status.value = '選好職業即可出發。';
    const choice = await jobChoice;
    if (scope.signal.aborted) return;
    if ('error' in choice) throw choice.error;
    const { job } = choice;
    status.value = '正在載入角色與磨坊的第一場遭遇…';
    await adventure.select(job);
    if (scope.signal.aborted) return;
    let viewportRect = canvas.getBoundingClientRect();
    const identity = Matrix.Identity();
    const journal = installContinentJournal(canvas, job, (point, label) => {
      const path = navigation.path(position, point);
      if (!path.length) return false;
      adventure.cancelApproach();
      followPath = path;
      walkingGoal = point;
      walkingTo = label;
      return true;
    }, scope.signal, point => {
      const prop = roadsideProps.markerFor(point);
      const marker = prop ? new Vector3(prop.x, prop.y, prop.z) : new Vector3(point.x, navigation.heightAt(point) + 2.15, point.z);
      const view = trail.viewport.toGlobal(viewportRect.width, viewportRect.height);
      const p = Vector3.Project(marker, identity, scene.getTransformMatrix(), view);
      if (p.z < 0 || p.z > 1 || p.x < 0 || p.y < 0 || p.x > view.width || p.y > view.height) return;
      return { x: p.x + viewportRect.left, y: p.y + viewportRect.top };
    });
    reportEnemyClaim = journal.onEnemyClaimed;
    const regions = layout.regions.map(region => ({
      ...region, polygon: surfaceData.regionPolygons[surfaceData.regions.indexOf(region.id)],
    }));
    const [minX, minZ] = surfaceData.origin;
    const bounds = { minX, minZ, maxX: minX + surfaceData.columns * surfaceData.step,
      maxZ: minZ + surfaceData.rows * surfaceData.step };
    const miniMap = document.querySelector<HTMLCanvasElement>('#continent-minimap-map')!;
    const questLine = document.querySelector<HTMLElement>('#continent-minimap-objective')!;
    const drawMinimap = createFieldMinimap(miniMap, bounds, regions, Object.values(layout.sections),
      layout.landmarks, surfaceData, port.footprints);
    const mapStops = regions.map(region => {
      const landmark = layout.landmarks.find(entry => entry.id === region.anchor);
      if (!landmark) throw new Error('Missing atlas landmark: ' + region.anchor);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-waypoint';
      button.setAttribute('aria-label', '前往' + region.label);
      const name = document.createElement('strong');
      name.textContent = region.label;
      const level = document.createElement('small');
      level.textContent = region.level === '安全區' ? region.level : 'Lv. ' + region.level;
      button.append(name, level);
      button.addEventListener('click', () => {
        const path = navigation.path(position, landmark, true);
        if (!path.length) return;
        adventure.cancelApproach();
        followPath = path;
        walkingTo = region.label;
        walkingGoal = landmark;
        showOverview(false);
        canvas.focus({ preventScroll: true });
      }, input);
      mapLandmarks.appendChild(button);
      return { landmark, button };
    });

    function syncCamera() {
      if (sampledPosition !== position) {
        groundHeight = navigation.heightAt(position);
        sampledPosition = position;
      }
      const height = groundHeight;
      player.position.set(position.x, height, position.z);
      const forwardX = Math.sin(cameraYaw);
      const forwardZ = Math.cos(cameraYaw);
      trail.position.set(position.x - forwardX * 14 * cameraDistance,
        height + 1.38 + 6.82 * cameraDistance, position.z - forwardZ * 14 * cameraDistance);
      const hill = surface.heightAt(trail.position);
      if (hill != null) trail.position.y = Math.max(trail.position.y, hill + 1.1);
      sun.position.set(position.x - 18, height + 36, position.z - 10);
      if (!shadowCenter || Math.hypot(position.x - shadowCenter.x, position.z - shadowCenter.z) > 6) {
        const shadowMap = shadows.getShadowMap();
        if (shadowMap) {
          const near = fixedCasters.filter(({ bounds: b }) =>
            b.minimumWorld.x < position.x + 38 && b.maximumWorld.x > position.x - 38 &&
            b.minimumWorld.z < position.z + 38 && b.maximumWorld.z > position.z - 38);
          shadowMap.renderList = [...adventure.meshes(), ...near.map(entry => entry.mesh)];
        }
        nearScenery = cameraScenery.filter(mesh => {
          const b = mesh.getBoundingInfo().boundingBox;
          return b.minimumWorld.x < position.x + 26 && b.maximumWorld.x > position.x - 26 &&
            b.minimumWorld.z < position.z + 26 && b.maximumWorld.z > position.z - 26;
        });
        shadowCenter = position;
      }
      const chest = new Vector3(position.x, height + 1.38, position.z);
      const desired = Vector3.Distance(chest, trail.position);
      if (!lastProbe || Math.hypot(position.x - lastProbe.x, position.z - lastProbe.z) > 0.24 ||
          !Number.isFinite(lastYaw) || Math.abs(cameraYaw - lastYaw) > 0.018) {
        const shoulders = new Vector3(forwardZ * 0.29, 0.38, -forwardX * 0.29);
        const probes = [chest, chest.add(shoulders),
          chest.add(new Vector3(-shoulders.x, shoulders.y, -shoulders.z))];
        const minViewDistance = 4.5;
        for (const mesh of hiddenFoliage) mesh.isVisible = true;
        hiddenFoliage.clear();
        boomLimit = desired;
        for (const origin of probes) {
          const sightline = Ray.CreateNewFromTo(origin, trail.position);
          for (const mesh of nearScenery) {
            const hit = sightline.intersectsMesh(mesh);
            if (!hit.hit) continue;
            const clearance = desired * hit.distance / sightline.length - 0.4;
            const tree = port.treeParts.get(mesh);
            if (clearance < minViewDistance && tree) {
              for (const part of tree) {
                part.isVisible = false;
                hiddenFoliage.add(part);
              }
            } else {
              // Solid walls stay opaque. Keep the camera on the actor's side.
              boomLimit = Math.min(boomLimit, Math.max(0.2, clearance));
            }
          }
        }
        lastProbe = position;
        lastYaw = cameraYaw;
      }
      // Pull in before a canopy covers the actor. Ease back out after walking
      // past it so the horizon does not jump at the edge of every leaf.
      boomDistance = Math.min(desired, boomLimit, boomDistance + 0.009 * Math.min(engine.getDeltaTime(), 100));
      const zoom = boomDistance / desired;
      Vector3.LerpToRef(chest, trail.position, zoom, trail.position);
      // At a wall the arm can be shorter than the actor is tall. Look down
      // from above the near side, limited by the first overhang or roof.
      if (boomDistance < 4.5) {
        let lift = 4.5 - boomDistance;
        const upward = new Ray(trail.position, Vector3.Up(), lift);
        for (const mesh of nearScenery) {
          if (hiddenFoliage.has(mesh)) continue;
          const hit = upward.intersectsMesh(mesh);
          if (hit.hit) lift = Math.min(lift, Math.max(0, hit.distance - 0.2));
        }
        trail.position.y += lift;
      }
      const lookAhead = 7.5 * zoom * cameraDistance;
      trail.setTarget(new Vector3(position.x + forwardX * lookAhead, height + 0.9, position.z + forwardZ * lookAhead));
      skyDome.position.copyFrom(trail.position);
    }

    function showOverview(next: boolean) {
      for (const mesh of hiddenFoliage) mesh.isVisible = true;
      hiddenFoliage.clear();
      lastProbe = undefined;
      overview = next;
      if (next) hitNumbers.clear();
      controls.setOverview(next);
      journal.setOverview(next);
      clearKeys();
      atlas.hidden = !next;
      mapControls.hidden = !next;
      walkControls.hidden = next;
      canvas.tabIndex = next ? -1 : 0;
      document.querySelector<HTMLElement>('#continent-minimap-label')!.textContent = next ? '回到行走視角' : '世界地圖';
      mapView.setAttribute('aria-pressed', String(next));
      if (next) drawMap();
      lastHudUpdate = -Infinity;
    }

    function drawMap() {
      const width = mapCanvas.clientWidth;
      const height = mapCanvas.clientHeight;
      const context = mapCanvas.getContext('2d');
      if (!context || width < 24 || height < 48) return;
      const dpr = Math.min(window.devicePixelRatio, 2);
      mapCanvas.width = Math.round(width * dpr);
      mapCanvas.height = Math.round(height * dpr);
      const project = atlasProjection(bounds, width, height);
      paintAtlas(context, width, height, dpr, project, regions, Object.values(layout.sections));
      mapKey.textContent = '目前位置　·　已探索 ' + discoveries.count + '／' + CONTINENT_DISCOVERIES.length;
      mapKey.title = CONTINENT_DISCOVERIES.filter(site => discoveries.has(site.id)).map(site => site.label).join('、');
      for (const site of CONTINENT_DISCOVERIES) {
        if (!discoveries.has(site.id)) continue;
        const { x, y } = project(site);
        context.fillStyle = '#d0f2ce';
        context.fillRect(x - 3, y - 3, 6, 6);
      }
      const usesWaypointList = width < atlas.clientWidth || height < atlas.clientHeight;
      for (const { landmark, button } of mapStops) {
        const marker = project(landmark);
        button.style.left = marker.x + 'px';
        button.style.top = marker.y + 'px';
        if (usesWaypointList) {
          context.beginPath();
          context.arc(marker.x, marker.y, 4, 0, 2 * Math.PI);
          context.fillStyle = '#f5d484';
          context.fill();
          context.strokeStyle = '#4d442c';
          context.lineWidth = 1;
          context.stroke();
        }
      }
      const marker = project(position);
      mapPlayer.style.left = marker.x + 'px';
      mapPlayer.style.top = marker.y + 'px';
    }

    function resize() {
      engine.resize();
      viewportRect = canvas.getBoundingClientRect();
      if (overview) drawMap();
    }
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();
    syncCamera();
    scene.activeCamera = trail;
    scene.fogMode = Scene.FOGMODE_LINEAR;
    scene.fogStart = 70;
    scene.fogEnd = 425;
    showOverview(false);
    mapView.disabled = false;

    function clearKeys() {
      keys.clear();
      movementStick = undefined;
      movement.reset();
    }

    mapView.addEventListener('click', () => {
      showOverview(!overview);
      (overview ? mapStops[0].button : canvas).focus({ preventScroll: true });
    }, input);
    function setDestination(point: GroundPoint, exact = false) {
      const route = navigation.path(position, point);
      const end = route.at(-1);
      followPath = exact && end && Math.hypot(end.x - point.x, end.z - point.z) > 0.05 ? [] : route;
      walkingTo = undefined;
      return followPath.length > 0;
    }
    function interactAt(clientX: number, clientY: number) {
      if (overview || controls.isMenuOpen() || journal.isOpen()) return;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const result = scene.pick(x, y, mesh => clickable.has(mesh) || solids.has(mesh) || adventure.isTargetMesh(mesh));
      if (adventure.pick(result?.pickedMesh ?? null)) return;
      if (!result?.pickedPoint) return;
      adventure.cancelApproach();
      if (setDestination(result.pickedPoint)) openingTurn = 0;
      canvas.focus({ preventScroll: true });
    }
    canvas.addEventListener('click', event => {
      if ((event as PointerEvent).pointerType !== 'touch') interactAt(event.clientX, event.clientY);
    }, input);
    canvas.addEventListener('contextmenu', event => event.preventDefault(), input);
    canvas.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch' || event.button !== 2 || overview || controls.isMenuOpen()) return;
      orbitPointer = event.pointerId;
      openingTurn = 0;
      lastTouchOrbit = performance.now();
      lastPointerX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
    }, input);
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== orbitPointer) return;
      cameraYaw -= (event.clientX - lastPointerX) * 0.008;
      lastTouchOrbit = performance.now();
      lastPointerX = event.clientX;
    }, input);
    canvas.addEventListener('lostpointercapture', event => {
      if (event.pointerId === orbitPointer) orbitPointer = undefined;
    }, input);
    window.addEventListener('keydown', event => {
      if (overview) {
        if (event.key === 'Escape') {
          showOverview(false);
          canvas.focus({ preventScroll: true });
        }
        return;
      }
      if (!moveKeys.includes(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.activeElement !== canvas && document.activeElement !== document.body) return;
      event.preventDefault();
      followPath = [];
      walkingTo = undefined;
      adventure.cancelApproach();
      keys.add(event.code);
    }, input);
    window.addEventListener('keyup', event => { keys.delete(event.code); }, input);
    window.addEventListener('blur', clearKeys, input);
    canvas.addEventListener('blur', clearKeys, input);
    document.addEventListener('visibilitychange', clearKeys, input);

    function walk(seconds: number) {
      const stick = controls.movement();
      const id = controls.stickPointer();
      if (id !== movementStick) {
        movementStick = id;
        stickYaw = cameraYaw;
      } else if (id !== undefined) {
        // Turn the movement basis smoothly as another finger orbits the camera.
        const turn = cameraYaw - stickYaw;
        stickYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-seconds * 12));
      }
      const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
      if (stick.x || stick.z) {
        followPath.length = 0;
        walkingTo = undefined;
        adventure.cancelApproach();
      }
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const stickSin = Math.sin(stickYaw);
      const stickCos = Math.cos(stickYaw);
      const direction = {
        x: right * cos + forward * sin + stick.x * stickCos + stick.z * stickSin,
        z: forward * cos - right * sin + stick.z * stickCos - stick.x * stickSin,
      };
      const strength = followPath.length ? 1 : Math.min(1, Math.hypot(direction.x, direction.z));
      const next = navigation.step(position, followPath, direction, seconds * strength);
      if (walkingTo && !followPath.length && walkingGoal &&
          Math.hypot(next.x - walkingGoal.x, next.z - walkingGoal.z) > 0.1) walkingTo = undefined;
      const movedX = next.x - position.x;
      const movedZ = next.z - position.z;
      if (Math.hypot(movedX, movedZ) <= 0.00001) return;
      lastMoved = performance.now();
      player.rotation.y = Math.atan2(movedX, movedZ);
      if (followPath.length && orbitPointer === undefined && !controls.draggingCamera() &&
          lastMoved - lastTouchOrbit > 1400) {
        const turn = player.rotation.y - cameraYaw;
        cameraYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, seconds * 4);
      }
      position = next;
    }

    let nextFieldLoad = 0;
    engine.runRenderLoop(() => {
      if (document.hidden) return;
      const now = performance.now();
      if (!overview && !controls.isMenuOpen() && !journal.isOpen()) {
        movement.advance(now, walk);
        const seconds = Math.min(engine.getDeltaTime(), 150) / 1000;
        adventure.tick(seconds, now - lastMoved < 90);
        if (openingTurn) {
          const stick = controls.movement();
          if (keys.size || stick.x || stick.z || orbitPointer !== undefined ||
              controls.draggingCamera() || now - lastTouchOrbit < 1400) {
            openingTurn = 0;
          } else {
            // Ease into the existing mill three-quarter framing only once, when melee starts.
            const step = openingTurn * (1 - Math.exp(-seconds * 5));
            cameraYaw += step;
            openingTurn -= step;
            if (Math.abs(openingTurn) < 0.005) openingTurn = 0;
          }
        }
        const worker = journal.updateRescueWorker(position, seconds, navigation.canTraverse);
        roadsideProps.setRescueWorker(worker.point, worker.walking);
        ecology.update(position);
        port.update(seconds);
        syncCamera();
        hitNumbers.update(scene.getTransformMatrix(), trail.viewport, viewportRect);
        journal.updateMarkers();
        // Players can already fight in the harbor while the inland kit is deferred.
        if (position.z > 48 && now >= nextFieldLoad) {
          nextFieldLoad = Infinity;
          void loadContinentFieldArt(scene, worldRoot, world.meshes).then(meshes => {
            if (!scope.signal.aborted) tree.dynamicContent.push(...meshes);
          }).catch(() => { nextFieldLoad = performance.now() + 30_000; });
        }
      }
      if (now - lastHudUpdate > 200) {
        lastHudUpdate = now;
        journal.update(position, adventure.claimedWins());
        const nearby = layout.landmarks.reduce<(typeof layout.landmarks)[number] | undefined>((closest, landmark) => {
          const gap = Math.hypot(landmark.x - position.x, landmark.z - position.z);
          if (gap > landmark.radius) return closest;
          if (closest && Math.hypot(closest.x - position.x, closest.z - position.z) <= gap) return closest;
          return landmark;
        }, undefined);
        const region = regionAt(regions, position);
        if (region) atmosphere = lighting.get(region.id) ?? atmosphere;
        const found = !overview ? discoveries.readAt(position) : null;
        if (found?.newlyDiscovered) firstDiscoveryUntil = now + 3200;
        const hint = !overview && !found ? discoveries.hintAt(position) : null;
        const place = found ? (now < firstDiscoveryUntil ? '新發現 ' : '') + found.site.label : nearby?.label;
        const location = [...new Set([region?.label, place].filter(Boolean))].join(' · ') || '沿途探索';
        const destination = walkingTo
          ? (followPath.length ? '前往 ' : '已抵達 ') + walkingTo
          : followPath.length ? '前往點選的位置'
            : undefined;
        if (!overview) {
          drawMinimap(position, player.rotation.y);
          const objective = destination ?? journal.objective() ?? location;
          if (questLine.textContent !== objective) questLine.textContent = objective;
          questLine.hidden = false;
        }
        const text = overview
          ? `北路約 ${walkMinutes('dock')} 分鐘　·　東路約 ${walkMinutes('mine')} 分鐘`
          : [location, destination, found?.note ?? (hint && (hint.direction + '方 · ' + hint.site.clue))]
            .filter(Boolean).join(' · ');
        if (text !== lastHud) status.value = lastHud = text;
      }
      if (!overview) {
        const mix = 1 - Math.exp(-Math.min(engine.getDeltaTime(), 100) / 600);
        Color3.LerpToRef(mist, atmosphere.mist, mix, mist);
        scene.clearColor.set(mist.r, mist.g, mist.b, 1);
        Color3.LerpToRef(sky.diffuse, atmosphere.sky, mix, sky.diffuse);
        Color3.LerpToRef(sky.groundColor, atmosphere.ground, mix, sky.groundColor);
        Color3.LerpToRef(sun.diffuse, atmosphere.sun, mix, sun.diffuse);
        scene.fogEnd += (atmosphere.endM - scene.fogEnd) * mix;
        scene.render();
      }
    });
  } catch (error) {
    stop();
    throw error;
  }
}

start().catch(error => {
  console.error(error);
  status.value = /webgl/i.test(String(error))
    ? '無法啟動 3D 畫面，請開啟瀏覽器的硬體加速後重新載入。'
    : '遊戲資源載入失敗，請確認連線後重新載入。';
});
