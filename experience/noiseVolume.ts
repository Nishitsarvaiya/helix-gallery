import { LinearFilter, NoBlending, RepeatWrapping, ShaderMaterial, Uniform, WebGL3DRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import fragmentShader from './shaders/noise3d.frag?raw';

/**
 * A 64³ block of tiling noise for the clouds' billows, made once on the GPU (64 tiny
 * draws, no download). 1 MB. The caller disposes the returned target.
 */
export function createNoiseVolume(renderer: WebGLRenderer, size = 64) {
  const target = new WebGL3DRenderTarget(size, size, size, {
    depthBuffer: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
  target.texture.wrapS = target.texture.wrapT = target.texture.wrapR = RepeatWrapping;

  const slice = new Uniform(0);
  const material = new ShaderMaterial({
    uniforms: { uSlice: slice },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  });
  const quad = new FullScreenQuad(material);
  for (let z = 0; z < size; z++) {
    slice.value = (z + 0.5) / size;
    renderer.setRenderTarget(target, z);
    quad.render(renderer);
  }
  renderer.setRenderTarget(null);
  quad.dispose();
  material.dispose();
  return target;
}
