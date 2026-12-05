import { gzipSync } from 'node:zlib';
import { afterEach, expect, it, vi } from 'vitest';
import type { Scene } from '@babylonjs/core/scene';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { loadContinentWorld } from '../src/scenes/harbor/load-continent-world';

vi.mock('@babylonjs/core/Loading/sceneLoader', () => ({ ImportMeshAsync: vi.fn() }));
const url = '/assets/world/harbor/world-blockout.glb';
const scene = {} as Scene;

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('passes the decompressed binary to Babylon without a second download', async () => {
  vi.stubEnv('MODE', 'continent');
  const binary = Uint8Array.from([103, 108, 84, 70, 2, 0, 0, 0]);
  const fetch = vi.fn().mockResolvedValue(new Response(Uint8Array.from(gzipSync(binary))));
  vi.stubGlobal('fetch', fetch);
  await loadContinentWorld(url, scene);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(url + '.gz');
  expect(ImportMeshAsync).toHaveBeenCalledExactlyOnceWith(binary, scene, { pluginExtension: '.glb' });
});

it('uses the original GLB when the compressed response has already been decoded', async () => {
  vi.stubEnv('MODE', 'continent');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('glTF')));
  await loadContinentWorld(url, scene);
  expect(ImportMeshAsync).toHaveBeenCalledExactlyOnceWith(url, scene);
});
