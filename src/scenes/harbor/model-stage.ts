import { Camera } from '@babylonjs/core/Cameras/camera';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { Axis } from '@babylonjs/core/Maths/math.axis';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { harborAssets, harborCreatures, harborHeroes } from '../../data/world/harbor-assets';
import { harborMillEffects, pagesMillEffects } from '../../data/world/harbor-mill-effects';
import { MILL_ATTACKS } from '../../data/world/mill-attacks';
import { harborLocomotionClip, loadHarborModelContainer, playHarborClip } from './animated-model';
import type { HarborJob } from './character-profile';
import { harborView } from './framing';
import { heronMooringAsset, heronPerchFrames, heronPerchPlacement, skeletonStagePlacement } from './model-stage-creature-placement';
import { ferryFoliage, ferryFoliageModes, readStageGlb, readStageLandmarkLayout, readStageLayout, stageLandmarkRoots, type StageTransform } from './model-stage-files';
import { presentStageModels } from './model-stage-render';
import { seatStageRing, stageRingCenter, stageRingFit, stageRingGrip, stageRingSha } from './model-stage-ring';
import { createStageRun, stageRunMoments } from './model-stage-run';
import { stageSkillActorSource, stageSkillClock } from './model-stage-skill';
import { linkStageWardrobe, stageWardrobeJob } from './model-stage-wardrobe';
import { MILL_COMBAT } from './mill-combat';
import { loadMillEffects, millEffectCue } from './mill-effects';
import { hasWeaponSweep, meleeActionSpeed, weaponSweepSampler } from './mill-weapon-sweep';
import { millPatrolStart } from './mill-encounter';
import { startHarbor, type HarborInspection } from './scene';
import { ladderReviewFractions, ladderReviewFrame, millReviewRotation, millReviewSeconds, millReviewSpeed, millReviewTurnSeconds, shoreReviewShots } from './shore-review-shots';

const field = <T extends HTMLElement>(id: string) => document.querySelector<T>('#' + id)!;
const selector = (id: string) => field<HTMLSelectElement>(id);
const input = (id: string) => field<HTMLInputElement>(id);
const status = field<HTMLOutputElement>('status');
const candidateModels = import.meta.glob<string>([
  '/assets_raw/world/harbor/pilot/{tripo-heroes,tripo-briarback,millstone-beetle,mooring-heron}/**/*.glb',
  '/assets_raw/world/harbor/pilot/{shore-wardrobe-candidates,shore-quality,shore-rescue}/**/*.glb',
  '/assets_raw/world/harbor/pilot/landmark-modules/*.glb',
  '/assets_raw/world/harbor/pilot/riparian-ash/{ferry-riparian-ash,ferry-bank-scrub,ferry-west-bank-scrub}.glb',
], { query: '?url', import: 'default' });
const landmarkPath = '/assets_raw/world/harbor/pilot/landmark-modules/';
const riparianPath = '/assets_raw/world/harbor/pilot/riparian-ash/';
const landmarkAnchors = { Route_CityGate: 'Gate_Stonework', Route_Mill: 'Mill_HalfTimber', Route_Ferry: 'Ferry_Launch' };
const landmarkLayouts = import.meta.glob<string>(
  '/assets_raw/world/harbor/pilot/landmark-modules/landmark-modules.json', { query: '?url', import: 'default' },
);
const ferryLayoutPath = '/assets_raw/world/harbor/pilot/shore-rescue/ferry-layout.json';
const wardrobePath = '/assets_raw/world/harbor/pilot/shore-wardrobe-candidates/';
const qualityPath = '/assets_raw/world/harbor/pilot/shore-quality/';
const wrathGoldPath = qualityPath + 'wrath-gold-core/wrath.glb';
const barbarianAxesPath = qualityPath + 'barbarian-axes/barbarian.glb';
const barbarianProfilePath = qualityPath + 'barbarian-profile/barbarian.glb';
const barbarianEmberPath = qualityPath + 'barbarian-ember/barbarian.glb';
const primaryPaladinPath = qualityPath + 'paladin-armor/paladin.glb';
const paladinShieldPath = qualityPath + 'paladin-shield/paladin.glb';
const tailoredNecromancerPath = qualityPath + 'necromancer-tailored-frostbone/necromancer.glb';
const tailoredHemPath = qualityPath + 'necromancer-tailored-hem/necromancer.glb';
const earlierMacePath = qualityPath + 'paladin.glb';
const earlierPaladinPath = '/assets_raw/world/harbor/pilot/tripo-heroes/paladin/paladin.glb';
const sharpeningPath = wardrobePath + 'gate-armorer-workbench/sharpening-station.glb';
const candidateLayouts = import.meta.glob<string>(
  '/assets_raw/world/harbor/pilot/shore-rescue/ferry-layout.json', { query: '?url', import: 'default' },
);

if (import.meta.env.DEV && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) {
  void startHarbor(field<HTMLCanvasElement>('stage'), state => {
    if (state.mode === 'error') status.value = state.message ?? '無法載入場景';
  }, () => {}, openInspection);
} else {
  status.value = '請從本機開發伺服器開啟';
}

