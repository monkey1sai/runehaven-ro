/** Measure the six skinned foot soles on the actual model-stage Run replay. */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { harborAssets } from '../../src/data/world/harbor-assets';
import { harborLocomotionClip, loadHarborModelContainer, playHarborClip } from '../../src/scenes/harbor/animated-model';
import { createStageRun, stageRunMoments } from '../../src/scenes/harbor/model-stage-run';

const [path, publicDir, output, stageCommit] = process.argv.slice(2);
if (!path || !publicDir || !output || !stageCommit) {
  throw new Error('Pass model GLB, the stage public directory, a new JSON output path, and the stage source commit.');
}

const buffer = new Uint8Array(readFileSync(path));
const engine = new NullEngine();
const scene = new Scene(engine);
const container = await loadHarborModelContainer(scene, buffer);
container.addAllToScene();
const landscapeAssets = [harborAssets.stage, harborAssets.road, harborAssets.landmarks];
const groundMeshes = new Set<(typeof container.meshes)[number]>();
const landscapeSha256: Record<string, string> = {};
for (const { url } of landscapeAssets) {
  const bytes = new Uint8Array(readFileSync(resolve(publicDir, `.${url}`)));
  landscapeSha256[url] = createHash('sha256').update(bytes).digest('hex');
  const landscape = await loadHarborModelContainer(scene, bytes);
  landscape.addAllToScene();
  // Harbor scene applies the same half-turn to each landscape root after import.
  const placement = new TransformNode(url, scene);
  placement.rotation.y = Math.PI;
  for (const root of landscape.rootNodes) root.parent = placement;
  for (const mesh of landscape.meshes) if (/^(Ground|Road_)/.test(mesh.name)) groundMeshes.add(mesh);
}
assert.ok([...groundMeshes].some(mesh => mesh.name.startsWith('Road_MillTrack')));
for (const mesh of groundMeshes) mesh.computeWorldMatrix(true);
const preview = new TransformNode('Inspection subject', scene);
for (const root of container.rootNodes) root.parent = preview;
const footName = /^tarsus_[123]_[LR]$/;
const soles = new Map<string, { mesh: (typeof container.meshes)[number]; vertices: number[] }>();

for (const mesh of container.meshes) {
  if (!mesh.skeleton) continue;
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind);
  const weights = mesh.getVerticesData(VertexBuffer.MatricesWeightsKind);
  if (!positions || !indices || !weights) continue;
  const groups = mesh.skeleton.bones.filter(bone => footName.test(bone.name)).map(bone => {
    const suffix = bone.name.slice('tarsus'.length);
    const joints = new Set(mesh.skeleton!.bones.filter(candidate =>
      ['tarsus', 'shin', 'hip'].some(label => candidate.name === label + suffix)).map(candidate => candidate.getIndex()));
    assert.equal(joints.size, 3);
    return { id: bone.name, joints, lower: [] as number[] };
  });
  for (let vertex = 0; vertex < positions.length / 3; vertex++) {
    if (positions[3*vertex+1] > .06) continue;
    const match = groups.map(({ joints }) => weights.slice(4*vertex, 4*vertex+4).reduce((sum, weight, slot) =>
      sum + (joints.has(indices[4*vertex+slot]) ? weight : 0), 0));
    const strongest = Math.max(...match);
    if (strongest >= .5) groups[match.indexOf(strongest)].lower.push(vertex);
  }
  for (const { id, lower } of groups) {
    if (!lower.length) continue;
    const floor = Math.min(...lower.map(index => positions[3*index+1]));
    const vertices = lower.filter(index => positions[3*index+1] <= floor + .012);
    assert.ok(vertices.length >= 4, `Cannot identify the sole of ${id}`);
    assert.ok(!soles.has(id), `Multiple sole meshes for ${id}`);
    soles.set(id, { mesh, vertices });
  }
}
assert.equal(soles.size, 6, 'Expected six distinct groups of bottom mesh vertices');

