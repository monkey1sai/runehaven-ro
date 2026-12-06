import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { expect, it, vi } from 'vitest';
import { continentEncounters, fieldCreatures } from '../src/data/world/continent-encounters';
import { createHarborCharacterStore } from '../src/scenes/harbor/character-profile';
import { createContinentAdventure, type ContinentHudState } from '../src/scenes/harbor/continent-adventure';
import type { GroundPoint } from '../src/scenes/harbor/movement';

const loads = vi.hoisted(() => ({ pending: 0, peak: 0, actors: [] as string[] }));
vi.mock('../src/scenes/harbor/animated-model', () => ({
  async loadAnimatedModel(scene: Scene, url: string, parent: TransformNode, _shadows: unknown, hero?: boolean) {
    if (!hero) {
      loads.actors.push(parent.name);
      loads.peak = Math.max(loads.peak, ++loads.pending);
      await Promise.resolve();
      loads.pending--;
    }
    const root = new TransformNode(url, scene);
    root.parent = parent;
    return { root, equip() {}, move() {}, act() {}, holdAction() {}, cancelAction() {}, dispose() { root.dispose(); } };
  },
}));

function openField(start: GroundPoint) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  let point = { x: start.x, z: start.z };
  let hud: ContinentHudState;
  loads.actors.length = 0;
  loads.pending = loads.peak = 0;
  const game = createContinentAdventure({
    scene, shadows: {} as ShadowGenerator, player: new TransformNode('Player', scene),
    playerPosition: () => point, heightAt: () => 0,
    walkTo: destination => { point = { ...destination }; },
    present: state => { hud = state; },
  }, createHarborCharacterStore(async visit => visit(undefined).result));
  return {
    game, scene, hud: () => hud,
    move(destination: GroundPoint) { point = { ...destination }; },
    async step(seconds: number) {
      game.tick(seconds, false);
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    },
    close() { game.dispose(); scene.dispose(); engine.dispose(); },
  };
}

it('loads the closest field actor first and limits simultaneous animated model imports in a dense group', async () => {
  const heron = continentEncounters.find(area => area.species === 'heron')!;
  const field = openField(heron);
  try {
    await field.game.select('barbarian');
    for (let i = 0; i < 8; i++) await field.step(.81);
    expect(loads.actors[0]).toBe(heron.name ?? fieldCreatures.heron.name);
    expect(loads.actors.length).toBeGreaterThan(2);
    expect(loads.peak).toBeLessThanOrEqual(2);
  } finally { field.close(); }
});

it('keeps a defeated territory on cooldown after streaming out and revisiting before its respawn', async () => {
  const quarry = continentEncounters[0];
  const field = openField(quarry);
  const name = quarry.name ?? fieldCreatures[quarry.species].name;
  const liveQuarry = () => field.scene.transformNodes.some(node => node.name === name && node.isEnabled() &&
    Math.hypot(node.position.x - quarry.x, node.position.z - quarry.z) < 3);
  try {
    await field.game.select('barbarian');
    field.game.attack();
    for (let step = 0; step < 240 && !field.hud().notice?.includes('戰鬥勝利'); step++) {
      field.game.skill();
      field.game.tick(.05, false);
    }
    expect(field.hud().notice).toContain('戰鬥勝利');
    field.move({ x: quarry.x + 200, z: quarry.z });
    await field.step(1);
    field.move({ x: quarry.x + 5, z: quarry.z });
    await field.step(1);
    expect(liveQuarry()).toBe(false);
    await field.step(25);
    expect(liveQuarry()).toBe(true);
  } finally { field.close(); }
});
