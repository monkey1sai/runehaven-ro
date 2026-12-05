import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import roadsideUrl from '../../../assets_raw/world/harbor/roadside/roadside-props.glb?url';
import workerUrl from '../../../assets_raw/world/harbor/roadside/mine-rescue-worker.glb?url';
import { CONTINENT_ROADSIDE, MINE_RESCUE } from '../../data/world/continent-roadside';
import type { GroundPoint } from './movement';

// Each set sits on the outer verge or shoulder, within the journal's 8 m discovery radius.
type Offset = readonly [dx: number, dz: number, yaw: number];
const placement: Partial<Record<string, Offset>> = {
  'ferry-reeds': [6, 0, -.10],
  'meadow-spill': [-4, -5, .55],
  'valley-tracks': [-5, -3, -.24],
  'forest-cargo': [6, 0, 1.23],
  'lumber-watch': [-6, 1, .11],
  'dock-hull': [0, 6, 1.15],
  'mine-cart': [5, 3, .73],
  'snow-lantern': [0, 6, -.51],
  'sanctuary-rattle': [6, 1, .34],
};

type DestinationProp = readonly [id: string, ...Offset];
const destinationProps: Partial<Record<string, readonly [DestinationProp, DestinationProp]>> = {
  'meadow-spill': [
    ['meadow-cargo-ribbon', 5, 3, -.45],
    ['meadow-broken-axle', 3, 5, .52],
  ],
  'valley-tracks': [
    ['valley-briarback-sign', 6, -2, -.30],
    ['valley-warning', -3, 0, 1.38],
  ],
};

const rescueStartOffset: Offset = [3, 5, 1.16];
const rescueWorkerOffset: Offset = [3, 5, -1.03];
const rescueShelterOffset: Offset = [5, -3, .94];
const rescueWaymarkOffset: Offset = [3, 5, -.52];

function rescueGuidePoint(fraction: number): GroundPoint {
  const { worker, shelter } = MINE_RESCUE;
  return {
    x: worker.x + (shelter.x - worker.x) * fraction,
    z: worker.z + (shelter.z - worker.z) * fraction,
  };
}

