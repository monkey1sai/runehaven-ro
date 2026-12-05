import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

// Keep the Blender sky and its painted clouds. Match its low band to the
// regional fog so distant silhouettes fade even where the sky cylinder ends.
export function blendContinentHorizon(scene: Scene, meshes: AbstractMesh[], mist: Color3) {
  const sky = meshes.find(mesh => mesh.material instanceof PBRMaterial);
  const source = sky?.material;
  if (!sky || !(source instanceof PBRMaterial) || !source.albedoTexture) return;
  const material = new ShaderMaterial('Coastal atmosphere', scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 worldViewProjection;
      varying vec2 skyUV;
      varying float elevation;
      void main() {
        skyUV = uv;
        elevation = position.y / max(length(position.xz), 0.001);
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }`,
    fragmentSource: `
      precision highp float;
      uniform sampler2D dawn;
      uniform vec3 mist;
      varying vec2 skyUV;
      varying float elevation;
      void main() {
        vec3 clouds = texture2D(dawn, skyUV).rgb;
        gl_FragColor = vec4(mix(mist, clouds, smoothstep(0.075, 0.32, elevation)), 1.0);
      }`,
  }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'mist'], samplers: ['dawn'] });
  material.backFaceCulling = source.backFaceCulling;
  material.setTexture('dawn', source.albedoTexture);
  material.setColor3('mist', mist);
  sky.material = material;
}
