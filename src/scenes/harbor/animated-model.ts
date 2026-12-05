import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { GLTFLoaderAnimationStartMode } from '@babylonjs/loaders/glTF';

export interface HarborModel {
  readonly root: TransformNode;
  readonly playingAction: boolean;
  equip(gear: 'primary' | 'alternate'): void;
  move(walking: boolean): void;
  act(action: 'Action' | 'Hit', speed?: number): void;
  holdAction(seconds: number): void;
  cancelAction(): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export function loadHarborModelContainer(scene: Scene, source: string | Uint8Array<ArrayBuffer>) {
  return LoadAssetContainerAsync(source, scene, {
    pluginExtension: typeof source === 'string' ? undefined : '.glb',
    pluginOptions: { gltf: { animationStartMode: GLTFLoaderAnimationStartMode.NONE } },
  });
}

const CLIPS = ['Idle', 'Run', 'Action', 'Hit'] as const;
type Clip = typeof CLIPS[number];

export function harborLocomotionClip(walking: boolean) {
  return walking ? 'Run' : 'Idle';
}

export function playHarborClip(previous: AnimationGroup | undefined, next: AnimationGroup | undefined, loop: boolean, speed = 1) {
  previous?.stop(true);
  next?.start(loop, speed);
}

export async function loadAnimatedModel(
  scene: Scene,
  url: string | Uint8Array<ArrayBuffer>,
  parent: TransformNode,
  shadows: ShadowGenerator,
  hero = false,
): Promise<HarborModel> {
  const container = await loadHarborModelContainer(scene, url);
  const meshes = container.meshes.filter(mesh => mesh.getTotalVertices() > 0);
  let mountedRoot: TransformNode | undefined;
  const release = () => {
    for (const mesh of meshes) shadows.removeShadowCaster(mesh, false);
    container.dispose();
    if (mountedRoot && !mountedRoot.isDisposed()) mountedRoot.dispose();
    shadows.getShadowMap()?.resetRefreshCounter();
  };
  try {
    if (scene.isDisposed || parent.isDisposed()) throw new Error('Harbor actor parent is no longer active');
    const nodes = [...container.transformNodes, ...container.meshes];
    const node = (name: string) => {
      const match = nodes.find(node => node.name === name);
      if (!match) throw new Error(`Missing ${name} in ${typeof url === 'string' ? url : 'embedded GLB'}`);
      return match;
    };
    const gearNodes = hero ? { primary: node('Gear_primary'), alternate: node('Gear_alternate') } : undefined;
    if (hero) {
      node('Grip_R');
      node('Grip_L');
    }
    const clips = new Map<Clip, AnimationGroup>();
    for (const key of CLIPS) {
      const clip = container.animationGroups.find(group => group.name === key)
        ?? container.animationGroups.find(group => group.name.split(/[|:/._ -]/).at(-1) === key);
      if (!clip?.targetedAnimations.length || clip.to <= clip.from) {
        throw new Error(`Missing usable ${key} animation in ${typeof url === 'string' ? url : 'embedded GLB'}`);
      }
      clips.set(key, clip);
    }

    container.addAllToScene();
    const root = new TransformNode('Harbor actor', scene);
    mountedRoot = root;
    root.parent = parent;
    for (const node of nodes) {
      if (!node.parent) node.parent = root;
    }
    for (const mesh of meshes) {
      mesh.receiveShadows = true;
      mesh.isPickable = false;
      shadows.addShadowCaster(mesh, false);
    }

    let disposed = false;
    let walking = false;
    let visible = true;
    let actionHeld = false;
    let current: Clip | undefined;
    let gear: 'primary' | 'alternate' | undefined;
    const redrawShadows = () => shadows.getShadowMap()?.resetRefreshCounter();
    const play = (clip: Clip, speed = 1, replay = false) => {
      if (disposed || !visible || (current === clip && !replay)) return;
      playHarborClip(current ? clips.get(current) : undefined, clips.get(clip), clip === 'Idle' || clip === 'Run', speed);
      current = clip;
      redrawShadows();
    };
    const playLocomotion = () => play(harborLocomotionClip(walking));
    for (const oneShot of ['Action', 'Hit'] as const) {
      clips.get(oneShot)?.onAnimationGroupEndObservable.add(() => {
        if (current !== oneShot) return;
        current = undefined;
        playLocomotion();
      });
    }
    const equip = (variant: 'primary' | 'alternate') => {
      if (!gearNodes || disposed || gear === variant) return;
      gear = variant;
      gearNodes.primary.setEnabled(variant === 'primary');
      gearNodes.alternate.setEnabled(variant === 'alternate');
      redrawShadows();
    };
    equip('primary');
    playLocomotion();

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      if (current) clips.get(current)?.stop(true);
      release();
    };
    root.onDisposeObservable.addOnce(dispose);
    return {
      root,
      get playingAction() { return current === 'Action'; },
      equip,
      move(isWalking) {
        walking = isWalking;
        if (current !== 'Action' && current !== 'Hit') playLocomotion();
      },
      act(action, speed) { if (!actionHeld) play(action, speed, action === 'Action'); },
      holdAction(seconds) {
        if (disposed || !visible) return;
        play('Action');
        const action = clips.get('Action')!;
        const fps = action.targetedAnimations[0].animation.framePerSecond;
        actionHeld = true;
        action.pause();
        action.goToFrame(Math.min(action.to, action.from + seconds * fps));
        redrawShadows();
      },
      cancelAction() {
        actionHeld = false;
        if (current === 'Action') playLocomotion();
      },
      setVisible(value) {
        if (disposed || visible === value) return;
        visible = value;
        root.setEnabled(value);
        if (value) {
          playLocomotion();
        } else {
          actionHeld = false;
          if (current) clips.get(current)?.stop(true);
          current = undefined;
          redrawShadows();
        }
      },
      dispose,
    };
  } catch (error) {
    release();
    throw error;
  }
}
