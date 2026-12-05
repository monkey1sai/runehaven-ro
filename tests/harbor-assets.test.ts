import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { harborAssets, harborCreatures, harborHeroes, type HarborAsset } from '../src/data/world/harbor-assets';

interface GlbDocument {
  asset: { version: string };
  nodes: { name?: string; children?: number[]; mesh?: number; skin?: number }[];
  scene?: number;
  scenes: { nodes: number[] }[];
  meshes?: { primitives: { attributes: Record<string, number> }[] }[];
  skins?: { joints: number[] }[];
  animations?: { name: string; channels: { target: { node: number; path: string } }[]; samplers: { input: number }[] }[];
  accessors?: { min?: number[]; max?: number[] }[];
  images?: { bufferView?: number; uri?: string }[];
  textures?: { source: number }[];
  materials?: {
    name: string;
    normalTexture?: { index: number };
    pbrMetallicRoughness?: { baseColorTexture?: { index: number } };
    extensions?: { KHR_materials_unlit?: object };
  }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
}

function readGlb(url: string) {
  const bytes = readFileSync(resolve('public', '.' + url));
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  expect(bytes.toString('ascii', 16, 20)).toBe('JSON');
  const jsonEnd = 20 + bytes.readUInt32LE(12);
  const document: GlbDocument = JSON.parse(bytes.toString('utf8', 20, jsonEnd));
  expect(bytes.toString('ascii', jsonEnd + 4, jsonEnd + 8)).toBe('BIN\0');
  return { document, binary: bytes.subarray(jsonEnd + 8) };
}

function checkSource(asset: HarborAsset, document: GlbDocument) {
  if (!asset.source.workspace || !asset.source.version || !asset.source.blend.endsWith('.blend') ||
      !asset.source.objects.length) throw Error(asset.id + ' missing Blender source');
  const visible = new Set<string>();
  function collect(index: number) {
    const node = document.nodes[index];
    if (node.name) visible.add(node.name);
    node.children?.forEach(collect);
  }
  document.scenes[document.scene ?? 0].nodes.forEach(collect);
  if (!asset.nodes.length || asset.nodes.some(name => !visible.has(name))) {
    throw Error(asset.id + ' missing exported node');
  }
  for (const index of document.scenes[document.scene ?? 0].nodes) {
    if (!asset.nodes.includes(document.nodes[index].name ?? '')) throw Error(asset.id + ' unregistered root');
  }
}

