import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';

export async function loadContinentWorld(url: string, scene: Scene) {
  if (import.meta.env.MODE !== 'continent' || typeof DecompressionStream === 'undefined') {
    return ImportMeshAsync(url, scene);
  }
  let bytes: ArrayBuffer | undefined;
  try {
    const response = await fetch(url + '.gz');
    if (response.ok && response.body) {
      bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }
  } catch {
    // Some static hosts decode a .gz response before exposing the body to fetch.
  }
  return bytes ? ImportMeshAsync(new Uint8Array(bytes), scene, { pluginExtension: '.glb' })
    : ImportMeshAsync(url, scene);
}
