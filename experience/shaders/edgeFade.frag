// Post pass: add the fog, then fade the top and bottom 30% of the frame to TRANSPARENT, so the
// cards dissolve into the page behind the canvas.

uniform sampler2D tDiffuse; // the rendered scene (filled in by ShaderPass)
uniform sampler2D tDepth;
uniform sampler2D tFogLight; // four layers, nearest first, see Fog.ts
uniform sampler2D tFogAlpha;
uniform float uFog;
uniform vec3 uFogShadow;
uniform vec3 uFogLit;
uniform vec2 uView;          // half the view's size at distance 1
uniform float uDrag;
uniform vec2 uNearFar;

varying vec2 vUv;

float remap(float v, float a1, float b1, float a2, float b2) {
  return a2 + (v - a1) * (b2 - a2) / (b1 - a1);
}

// Which fog layers are in front of whatever was drawn at this pixel (1 = in front).
// There are only three kinds of solid things, each with its own place between the layers:
// near cards, beads around the axis, far cards.
vec4 layersInFront() {
  float depth = texture2D(tDepth, vUv).x;
  if (depth > 0.99999) return vec4(1.0); // nothing there
  float away = uNearFar.x * uNearFar.y / (uNearFar.y - depth * (uNearFar.y - uNearFar.x));
  vec3 p = vec3((vUv * 2.0 - 1.0) * uView * away, 8.0 - away); // the camera is at z = 8
  p.x -= p.y * p.y * 0.05 + uDrag; // undo the column curve of plane.vert
  float bead = 1.0 - smoothstep(1.7, 2.2, length(p.xz));
  float behind = 1.0 - smoothstep(-0.5, 0.5, p.z); // soft, for cards seen side-on
  return vec4(1.0, max(behind, bead), behind * (1.0 - bead), 0.0);
}

vec4 addFog(vec4 scene) {
  vec4 light = texture2D(tFogLight, vUv);
  vec4 alpha = texture2D(tFogAlpha, vUv);
  vec4 front = layersInFront();
  // All colours here are premultiplied. First the layers behind, nearest first: they
  // only show where the scene is see-through (a card's soft edge).
  for (int i = 0; i < 4; i++) {
    vec4 layer = vec4(uFogShadow * alpha[i] + (uFogLit - uFogShadow) * light[i], alpha[i]);
    scene += (1.0 - scene.a) * layer * (1.0 - front[i]);
  }
  // Then the ones in front, farthest first.
  for (int i = 3; i >= 0; i--) {
    vec4 layer = vec4(uFogShadow * alpha[i] + (uFogLit - uFogShadow) * light[i], alpha[i]) * front[i];
    scene = layer + scene * (1.0 - layer.a);
  }
  return scene;
}

void main() {
  float bottom = clamp(remap(vUv.y, 0.0, 0.3, 1.0, 0.0), 0.0, 1.0);
  float top    = clamp(remap(vUv.y, 0.7, 1.0, 0.0, 1.0), 0.0, 1.0);
  float strength = clamp(top + bottom, 0.0, 1.0);

  vec4 scene = texture2D(tDiffuse, vUv);
  if (uFog > 0.0) scene = addFog(scene);
  float f = 1.0 - strength;

  // PREMULTIPLIED: scale rgb AND alpha by f, not just alpha.
  // The scene target already holds premultiplied colour: it was cleared to
  // (0,0,0,0) and the cards were drawn with SRC_ALPHA / ONE_MINUS_SRC_ALPHA
  // blending, so every texel is (colour * a, a). The canvas is premultiplied too
  // (WebGLRenderer default), and the browser composites it as
  //   page * (1 - a) + rgb.
  // Fading alpha alone would leave rgb at full strength while letting the page
  // through, i.e. page + card: the faded edges would glow brighter than the
  // card. Scaling both keeps it a true fade: page * (1 - a*f) + colour * a*f.
  // Where a card is solid (a = 1) and f = 1, the output is the texel unchanged,
  // so card colours are identical to the old opaque canvas.
  gl_FragColor = vec4(scene.rgb * f, scene.a * f);
}