describe('harbor asset provenance', () => {
  it.each(['paladin', 'assassin', 'necromancer', 'druid'] as const)('loads the Blender-reviewed %s export at the normal game entry', job => {
    const { url, source } = harborHeroes[job];
    expect(url).toBe(`/assets/world/harbor/heroes/${job}-tripo.glb`);
    const authoringExport = source.blend.replace(/\.blend$/, '.glb');
    expect(readFileSync(resolve('public', '.' + url)).equals(readFileSync(authoringExport))).toBe(true);
  });

  it('preserves the one-second barbarian axe swing used by mill combat', () => {
    const { document } = readGlb(harborHeroes.barbarian.url);
    const swing = document.animations!.find(clip => clip.name === 'Action')!;
    const timelines = swing.samplers.map(sampler => document.accessors![sampler.input]);
    const duration = Math.max(...timelines.map(accessor => accessor.max![0]))
      - Math.min(...timelines.map(accessor => accessor.min![0]));
    expect(duration).toBeCloseTo(1, 5);
  });

  it.each(Object.entries(harborHeroes))('attaches both %s weapons to its animated hand', (_job, asset) => {
    const { document } = readGlb(asset.url);
    const right = document.nodes.find(node => node.name === 'Grip_R')!;
    for (const name of ['Gear_primary', 'Gear_alternate']) {
      const index = document.nodes.findIndex(node => node.name === name);
      expect(right.children).toContain(index);
      expect(document.nodes[index].children?.length).toBeGreaterThan(0);
    }
  });

  it.each(Object.values({ ...harborHeroes, ...harborCreatures }))('ships $id with four distinct motion clips', asset => {
    const { document } = readGlb(asset.url);
    checkSource(asset, document);
    expect(readFileSync(asset.source.blend).length).toBeGreaterThan(1024);
    const clips = document.animations ?? [];
    for (const name of ['Idle', 'Run', 'Action', 'Hit']) {
      expect(clips.filter(clip => clip.name === name)).toHaveLength(1);
      expect(clips.find(clip => clip.name === name)!.channels.length).toBeGreaterThan(1);
    }
  });
  it('drives the skinned barbarian body in each motion clip', () => {
    const { document } = readGlb(harborHeroes.barbarian.url);
    const body = document.nodes.find(node => node.mesh !== undefined && node.skin !== undefined)!;
    expect(body).toBeDefined();
    for (const { attributes } of document.meshes![body.mesh!].primitives) {
      expect(attributes.JOINTS_0).toBeTypeOf('number');
      expect(attributes.WEIGHTS_0).toBeTypeOf('number');
    }
    const joints = document.skins![body.skin!].joints;
    for (const clip of document.animations!) {
      const movingJoints = new Set(clip.channels.filter(({ target }) =>
        target.path === 'rotation' && joints.includes(target.node)).map(({ target }) => target.node));
      expect(movingJoints.size, clip.name).toBeGreaterThan(1);
    }
  });

  it('ships embedded surface detail for paving and water, and the unlit dawn sky', () => {
    const { document: stage } = readGlb(harborAssets.stage.url);
    for (const name of ['Weathered golden limestone', 'Harbor tidal water']) {
      const material = stage.materials!.find(entry => entry.name === name)!;
      for (const texture of [material.pbrMetallicRoughness!.baseColorTexture!, material.normalTexture!]) {
        expect(stage.images![stage.textures![texture.index].source].bufferView).toBeTypeOf('number');
      }
    }
    const { document: sky } = readGlb(harborAssets.sky.url);
    const dawn = sky.materials!.find(entry => entry.extensions?.KHR_materials_unlit)!;
    const skyTexture = dawn.pbrMetallicRoughness!.baseColorTexture!;
    expect(sky.images![sky.textures![skyTexture.index].source].bufferView).toBeTypeOf('number');
  });

  it('identifies an asset with no editable master', () => {
    const asset = { ...harborAssets.dummy, source: { ...harborAssets.dummy.source, blend: '' } };
    expect(() => checkSource(asset, {} as GlbDocument)).toThrow(asset.id + ' missing Blender source');
  });

  it('identifies an exported node that is absent from the active scene', () => {
    const asset = harborAssets.dummy;
    const document = { asset: { version: '2.0' }, nodes: asset.nodes.map(name => ({ name })), scenes: [{ nodes: [] }] };
    expect(() => checkSource(asset, document)).toThrow(asset.id + ' missing exported node');
  });

  it('can place the same asset twice with the same source record', () => {
    const lookup = new Map(Object.values(harborAssets).map(asset => [asset.id, asset]));
    const placements = [harborAssets.dummy.id, harborAssets.dummy.id];
    expect(placements.map(id => lookup.get(id)?.source)).toEqual([harborAssets.dummy.source, harborAssets.dummy.source]);
    expect(lookup.size).toBe(Object.values(harborAssets).length);
  });

  it('ships every catalog GLB with its referenced nodes, and embeds the dummy atlas', () => {
    for (const asset of Object.values(harborAssets)) {
      const { document, binary } = readGlb(asset.url);
      expect(document.asset.version).toBe('2.0');
      checkSource(asset, document);
      if (asset.source.workspace === 'agyGame') {
        const master = readFileSync(asset.source.blend);
        expect(master.length, asset.id + ' missing master or unresolved LFS pointer').toBeGreaterThan(1024);
      }
      if (asset.id === harborAssets.dummy.id) {
        expect(document.images).toHaveLength(1);
        const view = document.bufferViews![document.images![0].bufferView!];
        const offset = view.byteOffset ?? 0;
        const png = binary.subarray(offset, offset + view.byteLength);
        // Digest of the original dummy-atlas.png bundled in the editable master.
        expect(createHash('sha256').update(png).digest('hex')).toBe('2292731aaf0d3fd3c988630cccca329c2c3b1720d3e5d6b1550880efb0f3307e');
      }
    }
  });
});