const vector = new Vector3();
const ray = new Ray(new Vector3(0, 2, 0), new Vector3(0, -1, 0), 5);
const step = 1000/120;
const stick = createStageRun();
const cycle = container.animationGroups.find(clip => clip.name === 'Run');
assert.ok(cycle);
const rate = cycle.targetedAnimations[0].animation.framePerSecond;
const period = (cycle.to - cycle.from) / rate;
let track: typeof cycle | undefined;
const samples = [];
for (let tick = 0; tick <= 228; tick++) {
  const state = stick.advance(tick*step);
  const name = harborLocomotionClip(state.walking);
  const next = container.animationGroups.find(group => group.name === name);
  assert.ok(next);
  if (next !== track) {
    playHarborClip(track, next, true);
    track = next;
  }
  const frame = next.from + state.clipSeconds * next.targetedAnimations[0].animation.framePerSecond % (next.to - next.from);
  next.pause();
  next.goToFrame(frame);
  preview.position.set(stick.position.x, 0, stick.position.z);
  preview.rotation.y = stick.rotation.y;
  // With no rendered frame, force the glTF link nodes to refresh the skin matrices.
  for (const skeleton of container.skeletons) skeleton.prepare(true);
  const evaluated = new Map<(typeof container.meshes)[number], { points: ArrayLike<number>; world: Matrix }>();
  const feet: Record<string, { x: number; y: number; z: number; groundY: number; clearance: number }> = {};
  for (const [id, { mesh, vertices }] of soles) {
    if (!evaluated.has(mesh)) evaluated.set(mesh, {
      points: mesh.getPositionData(true, false), world: mesh.computeWorldMatrix(true),
    });
    const { points, world } = evaluated.get(mesh)!;
    let x = 0, y = Infinity, z = 0;
    for (const index of vertices) {
      Vector3.TransformCoordinatesFromFloatsToRef(points[3*index], points[3*index+1], points[3*index+2], world, vector);
      x += vector.x;
      y = Math.min(y, vector.y);
      z += vector.z;
    }
    x /= vertices.length;
    z /= vertices.length;
    ray.origin.set(x, 2, z);
    const ground = scene.pickWithRay(ray, mesh => groundMeshes.has(mesh));
    assert.ok(ground?.pickedPoint, `No floor at ${tick}/${id} (${x}, ${z})`);
    const groundY = ground.pickedPoint.y;
    feet[id] = { x, y, z, groundY, clearance: y - groundY };
    assert.ok(Object.values(feet[id]).every(Number.isFinite), id);
  }
  samples.push({ ms: tick*step, stageMs: state.elapsedMs, phase: state.phase, clip: name, clipSeconds: state.clipSeconds,
    frame, x: stick.position.x, z: stick.position.z, heading: stick.rotation.y * 180 / Math.PI, feet });
}
assert.ok(samples.some(row => row.clip === 'Run' && row.clipSeconds >= period));
assert.ok(samples.some(row => row.heading > 89.9));
const launch = samples.find(row => row.stageMs === stageRunMoments.launch)!;
const turn = samples.find(row => row.stageMs === stageRunMoments.turn)!;
assert.ok(launch && turn && launch.clip === 'Run' && turn.clip === 'Run');
assert.ok(launch.heading < 2 && turn.heading > 75);
for (const id of soles.keys()) {
  const height = samples.filter(row => row.clip === 'Run').map(row => row.feet[id].y);
  assert.ok(Math.max(...height) - Math.min(...height) > .001, `Skin did not animate ${id}`);
}
const sha256 = createHash('sha256').update(buffer).digest('hex');
const anchors = Object.fromEntries([...soles.entries()].map(([id, item]) => [id, { mesh: item.mesh.name, vertices: item.vertices }]));
writeFileSync(output, JSON.stringify({ stageCommit, sha256, landscapeSha256, engine: engine.version, period, rate, step,
  launch, turn, anchors, samples }, null, 2), { flag: 'wx' });
engine.dispose();