function openInspection({scene, camera, shadows, aim, follow, showScenery, updateLandmarkOccluders, bridgeReviewProof}: Parameters<HarborInspection>[0]) {
  const controls = field<HTMLFieldSetElement>('controls');
  const motion = field<HTMLFieldSetElement>('motion');
  const wardrobe = field<HTMLFieldSetElement>('wardrobe');
  const ringControls = field<HTMLFieldSetElement>('ring-controls');
  const ringTier = selector('ring-tier');
  const ringWear = field<HTMLButtonElement>('ring-wear');
  const ringCloseup = input('ring-closeup');
  const effectControls = field<HTMLFieldSetElement>('effect-controls');
  const skill = selector('stage-skill');
  const strikeReplay = field<HTMLButtonElement>('stage-strike-replay');
  const strikeCancel = field<HTMLButtonElement>('stage-strike-cancel');
  const strikeStatus = field<HTMLOutputElement>('stage-strike-status');
  const wrathFinish = selector('stage-wrath-finish');
  const updateWrathFinish = () => { wrathFinish.disabled = skill.value !== 'druid' || !Object.hasOwn(candidateModels, wrathGoldPath); };
  updateWrathFinish();
  const creatureControls = field<HTMLFieldSetElement>('creature-controls');
  const comparison = field<HTMLFieldSetElement>('comparison');
  const evidence = field<HTMLOutputElement>('evidence');
  const asset = selector('asset');
  const candidate = selector('candidate');
  const clip = selector('clip');
  const gear = selector('gear');
  const landmarkMode = selector('landmark-mode');
  const foliageMode = selector('foliage-mode');
  const preview = new TransformNode('Inspection subject', scene);
  const shippedRoots = stageLandmarkRoots.map(name => scene.getTransformNodeByName(name) ?? scene.getMeshByName(name));
  const shippedWheel = identifyWheel(scene.getTransformNodeByName('Mill_Wheel') ?? scene.getMeshByName('Mill_Wheel'));
  const image = field<HTMLImageElement>('ref-image');
  const locations: Record<string, Vector3> = {
    gate: new Vector3(2.5, 0, -2),
    mill: new Vector3(millPatrolStart.x, 0, millPatrolStart.z),
    ferry: new Vector3(8.46, 0, 62.30),
  };
  const official = Object.values({...harborHeroes, ...harborCreatures, ...pagesMillEffects});
  const labels = ['野蠻人', '聖騎士', '刺客', '死靈法師', '德魯伊', '荊背獸', '骷髏',
    '斧弧', '骨矛', '地面預警', '聖擊', '穿刺', '荊籽'];
  asset.append(new Option('選擇正式資產', ''), ...official.map((item, index) => new Option(labels[index], item.id)));
  const candidateNames = Object.keys(candidateModels).filter(path => !path.startsWith(landmarkPath) && !path.startsWith(riparianPath)).sort();
  const usePublishedBarbarian = input('stage-published-barbarian');
  if (!Object.hasOwn(candidateModels, barbarianAxesPath)) {
    usePublishedBarbarian.checked = true;
    usePublishedBarbarian.disabled = true;
  }
  const labelCandidate = (path: string) => {
    if (path === barbarianAxesPath) return '野蠻人・雙斧候選';
    if (path === qualityPath + 'barbarian-ember/barbarian.glb') return '野蠻人・餘燼破斧候選';
    if (path === barbarianProfilePath) return '野蠻人・側辮與肩毛候選';
    if (path === barbarianEmberPath) return '野蠻人・餘燼破斧候選';
    if (path === paladinShieldPath) return '聖騎士・港衛紋章盾候選';
    if (path === tailoredNecromancerPath) return '死靈法師・修身外袍與霜骨杖候選';
    if (path === tailoredHemPath) return '死靈法師・修身外袍新袍底與霜骨杖候選';
    if (path === primaryPaladinPath) return '聖騎士・修訂銀甲與晨光權槌（驗收）';
    if (path === earlierMacePath) return '聖騎士・原銀甲與晨光權槌（比較）';
    if (path === earlierPaladinPath) return '聖騎士・前版（人工比對）';
    return path.split('/pilot/')[1];
  };
  candidate.append(new Option('選擇工作樹模型', ''), ...candidateNames.map(path =>
    new Option(labelCandidate(path), path)));
  candidate.disabled = candidateNames.length === 0;
  field<HTMLButtonElement>('default-layout').disabled = !candidateLayouts[ferryLayoutPath];
  const number = (id: string) => {
    const value = input(id).valueAsNumber;
    return Number.isFinite(value) ? value : 0;
  };
  let layout: ReturnType<typeof readStageLayout> = [];
  let props: Awaited<ReturnType<typeof mount>>[] = [];
  let foliage: typeof props = [];
  let activeFoliageMode: keyof typeof ferryFoliageModes = 'original';
  const worn = new Map<string, Awaited<ReturnType<typeof mount>>>();
  let ring: Awaited<ReturnType<typeof mount>> | undefined;
  let subject: Awaited<ReturnType<typeof mount>> | undefined;
  let wardrobeJob: string | undefined;
  let contactSet: Awaited<ReturnType<typeof mount>> | undefined;
  let actorPlacement: { position: Vector3; yaw: number } | undefined;
  let pairedCameraTarget: Vector3 | undefined;
  let companionMotion: AnimationGroup | undefined;
  let perchActive = false;
  let stageEffect: Awaited<ReturnType<typeof loadMillEffects>> | undefined;
  let cueEvidence: string | undefined;
  let animation: AnimationGroup | undefined;
  let referenceUrl: string | undefined;
  let frozenFrame: number | undefined;
  let run: ReturnType<typeof createStageRun> | undefined;
  let runStarted: number | undefined;
  let runEvidence: string | undefined;
  let runTrack: AnimationGroup | undefined;
  let fixedShot: { key: keyof typeof shoreReviewShots; proof: string; wheelAngle?: number; turnStarted?: number } | undefined;
  let fixedLadder: Awaited<ReturnType<typeof mount>> | undefined;
  const hashes = new Map<string, string>();
  let useModules = false;
  let shippedProof = '原始地標';
  let moduleProof = '';
  let modules: Awaited<ReturnType<typeof mount>>[] = [];
  let moduleWheel: ReturnType<typeof identifyWheel>;

  function frame() {
    const place = selector('place').value;
    const origin = locations[place];
    const view = selector('view').value;
    const scenery = Boolean(fixedShot) || view === 'game';
    showScenery(scenery);
    for (const root of shippedRoots) root?.setEnabled(!useModules);
    for (const item of modules) item.model.setEnabled(scenery && useModules);
    preview.setEnabled(!fixedShot);
    contactSet?.model.setEnabled(!fixedShot);
    for (const item of props) {
      item.model.setEnabled((Boolean(fixedShot) || view === 'game') && item.name !== contactSet?.name && item.name !== fixedLadder?.name);
    }
    syncFoliage(scenery);
    foliageMode.disabled = !eligibleFoliageOverlay();
    if (fixedShot) {
      const { eye, target } = shoreReviewShots[fixedShot.key];
      camera.mode = Camera.PERSPECTIVE_CAMERA;
      camera.position.copyFromFloats(eye[0], eye[1], eye[2]);
      aim(new Vector3(target[0], target[1], target[2]));
      reportFixedShot();
      return;
    }
    if (run) {
      drawRun(0, true);
      return;
    }
    preview.position.copyFrom(actorPlacement?.position ?? origin)
      .addInPlaceFromFloats(number('offset-x'), number('offset-y'), number('offset-z'));
    preview.rotation.y = (actorPlacement?.yaw ?? Math.PI) + number('heading') * Math.PI / 180;
    const target = new Vector3(origin.x, harborView.targetHeight,
      place === 'gate' ? harborView.targetZ : origin.z);
    const distance = harborView.targetZ - harborView.z;
    if (view === 'game') {
      const yaw = number('camera-heading') * Math.PI / 180;
      camera.mode = Camera.PERSPECTIVE_CAMERA;
      if (pairedCameraTarget) target.copyFrom(pairedCameraTarget);
      else if (place === 'gate') target.x = 0;
      camera.position.set(target.x - Math.sin(yaw) * distance,
        harborView.height + (place === 'gate' ? 0 : 0.75), target.z - Math.cos(yaw) * distance);
    } else {
      const aspect = camera.getEngine().getAspectRatio(camera);
      camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
      camera.orthoTop = 1.45;
      camera.orthoBottom = -1.45;
      camera.orthoRight = 1.45 * aspect;
      camera.orthoLeft = -1.45 * aspect;
      const yaw = preview.rotation.y - Math.PI + (view === 'side' ? -Math.PI / 2 : view === 'back' ? Math.PI : 0);
      target.set(preview.position.x, preview.position.y + 1.15, preview.position.z);
      camera.position.set(target.x - Math.sin(yaw) * distance, target.y, target.z - Math.cos(yaw) * distance);
    }
    aim(target);
    shadows.getShadowMap()?.resetRefreshCounter();
    report();
  }

  function report() {
    const gameCamera = selector('view').value === 'game';
    const visibleProps = gameCamera ? props.filter(item => item.name !== contactSet?.name) : [];
    const review = [subject, ...worn.values(), contactSet, ...visibleProps]
      .filter(item => item !== undefined);
    const view = selector('view').selectedOptions[0].text + (gameCamera ? '' : '（孤立主體補充）');
    const position = preview.position.asArray().map(value => value.toFixed(2)).join(', ');
    const phase = frozenFrame === undefined ? '' : `，影格 ${frozenFrame.toFixed(2)}（${number('position')}%）`;
    const eye = run ? ` · 眼點 (${camera.position.asArray().map(value => value.toFixed(2)).join(', ')})` : '';
    evidence.value = [
      ...review.map(item => `${item.name} · SHA-256 ${item.hash}`),
      ...(gameCamera ? [landmarksProof() + foliageProof()] : []),
      ...(cueEvidence ? [cueEvidence] : []),
      `${view} · 位置 ${position} · ${gear.selectedOptions[0].text} · ${runEvidence ?? `轉身 ${number('heading')}° · 鏡頭 ${number('camera-heading')}°${animation ? ` · 姿勢 ${animation.name}${phase}` : ''}`}${eye}`,
    ].join(' ｜ ');
  }

  async function mount(file: Blob, name: string, root: TransformNode | null, visible = true, placements?: readonly StageTransform[]) {
    const { bytes, hash } = await readStageGlb(file);
    const container = await loadHarborModelContainer(scene, bytes);
    if (scene.isDisposed) {
      container.dispose();
      throw new Error('試演場景已關閉');
    }
    if (!container.meshes.some(mesh => mesh.getTotalVertices() > 0)) {
      container.dispose();
      throw new Error('模型不包含可顯示網格');
    }
    const model = new TransformNode(name, scene);
    model.parent = root;
    model.setEnabled(visible);
    container.addAllToScene();
    if (placements) {
      const roots = [container.rootNodes, ...placements.slice(1).map(() =>
        container.instantiateModelsToScene(undefined, false, { doNotInstantiate: false }).rootNodes)];
      for (const [index, placement] of placements.entries()) {
        const pivot = new TransformNode(`${name} ${index + 1}`, scene);
        pivot.parent = model;
        pivot.position.set(...placement.position);
        pivot.rotation.y = placement.yaw;
        pivot.scaling.setAll(placement.scale);
        for (const node of roots[index]) node.parent = pivot;
      }
    } else {
      for (const node of container.rootNodes) node.parent = model;
    }
    const meshes = model.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
    const casters: typeof meshes = [];
    for (const mesh of meshes) {
      if (mesh.name.startsWith('FerryAtmosphere_')) {
        mesh.applyFog = false;
        continue;
      }
      mesh.receiveShadows = true;
      shadows.addShadowCaster(mesh, false);
      casters.push(mesh);
    }
    return {
      name, hash, model, skeletons: container.skeletons,
      clips: container.animationGroups.filter(group => group.to > group.from),
      dispose() {
        for (const mesh of casters) shadows.removeShadowCaster(mesh, false);
        container.dispose();
        model.dispose();
      },
    };
  }

  async function busy(work: () => Promise<void> | void) {
    controls.disabled = motion.disabled = wardrobe.disabled = comparison.disabled =
      effectControls.disabled = creatureControls.disabled = ringControls.disabled = true;
    status.value = '載入模型';
    try {
      await work();
      status.value = '場景已就緒';
    } catch (error) {
      finishStrike?.('試演未能完成 · 姿勢已復原');
      status.value = error instanceof Error ? error.message : String(error);
    } finally {
      controls.disabled = comparison.disabled = effectControls.disabled = creatureControls.disabled = false;
      selector('perch-pose').disabled = !perchActive;
      motion.disabled = !subject?.clips.length;
      updateWardrobe();
      updateRingControls();
      if (advanceStrike) lockStrikeControls();
      frame();
    }
  }

  function clearSubjectPose() {
    finishStrike?.('已停止');
    stopRun();
    leaveFixedShot();
    if (ringCloseup.checked) subject?.model.getChildTransformNodes().find(node => node.name === 'Gear_offhand')?.setEnabled(true);
    ringCloseup.checked = false;
    contactSet?.dispose();
    contactSet = undefined;
    stageEffect?.dispose();
    stageEffect = undefined;
    cueEvidence = undefined;
    actorPlacement = undefined;
    pairedCameraTarget = undefined;
    companionMotion = undefined;
    perchActive = false;
    selector('perch-pose').disabled = true;
  }

  function clearSubject() {
    clearSubjectPose();
    for (const model of worn.values()) model.dispose();
    worn.clear();
    ring?.dispose();
    ring = undefined;
    wardrobeJob = undefined;
    subject?.dispose();
    subject = animation = undefined;
    frozenFrame = undefined;
  }

  const currentRingFit = () => stageRingFit(wardrobeJob ?? subject?.name.replace(/^harbor-hero-/, '') ?? '');
  function updateRingControls() {
    const grip = stageRingGrip(subject?.skeletons[0]);
    ringControls.disabled = !grip;
    ringWear.textContent = ring ? '卸下指環' : '穿戴指環';
    ringWear.setAttribute('aria-pressed', String(Boolean(ring)));
    field<HTMLOutputElement>('ring-evidence').value = grip
      ? `${ringTier.selectedOptions[0].text}・${ring ? '已穿戴 Grip_L' : '未穿戴'}・兩階共用原件 SHA-256 ${ring?.hash ?? stageRingSha}`
      : '';
  }
  ringTier.onchange = updateRingControls;
  ringCloseup.onchange = () => {
    const offhand = subject?.model.getChildTransformNodes().find(node => node.name === 'Gear_offhand');
    offhand?.setEnabled(!ringCloseup.checked);
    frame();
  };
  ringWear.onclick = () => void busy(async () => {
    if (ring) {
      ring.dispose();
      ring = undefined;
      return;
    }
    const grip = stageRingGrip(subject?.skeletons[0]);
    if (!grip) throw new Error('本體缺少蒙皮左手骨 Grip_L');
    const wearable = await mount(await fetchModel(harborMillEffects.ring.url), 'Briar Band', grip);
    if (wearable.hash !== stageRingSha) {
      wearable.dispose();
      throw new Error('指環 GLB 與封存原件的 SHA-256 不一致');
    }
    seatStageRing(wearable.model, grip, currentRingFit());
    ring = wearable;
  });

  function frameRing() {
    if (fixedShot || !ringCloseup.checked) return;
    const grip = stageRingGrip(subject?.skeletons[0]);
    if (!grip) return;
    const target = stageRingCenter(grip, currentRingFit());
    const span = 0.155;
    const aspect = camera.getEngine().getAspectRatio(camera);
    const yaw = preview.rotation.y + (number('camera-heading') - 62) * Math.PI / 180;
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    camera.orthoTop = span;
    camera.orthoBottom = -span;
    camera.orthoRight = span * aspect;
    camera.orthoLeft = -span * aspect;
    camera.position.copyFrom(target).addInPlaceFromFloats(0.50 * Math.sin(yaw), 0.23, 0.50 * Math.cos(yaw));
    aim(target);
  }

  async function editSubject(file: Blob, name: string, job?: string) {
    const next = await mount(file, name, preview);
    clearSubject();
    setStageSubject(next, job);
  }

  function setStageSubject(next: typeof subject, job?: string) {
    subject = next;
    wardrobeJob = job;
    const clips = subject?.clips ?? [];
    clip.replaceChildren(...clips.map((group, index) => new Option(group.name, String(index))));
    clip.value = String(Math.max(0, clips.findIndex(group => group.name === 'Idle')));
    animation = undefined;
    frozenFrame = undefined;
    gear.value = 'primary';
    equipGear();
    activateClip();
  }

  const garments = [
    { id: 'vest', name: '旅裝背心 G14', file: 'g14-vest.glb' },
    { id: 'boots', name: '河灘靴 G15', file: 'g15-boots.glb' },
  ];
  function wardrobeModel(file: string) {
    const path = wardrobePath + wardrobeJob + '/' + file;
    return Object.hasOwn(candidateModels, path) ? candidateModels[path] : undefined;
  }
  function updateWardrobe() {
    wardrobe.disabled = !wardrobeJob;
    for (const item of garments) {
      const button = field<HTMLButtonElement>(item.id);
      button.disabled = !wardrobeModel(item.file);
      const equipped = worn.has(item.id);
      button.textContent = (equipped ? '卸下' : '穿') + item.name;
      button.setAttribute('aria-pressed', String(equipped));
    }
  }
  for (const item of garments) {
    field(item.id).onclick = () => void busy(async () => {
      const old = worn.get(item.id);
      if (old) {
        old.dispose();
        worn.delete(item.id);
        return;
      }
      const source = wardrobeModel(item.file);
      const skeleton = subject?.skeletons[0];
      if (!source || !skeleton) throw new Error('本體或對應體型的衣靴缺少骨架');
      const wearable = await mount(await fetchModel(await source()), wardrobeJob + '/' + item.file, preview);
      try {
        linkStageWardrobe(skeleton, wearable.skeletons);
        worn.set(item.id, wearable);
      } catch (error) {
        wearable.dispose();
        throw error;
      }
    });
  }

  function equipGear() {
    const current = subject?.model.getDescendants();
    current?.find(node => node.name === 'Gear_primary')?.setEnabled(gear.value === 'primary');
    current?.find(node => node.name === 'Gear_alternate')?.setEnabled(gear.value === 'alternate');
    frame();
  }

  function activateClip() {
    stopRun();
    leaveFixedShot();
    animation?.stop(true);
    animation = subject?.clips[Number(clip.value)];
    input('position').value = '0';
    seek();
  }

  function seek() {
    if (!animation || !input('position').reportValidity()) return;
    if (!animation.isStarted) animation.start(true);
    animation.pause();
    frozenFrame = animation.from + (animation.to - animation.from) * number('position') / 100;
    animation.goToFrame(frozenFrame);
    if (companionMotion) {
      if (!companionMotion.isStarted) companionMotion.start(true);
      companionMotion.pause();
      companionMotion.goToFrame(companionMotion.from + (companionMotion.to - companionMotion.from) * number('position') / 100);
    }
    frame();
  }

  async function officialAsset(id: string) {
    const selected = official.find(item => item.id === id);
    if (!selected) return;
    await editSubject(await fetchModel(selected.url), selected.id, selected.id === harborHeroes.barbarian.id ? 'barbarian' : undefined);
  }

  async function fetchModel(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`模型載入失敗 HTTP ${response.status}`);
    return response.blob();
  }

  asset.onchange = () => void busy(async () => {
    await officialAsset(asset.value);
    candidate.value = '';
    input('local-asset').value = '';
  });
  candidate.onchange = () => void busy(async () => {
    const path = candidate.value;
    if (!Object.hasOwn(candidateModels, path)) return;
    await editSubject(await fetchModel(await candidateModels[path]()), path.split('/pilot/')[1], stageWardrobeJob(path));
    asset.value = '';
    input('local-asset').value = '';
  });
  input('local-asset').onchange = () => {
    const [file] = input('local-asset').files ?? [];
    if (!file) return;
    void busy(async () => {
      await editSubject(file, file.name);
      asset.value = '';
      candidate.value = '';
    });
  };
  field('clear-subject').onclick = () => {
    clearSubject();
    asset.value = candidate.value = input('local-asset').value = '';
    clip.replaceChildren();
    motion.disabled = true;
    updateWardrobe();
    updateRingControls();
    frame();
  };
  for (const id of ['place', 'view', 'heading', 'camera-heading', 'offset-x', 'offset-y', 'offset-z']) {
    field(id).onchange = () => { if (run) activateClip(); else frame(); };
  }
  gear.onchange = () => {
    if (stageEffect) {
      stageEffect.dispose();
      stageEffect = undefined;
      cueEvidence = undefined;
      status.value = '已更換武器。點出手或命中以檢查新武器的軌跡。';
    }
    equipGear();
  };
  clip.onchange = activateClip;
  field('seek').onclick = seek;
  field('play').onclick = () => {
    if (run) activateClip();
    if (!animation) return;
    animation.restart();
    companionMotion?.restart();
    frozenFrame = undefined;
    report();
  };
  field('pause').onclick = () => {
    if (runStarted !== undefined) {
      runStarted = undefined;
      runTrack?.pause();
      return;
    }
    if (!animation) return;
    animation.pause();
    companionMotion?.pause();
    frozenFrame = animation.getCurrentFrame();
    input('position').value = ((frozenFrame - animation.from) / (animation.to - animation.from) * 100).toFixed(1);
    report();
  };

  function stopRun() {
    runTrack?.stop(true);
    run = runTrack = runStarted = runEvidence = undefined;
  }
  function drawRun(seconds: number, reset: boolean) {
    if (!run) return;
    preview.position.set(run.position.x, 0, run.position.z);
    preview.rotation.y = run.rotation.y;
    camera.mode = Camera.PERSPECTIVE_CAMERA;
    follow(run.position, seconds, reset);
    report();
  }
  function runFrame(timeMs: number, freeze: boolean) {
    const state = run!.advance(timeMs);
    const name = harborLocomotionClip(state.walking);
    const next = subject?.clips.find(group => group.name === name);
    if (next !== runTrack) {
      playHarborClip(runTrack, next, true);
      runTrack = next;
    }
    if (freeze && runTrack) {
      const rate = runTrack.targetedAnimations[0]?.animation.framePerSecond ?? 60;
      const frame = runTrack.from + state.clipSeconds * rate % (runTrack.to - runTrack.from);
      runTrack.pause();
      runTrack.goToFrame(frame);
    }
    const heading = run!.rotation.y * 180 / Math.PI;
    runEvidence = `世界移動 · ${state.phase} ${state.elapsedMs} ms · ${name} · 朝向 ${heading.toFixed(0)}° · ${state.walking ? '移動' : '0 m/s'}`;
    if (state.done) runStarted = undefined;
  }
  function startRun(snap?: keyof typeof stageRunMoments) {
    if (!subject || !['Idle', 'Run'].every(name => subject!.clips.some(group => group.name === name))) {
      status.value = '請先選擇具備 Idle／Run 的角色模型';
      return;
    }
    stopRun();
    leaveFixedShot();
    animation?.stop(true);
    animation = undefined;
    frozenFrame = undefined;
    companionMotion?.stop(true);
    companionMotion = undefined;
    contactSet?.dispose();
    contactSet = undefined;
    stageEffect?.dispose();
    stageEffect = undefined;
    cueEvidence = undefined;
    actorPlacement = pairedCameraTarget = undefined;
    perchActive = false;
    selector('perch-pose').disabled = true;
    selector('place').value = 'mill';
    selector('view').value = 'game';
    run = createStageRun();
    if (snap) {
      const timeMs = stageRunMoments[snap];
      for (let elapsed = 100; elapsed < timeMs; elapsed += 100) run.advance(elapsed);
      runFrame(timeMs, true);
    } else {
      runStarted = performance.now();
      runFrame(0, false);
    }
    frame();
  }
  field('run-replay').onclick = () => startRun();
  field('run-sample').onclick = () => startRun(selector('run-moment').value as keyof typeof stageRunMoments);
  field('run-exit').onclick = activateClip;

  function leaveFixedShot() {
    if (fixedShot?.key === 'millWheel') setWheelAngle(0);
    fixedShot = undefined;
    fixedLadder?.dispose();
    fixedLadder = undefined;
  }

  async function reviewHash(url: string) {
    let hash = hashes.get(url);
    if (!hash) {
      hash = (await readStageGlb(await fetchModel(url))).hash;
      hashes.set(url, hash);
    }
    return `${url.split('/').at(-1)} · SHA-256 ${hash}`;
  }

  function identifyWheel(node: TransformNode | null | undefined) {
    if (node) return { node, baseline: node.rotationQuaternion?.clone() ?? Quaternion.FromEulerVector(node.rotation) };
  }

  function activeWheel() {
    return useModules ? moduleWheel : shippedWheel;
  }

  function setWheelAngle(radians: number) {
    const wheel = activeWheel();
    if (!wheel) throw new Error('找不到受評版本的水輪軸');
    wheel.node.rotationQuaternion = wheel.baseline.clone();
    wheel.node.rotate(Axis.X, radians);
  }

  function reportFixedShot() {
    if (!fixedShot) return;
    const { eye, target } = shoreReviewShots[fixedShot.key];
    const { wheelAngle, turnStarted, proof } = fixedShot;
    const wheel = wheelAngle === undefined ? '' : ` ｜ Mill_Wheel · 局部 X +${wheelAngle.toFixed(2)} rad · 固定軸心`;
    const progress = turnStarted !== undefined && wheelAngle !== undefined
      ? ` · ${wheelAngle === 2 * Math.PI ? '完成一圈' : '轉動中'} ${(wheelAngle / millReviewSpeed).toFixed(2)}／${millReviewTurnSeconds.toFixed(2)} 秒` : '';
    evidence.value = `正式港口場景 · 固定取景 · 眼點 (${eye.join(', ')}) · 目標 (${target.join(', ')}) · ${proof}${wheel}${progress} ｜ ${landmarksProof()}${foliageProof()}`;
  }

  function landmarksProof() {
    return useModules ? moduleProof : shippedProof;
  }

  landmarkMode.onchange = () => void busy(async () => {
    try {
      const next = landmarkMode.value === 'modules';
      shippedProof = '原始地標 · ' + await reviewHash(harborAssets.landmarks.url);
      if (next === useModules) return;
      if (next && modules.length === 0) await mountLandmarkModules();
      if (fixedShot?.wheelAngle !== undefined) setWheelAngle(0);
      useModules = next;
      updateLandmarkOccluders(next ? modules.flatMap(item => item.model.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0)) : []);
      if (fixedShot?.wheelAngle !== undefined) setWheelAngle(fixedShot.wheelAngle);
    } finally {
      landmarkMode.value = useModules ? 'modules' : 'original';
    }
  });

  async function mountLandmarkModules() {
    const readManifest = landmarkLayouts[landmarkPath + 'landmark-modules.json'];
    if (!readManifest) throw new Error('工作樹缺少 landmark-modules.json');
    const placements = readStageLandmarkLayout(await (await fetchModel(await readManifest())).text());
    const blobs = await Promise.all(placements.map(place => readCandidate(landmarkPath + place.asset)));
    const loaded: typeof modules = [];
    try {
      if (!shippedRoots.every(Boolean) || !shippedWheel) throw new Error('正式地標缺少三個替換根或水輪軸');
      for (const [index, place] of placements.entries()) {
        const item = await mount(blobs[index], place.asset, null, false);
        loaded.push(item);
        if (item.hash !== place.sha256) throw new Error(`地標雜湊不符：${place.asset}`);
        item.model.position.set(...place.position);
        item.model.rotation.y = Math.PI;
        const original = shippedRoots[index]!;
        const node = item.model.getChildTransformNodes().find(child => child.name === place.root);
        const anchorName = landmarkAnchors[place.root];
        // Babylon represents multi-material glTF meshes as one child mesh per primitive.
        const isAnchor = ({ name }: { name: string }) => name === anchorName || name === anchorName + '_primitive0';
        const originalAnchor = original.getChildMeshes().find(isAnchor);
        const candidateAnchor = node?.getChildMeshes().find(isAnchor);
        originalAnchor?.computeWorldMatrix(true);
        candidateAnchor?.computeWorldMatrix(true);
        if (!originalAnchor || !candidateAnchor || Vector3.Distance(
          originalAnchor.getBoundingInfo().boundingBox.centerWorld, candidateAnchor.getBoundingInfo().boundingBox.centerWorld,
        ) > 0.005) {
          throw new Error(`地標定位未對齊：${place.asset}`);
        }
      }
      const wheel = identifyWheel(loaded.flatMap(item => item.model.getChildTransformNodes()).find(node => node.name === 'Mill_Wheel'));
      if (!wheel || Vector3.Distance(wheel.node.computeWorldMatrix(true).getTranslation(),
        shippedWheel.node.computeWorldMatrix(true).getTranslation()) > 0.005) {
        throw new Error('模組化磨坊水輪軸與正式水輪未對齊');
      }
      modules = loaded;
      moduleWheel = wheel;
      moduleProof = '模組化地標 · ' + modules.map(({ name, hash }) => `${name} · SHA-256 ${hash}`).join(' ｜ ');
    } catch (error) {
      loaded.forEach(item => item.dispose());
      throw error;
    }
  }

  field('fixed-go').onclick = () => void busy(async () => {
    const selection = selector('fixed-shot').selectedOptions[0];
    const [key, sample] = selection.value.split(':') as [keyof typeof shoreReviewShots, string | undefined];
    let proof: string;
    let wheelAngle: number | undefined;
    let turnStarted: number | undefined;
    if (key === 'bankLadder') {
      const file = 'shore-bank-ladder.glb';
      if (!fixedLadder) {
        const placement = (await readCandidateLayout()).find(prop => prop.asset === 'shore-bank-ladder');
        if (!placement) throw new Error('渡口配置缺少短梯');
        const bytes = await readCandidate(ferryLayoutPath.replace('ferry-layout.json', file));
        leaveFixedShot();
        fixedLadder = await mount(bytes, file, null);
        fixedLadder.model.position.set(...placement.position);
        fixedLadder.model.rotation.y = placement.yaw;
        fixedLadder.model.scaling.setAll(placement.scale);
      }
      const ladder = fixedLadder.clips.find(clip => clip.name === 'Lower_Bank_Ladder');
      if (!ladder) {
        leaveFixedShot();
        throw new Error('短梯缺少 Lower_Bank_Ladder 動作');
      }
      const progress = ladderReviewFractions[Number(sample)];
      const at = ladderReviewFrame(ladder.from, ladder.to, progress);
      if (!ladder.isStarted) ladder.start(true);
      ladder.pause();
      ladder.goToFrame(at);
      proof = `${selection.text} · ${ladder.name} ${Math.round(progress * 100)}%／影格 ${at.toFixed(2)} · ${file} · SHA-256 ${fixedLadder.hash}`;
    } else {
      shippedProof = '原始地標 · ' + await reviewHash(harborAssets.landmarks.url);
      leaveFixedShot();
      proof = selection.text;
      if (key === 'millWheel') {
        const fullTurn = sample === 'turn';
        wheelAngle = fullTurn ? 0 : millReviewRotation(millReviewSeconds[Number(sample)]);
        setWheelAngle(wheelAngle);
        if (fullTurn) turnStarted = performance.now();
      } else proof += ' · ' + (bridgeReviewProof ?? await reviewHash(harborAssets.road.url));
    }
    stopRun();
    fixedShot = { key, proof, wheelAngle, turnStarted };
  });
  field('fixed-exit').onclick = () => {
    leaveFixedShot();
    frame();
  };
  input('layout').onchange = () => void busy(async () => {
    const [file] = input('layout').files ?? [];
    if (file) layout = readStageLayout(await file.text());
  });
  field('default-layout').onclick = () => void busy(async () => {
    const next = await readCandidateLayout();
    const prefix = ferryLayoutPath.slice(0, ferryLayoutPath.lastIndexOf('/') + 1);
    await placeProps(next, async name => {
      const source = candidateModels[prefix + name];
      if (!source) throw new Error(`工作樹缺少配置中的 ${name}`);
      return fetchModel(await source());
    });
    layout = next;
  });
  async function readCandidateLayout() {
    const readLayout = candidateLayouts[ferryLayoutPath];
    if (!readLayout) throw new Error('工作樹缺少渡口配置');
    return readStageLayout(await (await fetchModel(await readLayout())).text());
  }
  async function readCandidate(path: string) {
    const getUrl = candidateModels[path];
    if (!getUrl) throw new Error(`工作樹缺少 ${path.split('/pilot/')[1]}`);
    return fetchModel(await getUrl());
  }

  function eligibleFoliageOverlay() {
    const overlay = props.find(item => item.name === 'ferry-lookdev.glb' && item.hash === ferryFoliage.overlay);
    return overlay?.model.getChildTransformNodes().some(node => node.name === ferryFoliage.original) ? overlay : undefined;
  }

  function isActiveFoliage(name: string) {
    return ferryFoliageModes[activeFoliageMode].assets.some(asset => asset.name === name);
  }

  function foliageProof() {
    if (!eligibleFoliageOverlay()) return '';
    if (activeFoliageMode === 'original') return ' ｜ 渡口原始植被';
    const assets = foliage.filter(item => isActiveFoliage(item.name));
    return ' ｜ 渡口 3 棵梣樹／18 片原灌木 · ' + assets.map(item => `${item.name} · SHA-256 ${item.hash}`).join(' ｜ ');
  }

  function syncFoliage(scenery: boolean) {
    for (const item of foliage) item.model.setEnabled(scenery && isActiveFoliage(item.name));
  }

  foliageMode.onchange = () => void busy(async () => {
    try {
      const overlay = eligibleFoliageOverlay();
      if (!overlay) throw new Error('請先載入 04a87c02 暖岸渡口配置');
      const mode = foliageMode.value as keyof typeof ferryFoliageModes;
      if (!Object.hasOwn(ferryFoliageModes, mode)) throw new Error('渡口植被選項無效');
      const next = ferryFoliageModes[mode];
      const affected = new Set([...ferryFoliageModes[activeFoliageMode].hiddenRoots, ...next.hiddenRoots]);
      const original = [...affected].map(name => {
        const node = overlay.model.getChildTransformNodes().find(child => child.name === name);
        if (!node) throw new Error(`暖岸渡口缺少植被節點：${name}`);
        return node;
      });
      const pending = next.assets.filter(asset => !foliage.some(item => item.name === asset.name));
      const files = await Promise.all(pending.map(item => readCandidate(riparianPath + item.name)));
      const loaded: typeof foliage = [];
      try {
        for (const [index, item] of pending.entries()) {
          const model = await mount(files[index], item.name, null, false, item.placements);
          loaded.push(model);
          if (model.hash !== item.sha) throw new Error(`植被雜湊不符：${item.name}`);
        }
      } catch (error) {
        for (const item of loaded) item.dispose();
        throw error;
      }
      foliage.push(...loaded);
      // Keep drawing the current mode while the candidate draw and shadow shaders compile.
      const sources = foliage.filter(item => next.assets.some(asset => asset.name === item.name))
        .flatMap(item => item.model.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0 && !mesh.isAnInstance));
      await presentStageModels(
        () => sources.map(mesh => mesh.isReady(true)).every(Boolean),
        () => new Promise(resolve => { scene.onAfterRenderObservable.addOnce(() => resolve()); }),
        () => {
          for (const node of original) node.setEnabled(!next.hiddenRoots.some(name => name === node.name));
          activeFoliageMode = mode;
          syncFoliage(Boolean(fixedShot) || selector('view').value === 'game');
          shadows.getShadowMap()?.resetRefreshCounter();
        },
      );
    } finally {
      foliageMode.value = activeFoliageMode;
    }
  });

  function clearFoliage() {
    for (const item of foliage) item.dispose();
    foliage = [];
    foliageMode.value = 'original';
    activeFoliageMode = 'original';
  }
  async function candidateOrOfficial(path: string, url: string) {
    const source = candidateModels[path];
    return source
      ? { file: await fetchModel(await source()), name: path.split('/pilot/')[1] }
      : { file: await fetchModel(url), name: url.split('/').at(-1)! };
  }
  async function stageHero(job: HarborJob, publishedBarbarian = false) {
    if (job === 'barbarian') {
      return publishedBarbarian
        ? { file: await fetchModel(harborHeroes.barbarian.url), name: 'barbarian-tripo.glb' }
        : { file: await readCandidate(barbarianAxesPath), name: barbarianAxesPath.split('/pilot/')[1] };
    }
    if (job === 'paladin') {
      return { file: await readCandidate(primaryPaladinPath), name: primaryPaladinPath.split('/pilot/')[1] };
    }
    return candidateOrOfficial(`/assets_raw/world/harbor/pilot/tripo-heroes/${job}/${job}.glb`, harborHeroes[job].url);
  }
  function stageBriarback() {
    return candidateOrOfficial('/assets_raw/world/harbor/pilot/tripo-briarback/briarback.glb', harborCreatures.enemy.url);
  }
  function selectAction(action: string) {
    const index = subject?.clips.findIndex(group => group.name === action);
    if (index === undefined || index < 0) throw new Error(`找不到 ${action} 動作`);
    clip.value = String(index);
    activateClip();
  }
  function contactPreset(place: string, keepSubjectSelection = false) {
    selector('place').value = place;
    selector('view').value = 'game';
    for (const axis of ['heading', 'camera-heading', 'offset-x', 'offset-y', 'offset-z']) input(axis).value = '0';
    if (!keepSubjectSelection) asset.value = candidate.value = input('local-asset').value = '';
  }

  let advanceStrike: (() => void) | undefined;
  let finishStrike: ((message: string) => void) | undefined;
  function lockStrikeControls() {
    controls.disabled = motion.disabled = wardrobe.disabled = comparison.disabled =
      creatureControls.disabled = ringControls.disabled = true;
    skill.disabled = wrathFinish.disabled = strikeReplay.disabled = true;
    for (const id of ['stage-launch', 'stage-hit', 'align-stage-grip', 'stage-published-barbarian']) {
      field<HTMLInputElement>(id).disabled = true;
    }
    strikeCancel.disabled = false;
  }

  function unlockStrikeControls() {
    controls.disabled = comparison.disabled = creatureControls.disabled = skill.disabled = strikeReplay.disabled = false;
    motion.disabled = !subject?.clips.length;
    for (const id of ['stage-launch', 'stage-hit', 'align-stage-grip', 'stage-published-barbarian']) {
      field<HTMLInputElement>(id).disabled = id === 'stage-published-barbarian' && !candidateModels[barbarianAxesPath];
    }
    strikeCancel.disabled = true;
    updateWrathFinish();
    updateWardrobe();
    updateRingControls();
  }

  async function stageSkill(phase: 'launch' | 'hit' | 'replay') {
    const selected = skill.value;
    const warning = selected === 'warning';
    const job = (warning ? 'barbarian' : selected) as HarborJob;
    const align = input('align-stage-grip').checked;
    strikeStatus.value = '';
    const replay = phase === 'replay';
    const fromSameJob = !warning && wardrobeJob === job;
    const selectedGear = fromSameJob ? gear.value : 'primary';
    const currentPublished = subject?.name === harborHeroes.barbarian.id || subject?.name === 'barbarian-tripo.glb';
    const source = stageSkillActorSource(job, usePublishedBarbarian.checked, warning ? undefined : wardrobeJob, currentPublished);
    const ranged = MILL_ATTACKS[job].ranged;
    const windupMs = warning ? MILL_COMBAT.warningMs : ranged ? MILL_COMBAT.rangedWindupMs : MILL_COMBAT.meleeWindupMs;
    const cue = millEffectCue(job, windupMs);
    const id = warning ? 'warning' : cue.id;
    const effect = pagesMillEffects[id];
    const effectCandidate = id === 'wrath' && wrathFinish.value === 'gold'
      ? wrathGoldPath : qualityPath + effect.url.split('/').at(-1);
    const [hero, enemy, geometry] = await Promise.all([
      source === 'keep' ? undefined : stageHero(job, source === 'published'), stageBriarback(),
      candidateOrOfficial(effectCandidate, effect.url),
    ]);
    const { bytes, hash } = await readStageGlb(geometry.file);
    const actor = warning ? enemy : hero;
    const target = warning ? hero! : enemy;
    const home = {
      placement: actorPlacement, cameraTarget: pairedCameraTarget, clip: clip.value, gear: gear.value,
      percent: input('position').value, playing: animation?.isPlaying, frame: animation?.getCurrentFrame(),
    };
    const temporary = replay && actor ? await mount(actor.file, actor.name, preview, false) : undefined;
    let restoreSubject: (() => void) | undefined;
    if (temporary) {
      clearSubjectPose();
      const previous = { subject, job: wardrobeJob, ring, worn: [...worn] };
      const parked = [previous.subject, ...worn.values(), ring];
      for (const item of parked) item?.model.setEnabled(false);
      animation?.stop(true);
      worn.clear();
      ring = undefined;
      temporary.model.setEnabled(true);
      setStageSubject(temporary, warning ? undefined : job);
      restoreSubject = () => {
        animation?.stop(true);
        temporary.dispose();
        for (const item of parked) item?.model.setEnabled(true);
        for (const [id, item] of previous.worn) worn.set(id, item);
        ring = previous.ring;
        setStageSubject(previous.subject, previous.job);
      };
    } else if (actor) await editSubject(actor.file, actor.name, warning ? undefined : job);
    else clearSubjectPose();
    let proof = '';
    if (replay) {
      finishStrike = message => {
        advanceStrike = finishStrike = undefined;
        stageEffect?.dispose();
        stageEffect = undefined;
        contactSet?.dispose();
        contactSet = undefined;
        restoreSubject?.();
        actorPlacement = home.placement;
        pairedCameraTarget = home.cameraTarget;
        gear.value = home.gear;
        clip.value = home.clip;
        equipGear();
        activateClip();
        input('position').value = home.percent;
        seek();
        if (home.frame !== undefined) animation?.goToFrame(home.frame);
        if (home.playing) {
          animation?.play();
          frozenFrame = undefined;
        }
        cueEvidence = proof ? `${proof} · ${message}` : undefined;
        strikeStatus.value = message;
        unlockStrikeControls();
        frame();
      };
    }
    if (!warning) {
      gear.value = selectedGear;
      equipGear();
    }
    contactSet = await mount(target.file, target.name, null);
    contactSet.model.getDescendants().find(node => node.name === 'Gear_alternate')?.setEnabled(false);
    if (!replay) contactPreset('mill', source === 'keep');
    const origin = replay ? locations[selector('place').value] : locations.mill;
    const offset = new Vector3(0.82, 0, 0.57).scale(ranged ? 3.1 : 1.30);
    const shifts = new Vector3(number('offset-x'), number('offset-y'), number('offset-z'));
    const attackerPosition = origin.subtract(offset.scale(0.5));
    const from = attackerPosition.add(shifts);
    const to = origin.add(offset.scale(0.5));
    to.addInPlace(shifts);
    const yaw = Math.atan2(offset.x, offset.z);
    actorPlacement = { position: attackerPosition, yaw: yaw - number('heading') * Math.PI / 180 };
    if (replay) pairedCameraTarget = home.cameraTarget;
    contactSet.model.position.copyFrom(to);
    contactSet.model.rotation.y = Math.PI + yaw;
    stageEffect = await loadMillEffects(scene, { id, bytes });
    const time = replay ? 0 : phase === 'hit' ? windupMs : warning ? 0 : cue.launchMs + 24;
    selectAction('Action');
    const frameRate = animation?.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    const speed = !warning && align && hasWeaponSweep(job) ? meleeActionSpeed(job, windupMs) : 1;
    const actionSeconds = warning ? time / windupMs * 14 / 30 : time * speed / 1000;
    const duration = animation ? animation.to - animation.from : 1;
    input('position').value = String(Math.min(100, 100 * actionSeconds * frameRate / duration));
    seek();
    const hit = contactSet.clips.find(group => group.name === (phase === 'hit' ? 'Hit' : 'Idle'));
    if (hit) {
      hit.start(true);
      hit.pause();
      hit.goToFrame(hit.from);
    }
    cueEvidence = `${geometry.name} · SHA-256 ${hash} · ${phase === 'hit' ? '命中' : '出手'} ${time} ms · ${effect.nodes.join(' / ')}`;
    if (warning) {
      stageEffect.showWarning(to, MILL_COMBAT.warningRadius);
      cueEvidence += ` ｜ 地面事件圓心 (${to.x.toFixed(2)}, 0.02, ${to.z.toFixed(2)}) · 半徑 ${MILL_COMBAT.warningRadius.toFixed(2)} m`;
    }
    const nodes = subject?.model.getChildTransformNodes();
    const gripR = nodes?.find(node => node.name === 'Grip_R');
    const gripL = nodes?.find(node => node.name === 'Grip_L');
    const weapon = nodes?.find(node => node.name === 'Gear_' + gear.value);
    if (!warning && (!gripR || !gripL || !weapon || !weapon.isEnabled() || !weapon.isDescendantOf(gripR))) {
      throw new Error('候選英雄缺少可見的右手武器或 Grip_L');
    }
    const sample = !warning && hasWeaponSweep(job) && subject ? weaponSweepSampler(subject.model, job) : undefined;
    if (!warning) {
      stageEffect.strike(job, from, to, windupMs, align ? sample : undefined);
      if (phase === 'hit') stageEffect.landStrike(to);
      stageEffect.update(time);
    }
    if (replay && animation) {
      const lead = animation;
      const effectPlayback = stageEffect;
      const effectRoot = scene.transformNodes.filter(node => node.name === `Mill effect ${id}`).at(-1)!;
      const reaction = contactSet.clips.find(group => group.name === 'Hit');
      const reactionFps = reaction?.targetedAnimations[0]?.animation.framePerSecond ?? 60;
      const reactionMs = reaction ? (reaction.to - reaction.from) * 1000 / reactionFps : 0;
      const actionMs = warning ? windupMs : duration * 1000 / (speed * frameRate);
      const end = Math.max(actionMs, windupMs + reactionMs);
      const launch = warning ? 0 : Math.min(windupMs - 1, cue.launchMs + 24);
      const tick = stageSkillClock(launch, windupMs);
      proof = `${geometry.name} · SHA-256 ${hash} · ${subject?.name} · SHA-256 ${subject?.hash}${weapon ? ` · ${weapon.name}` : ''}`;
      let started: number | undefined;
      advanceStrike = () => {
        const now = performance.now();
        started ??= now;
        const { elapsedMs, deltaMs, hit: impact } = tick(now - started);
        const seconds = warning ? Math.min(1, elapsedMs / windupMs) * 14 / 30 : elapsedMs * speed / 1000;
        frozenFrame = Math.min(lead.to, lead.from + seconds * frameRate);
        lead.goToFrame(frozenFrame);
        input('position').value = String(100 * (frozenFrame - lead.from) / duration);
        if (impact) {
          if (warning) effectPlayback.clearWarning();
          else effectPlayback.landStrike(to);
          if (reaction) {
            hit?.stop(true);
            reaction.start(false);
            reaction.pause();
          }
        }
        effectPlayback.update(deltaMs);
        const visible = effectRoot.isEnabled();
        if (visible && ranged && align && gripR) {
          gripR.computeWorldMatrix(true);
          effectPlayback.inspectGrip(gripR.getAbsolutePosition(), true);
        }
        if (reaction && elapsedMs >= windupMs) {
          reaction.goToFrame(Math.min(reaction.to, reaction.from + (elapsedMs - windupMs) * reactionFps / 1000));
        }
        let label = visible ? '收勢' : '特效已消失';
        if (elapsedMs < windupMs) label = warning ? '地面預警' : visible ? '出手' : '準備';
        if (impact) label = warning ? `命中 · 地面預警解除 ${windupMs} ms` : '命中';
        if (strikeStatus.value !== label) strikeStatus.value = label;
        cueEvidence = `${proof} · ${label}${impact && warning ? '' : ` ${Math.round(elapsedMs)} ms`}`;
        if (elapsedMs >= end && !visible && !impact) {
          finishStrike?.(warning
            ? `播放完畢 · 預警於 ${windupMs} ms 解除 · 姿勢已復原`
            : '播放完畢 · 特效已消失 · 姿勢已復原');
          return;
        }
        shadows.getShadowMap()?.resetRefreshCounter();
        report();
      };
      return;
    }
    if (!gripR || !gripL || !weapon) return;
    const point = (node: TransformNode) => {
      node.computeWorldMatrix(true);
      return node.getAbsolutePosition().clone();
    };
    const showPoint = (position: Vector3) => '(' + position.asArray().map(value => value.toFixed(2)).join(', ') + ')';
    const right = point(gripR);
    const left = point(gripL);
    if (sample && animation && frozenFrame !== undefined) {
      const lead = animation;
      const at = (ms: number) => lead.from + Math.min(lead.to - lead.from, Math.max(0, ms) * speed * frameRate / 1000);
      const sampled = (ms: number) => {
        lead.goToFrame(at(ms));
        const undo = align ? sample.pose?.(yaw, ms, windupMs) : undefined;
        const pose = sample();
        undo?.();
        return pose;
      };
      const previous = sampled(time - 1000 / 30);
      const current = sampled(time);
      if (!current || !previous) throw new Error('沒有足夠的刀刃姿勢可比較武器弧光');
      const renderedEdge = stageEffect.inspectWeaponSweep(current, previous, align);
      cueEvidence += ` ｜ ${weapon.name} → Grip_R ${showPoint(right)} · 兵器刃端 ${showPoint(current.edge)}`;
      cueEvidence += ` ｜ ${align ? '沿武器軌跡' : '原始事件座標'} · 弧光刃端 ${showPoint(renderedEdge)} · 刃距 ${Vector3.Distance(current.edge, renderedEdge).toFixed(3)} m`;
      return;
    }
    const { eventOrigin, eventTarget, renderedOrigin, renderedTip } = stageEffect.inspectGrip(right, align);
    cueEvidence += ` ｜ ${weapon.name} → Grip_R ${showPoint(right)} · Grip_L ${showPoint(left)}`;
    cueEvidence += ` ｜ 事件出點 ${showPoint(eventOrigin)} · 距右手 ${Vector3.Distance(right, eventOrigin).toFixed(2)} m`;
    cueEvidence += ` ｜ ${align ? '握點校正（僅試演）' : '正式事件座標'} · 效果根 ${showPoint(renderedOrigin)} · 事件目標 ${showPoint(eventTarget)} · 末端距目標 ${Vector3.Distance(renderedTip, eventTarget).toFixed(2)} m`;
  }
  field('stage-launch').onclick = () => void busy(() => stageSkill('launch'));
  field('stage-hit').onclick = () => void busy(() => stageSkill('hit'));
  strikeReplay.onclick = () => void busy(() => stageSkill('replay'));
  strikeCancel.onclick = () => finishStrike?.('已停止 · 姿勢已復原');
  skill.onchange = () => {
    updateWrathFinish();
    const followsBlade = hasWeaponSweep(skill.value as HarborJob);
    input('align-stage-grip').checked = followsBlade;
  };

  const perchPose = selector('perch-pose');
  function freezeHeron() {
    const key = perchPose.value as keyof typeof heronPerchFrames;
    const { stand, reset } = heronPerchFrames;
    input('position').value = String(100 * (heronPerchFrames[key] - stand) / (reset - stand));
    seek();
  }
  perchPose.onchange = freezeHeron;
  field('heron-perch').onclick = () => void busy(async () => {
    const placement = (await readCandidateLayout()).find(prop => prop.asset === heronMooringAsset);
    if (!placement) throw new Error('渡口配置沒有鷺的纜樁');
    const name = placement.asset + '.glb';
    const [bird, post] = await Promise.all([
      readCandidate('/assets_raw/world/harbor/pilot/mooring-heron/creature.glb'),
      readCandidate(ferryLayoutPath.replace('ferry-layout.json', name)),
    ]);
    await editSubject(bird, 'mooring-heron/creature.glb');
    contactSet = await mount(post, name, null);
    contactSet.model.position.set(...placement.position);
    contactSet.model.rotation.y = placement.yaw;
    contactSet.model.scaling.setAll(placement.scale);
    const { position, yaw, cameraTarget, cameraHeading } = heronPerchPlacement(placement);
    actorPlacement = { position, yaw };
    pairedCameraTarget = cameraTarget;
    contactPreset('ferry');
    input('camera-heading').value = String(cameraHeading);
    selectAction('Action');
    perchActive = true;
    perchPose.value = 'land';
    freezeHeron();
  });

  async function stageSkeleton(phase: 'run' | 'action') {
    const [pet, partner] = await Promise.all([
      candidateOrOfficial(qualityPath + 'skeleton-action/minion.glb', harborCreatures.minion.url),
      phase === 'run' ? stageHero('necromancer') : stageBriarback(),
    ]);
    await editSubject(pet.file, pet.name);
    contactSet = await mount(partner.file, partner.name, null);
    contactSet.model.getDescendants().find(node => node.name === 'Gear_alternate')?.setEnabled(false);
    const poses = skeletonStagePlacement(phase, locations.mill);
    actorPlacement = { position: poses.position, yaw: poses.yaw };
    pairedCameraTarget = poses.cameraTarget;
    contactSet.model.position.copyFrom(poses.partnerPosition);
    contactSet.model.rotation.y = poses.partnerYaw;
    contactPreset('mill');
    if (phase === 'run') {
      companionMotion = contactSet.clips.find(group => group.name === 'Run');
      selectAction('Run');
      animation?.restart();
      companionMotion?.restart();
      frozenFrame = undefined;
    } else {
      selectAction('Action');
      const frames = (animation?.targetedAnimations[0]?.animation.framePerSecond ?? 60) * 13 / 30;
      const duration = animation ? animation.to - animation.from : 1;
      input('position').value = String(Math.min(100, 100 * frames / duration));
      seek();
    }
  }
  field('skeleton-run').onclick = () => void busy(() => stageSkeleton('run'));
  field('skeleton-action').onclick = () => void busy(() => stageSkeleton('action'));

  field('akui-ladder').onclick = () => void busy(async () => {
    const next = await readCandidateLayout();
    const placement = next.find(item => item.asset === 'shore-bank-ladder');
    if (!placement) throw new Error('配置缺少短梯');
    const [actor, ladder] = await Promise.all([
      readCandidate(wardrobePath + 'akui/akui.glb'),
      readCandidate(ferryLayoutPath.replace('ferry-layout.json', 'shore-bank-ladder.glb')),
    ]);
    const stageLadder = await mount(ladder, 'shore-bank-ladder.glb', null);
    const opened = stageLadder.clips.find(group => group.name === 'Lower_Bank_Ladder');
    if (!opened) {
      stageLadder.dispose();
      throw new Error('短梯缺少放下動作');
    }
    try {
      await editSubject(actor, 'akui.glb');
    } catch (error) {
      stageLadder.dispose();
      throw error;
    }
    contactSet = stageLadder;
    stageLadder.model.position.set(...placement.position);
    stageLadder.model.rotation.y = placement.yaw;
    stageLadder.model.scaling.setAll(placement.scale);
    if (!opened.isStarted) opened.start(true);
    opened.pause();
    opened.goToFrame(opened.to);
    const offset = Vector3.TransformCoordinates(new Vector3(0, 0, -1.76), stageLadder.model.computeWorldMatrix(true));
    actorPlacement = { position: offset, yaw: placement.yaw };
    contactPreset('ferry');
    selectAction('HoldLadder');
  });
  field('armorer-sharpen').onclick = () => void busy(async () => {
    const [actor, station] = await Promise.all([
      readCandidate(wardrobePath + 'gate-armorer/gate-armorer.glb'), readCandidate(sharpeningPath),
    ]);
    await editSubject(actor, 'gate-armorer.glb');
    contactSet = await mount(station, 'sharpening-station.glb', preview);
    contactPreset('gate');
    selectAction('Sharpen');
  });
  input('props').onchange = () => void busy(async () => {
    if (!layout.length) throw new Error('請先選擇渡口配置');
    const files = [...input('props').files ?? []];
    if (!files.length) return;
    const selected = layout.filter(entry => files.some(file => file.name === entry.asset + '.glb'));
    if (selected.length !== files.length) throw new Error('選取的 GLB 必須逐一對應配置名稱');
    await placeProps(selected, async name => files.find(file => file.name === name)!);
  });
  async function placeProps(placementList: typeof layout, source: (name: string) => Promise<Blob>) {
    const loaded: typeof props = [];
    try {
      for (const placement of placementList) {
        const name = placement.asset + '.glb';
        const model = await mount(await source(name), name, null);
        model.model.position.set(...placement.position);
        model.model.rotation.y = placement.yaw;
        model.model.scaling.setAll(placement.scale);
        loaded.push(model);
      }
    } catch (error) {
      for (const item of loaded) item.dispose();
      throw error;
    }
    clearFoliage();
    for (const item of props) item.dispose();
    props = loaded;
    selector('place').value = 'ferry';
  }
  field('clear-props').onclick = () => {
    clearFoliage();
    for (const item of props) item.dispose();
    props = [];
    input('props').value = '';
    frame();
  };
  input('opacity').oninput = () => { image.style.opacity = String(number('opacity') / 100); };
  input('reference').onchange = () => {
    const [file] = input('reference').files ?? [];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      status.value = '請選擇 PNG、JPEG 或 WebP 參考圖';
      return;
    }
    if (referenceUrl) URL.revokeObjectURL(referenceUrl);
    referenceUrl = URL.createObjectURL(file);
    image.src = referenceUrl;
    image.style.opacity = String(number('opacity') / 100);
    image.hidden = false;
  };
  const resize = new ResizeObserver(frame);
  resize.observe(scene.getEngine().getRenderingCanvas()!);
  scene.onDisposeObservable.addOnce(() => {
    resize.disconnect();
    if (referenceUrl) URL.revokeObjectURL(referenceUrl);
  });
  asset.value = harborHeroes.barbarian.id;
  void busy(async () => {
    await officialAsset(asset.value);
    shippedProof = '原始地標 · ' + await reviewHash(harborAssets.landmarks.url);
  });
  return () => {
    advanceStrike?.();
    if (runStarted !== undefined) {
      runFrame(performance.now() - runStarted, false);
      drawRun(Math.min(0.1, scene.getEngine().getDeltaTime() / 1000), false);
    }
    frameRing();
    if (fixedShot?.turnStarted !== undefined && fixedShot.wheelAngle !== 2 * Math.PI) {
      const seconds = (performance.now() - fixedShot.turnStarted) / 1000;
      fixedShot.wheelAngle = millReviewRotation(seconds);
      setWheelAngle(fixedShot.wheelAngle);
      shadows.getShadowMap()?.resetRefreshCounter();
      reportFixedShot();
    }
    const runningWheel = !fixedShot && input('mill-wheel').checked && activeWheel()?.node;
    if (runningWheel) runningWheel.rotate(Axis.X, Math.min(0.1, scene.getEngine().getDeltaTime() / 1000) * millReviewSpeed);
    if (animation?.isPlaying || runTrack?.isPlaying || runningWheel) shadows.getShadowMap()?.resetRefreshCounter();
  };
}