export async function loadContinentRoadsideProps(
  scene: Scene,
  heightAt: (point: GroundPoint) => number | undefined,
  load = ImportMeshAsync,
) {
  const { meshes, transformNodes } = await load(roadsideUrl, scene);
  const root = new TransformNode('Roadside evidence', scene);
  const markers = new Map<string, { x: number; y: number; z: number }>();
  const pointKey = ({ x, z }: GroundPoint) => `${x},${z}`;
  for (const node of [...meshes, ...transformNodes]) if (!node.parent) node.parent = root;
  let actor: Awaited<ReturnType<typeof ImportMeshAsync>> | undefined;
  const dispose = () => {
    markers.clear();
    for (const animation of actor?.animationGroups ?? []) animation.dispose();
    root.dispose(false, true);
    for (const skeleton of actor?.skeletons ?? []) skeleton.dispose();
    actor = undefined;
  };
  try {
    const sites = CONTINENT_ROADSIDE.filter(event => event.id !== MINE_RESCUE.id).flatMap(event => [
      { id: event.id, point: event.start, offset: placement[event.id] },
      ...(destinationProps[event.id] ?? []).map(([id, ...offset], index) => ({
        id, point: event.choices[index].destination, offset,
      })),
    ]);
    sites.push(
      { id: 'mine-rescue-start', point: MINE_RESCUE.start, offset: rescueStartOffset },
      { id: 'mine-rescue-worker', point: MINE_RESCUE.worker, offset: rescueWorkerOffset },
      { id: 'mine-rescue-shelter', point: MINE_RESCUE.shelter, offset: rescueShelterOffset },
      { id: 'mine-rescue-ribbon', point: {
        x: (MINE_RESCUE.start.x + MINE_RESCUE.worker.x) / 2,
        z: (MINE_RESCUE.start.z + MINE_RESCUE.worker.z) / 2,
      }, offset: rescueWaymarkOffset },
      { id: 'mine-rescue-waymark-near', point: rescueGuidePoint(.33), offset: rescueWaymarkOffset },
      { id: 'mine-rescue-waymark-far', point: rescueGuidePoint(.68), offset: rescueWaymarkOffset },
    );
    for (const { id, point, offset } of sites) {
      const model = transformNodes.find(node => node.name === 'Roadside_' + id);
      if (!model || !offset) throw new Error('Missing roadside model or placement for ' + id);
      const [dx, dz, yaw] = offset;
      const x = point.x + dx;
      const z = point.z + dz;
      const y = heightAt({ x, z });
      if (y === undefined || !Number.isFinite(y)) throw new Error('Missing roadside ground for ' + id);

      const pivot = new TransformNode('Evidence ' + id, scene);
      pivot.parent = root;
      model.setParent(pivot);
      // Match the local road grade so shallow hoofprints and spilled oats stay above the surface.
      const west = heightAt({ x: x - .5, z }) ?? y;
      const east = heightAt({ x: x + .5, z }) ?? y;
      const north = heightAt({ x, z: z - .5 }) ?? y;
      const south = heightAt({ x, z: z + .5 }) ?? y;
      const up = new Vector3(west - east, 1, north - south).normalize();
      const grade = Quaternion.FromUnitVectorsToRef(Vector3.Up(), up, Quaternion.Identity());
      pivot.rotationQuaternion = grade.multiply(Quaternion.RotationAxis(Vector3.Up(), yaw));
      pivot.position.set(x, y + .025, z);

      const geometry = model.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
      if (!geometry.length) throw new Error('Missing visible roadside geometry for ' + id);
      const { min, max } = pivot.getHierarchyBoundingVectors(true, node => geometry.some(mesh => mesh === node));
      markers.set(pointKey(point), {
        x: (min.x + max.x) / 2,
        y: max.y + .25,
        z: (min.z + max.z) / 2,
      });
    }
    const worker = new TransformNode('Echo Mine rescue worker', scene);
    worker.parent = root;
    actor = await load(workerUrl, scene);
    for (const node of [...actor.meshes, ...actor.transformNodes]) if (!node.parent) node.parent = worker;
    const waiting = actor.animationGroups.find(animation => animation.name === 'WaitForRescue');
    const walk = actor.animationGroups.find(animation => animation.name === 'Walk');
    if (!waiting || !walk || actor.skeletons.length !== 1) throw new Error('Missing rescue worker rig or clips');
    worker.rotation.y = rescueWorkerOffset[2];
    worker.position.set(
      MINE_RESCUE.worker.x + rescueWorkerOffset[0],
      0,
      MINE_RESCUE.worker.z + rescueWorkerOffset[1],
    );
    worker.position.y = (heightAt(worker.position) ?? 0) + .025;
    let activeClip = waiting;
    waiting.start(true);
    const actorMeshes = actor.meshes.filter(mesh => mesh.getTotalVertices() > 0);
    const workerBounds = worker.getHierarchyBoundingVectors(true, node => actorMeshes.some(mesh => mesh === node));
    markers.set(pointKey(MINE_RESCUE.worker), {
      x: (workerBounds.min.x + workerBounds.max.x) / 2,
      y: workerBounds.max.y + .25,
      z: (workerBounds.min.z + workerBounds.max.z) / 2,
    });

    function setRescueWorker(point: GroundPoint, walking: boolean) {
      if (!actor) return;
      const distance = Math.hypot(point.x - MINE_RESCUE.worker.x, point.z - MINE_RESCUE.worker.z);
      const shoulderBlend = Math.max(0, 1 - distance / 8);
      const parked = !walking && pointKey(point) === pointKey(MINE_RESCUE.shelter);
      const x = point.x + (parked ? rescueShelterOffset[0] - .7 : rescueWorkerOffset[0] * shoulderBlend);
      const z = point.z + (parked ? rescueShelterOffset[1] + .7 : rescueWorkerOffset[1] * shoulderBlend);
      const y = heightAt({ x, z });
      if (y == null || !Number.isFinite(y)) return;
      const dx = x - worker.position.x;
      const dz = z - worker.position.z;
      if (Math.hypot(dx, dz) > .03) worker.rotation.y = Math.atan2(dx, dz);
      worker.position.set(x, y + .025, z);
      const clip = walking ? walk! : waiting!;
      if (activeClip !== clip) {
        activeClip.stop();
        clip.start(true);
        activeClip = clip;
      }
    }
    const visibleMeshes = [...meshes.filter(mesh => mesh.getTotalVertices() > 0), ...actorMeshes];
    for (const mesh of visibleMeshes) {
      mesh.isPickable = false;
      mesh.checkCollisions = false;
      mesh.receiveShadows = true;
    }
    return {
      meshes: visibleMeshes,
      workerMeshes: actorMeshes,
      markerFor: (point: GroundPoint) => markers.get(pointKey(point)),
      setRescueWorker,
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
