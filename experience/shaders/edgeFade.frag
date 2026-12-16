// Post pass: add the fog, then fade the top and bottom 30% of the frame to TRANSPARENT, so the
// cards dissolve into the page behind the canvas. The fog comes with sun- or moonlit air.
// sunlight.glsl comes before this.

uniform sampler2D tDiffuse; // the rendered scene (filled in by ShaderPass)
uniform sampler2D tDepth;
uniform sampler2D tFogLight; // four layers, nearest first, see Fog.ts
uniform sampler2D tFogAlpha;
uniform float uFog;
uniform vec3 uFogShadow;
uniform vec3 uFogShadowLow;  // the shadows near the bottom of the screen
uniform vec3 uFogLit;
uniform vec2 uView;          // half the view's size at distance 1
uniform float uDrag;
uniform vec2 uNearFar;
uniform sampler2D tAirLit;   // haze in the light, and in the shade; same four layers (LightRays.ts)
uniform sampler2D tAirDark;
uniform float uRays;         // 0 = no light, 1 = full
uniform vec3 uAirLit;        // their colours
uniform vec3 uAirDark;
uniform vec2 uAir;           // how thick each looks
uniform float uShadows;      // how dark a card gets in the shade
uniform vec3 uTint;          // and how the sun tints it in the light
uniform float uRim;          // silver edges on the clouds

uniform float uOnCards;      // how much haze shows in front of a card

varying vec2 vUv;

float remap(float v, float a1, float b1, float a2, float b2) {
  return a2 + (v - a1) * (b2 - a2) / (b1 - a1);
}

// Where the thing drawn at this pixel is.
vec3 placeAt(float depth) {
  float away = uNearFar.x * uNearFar.y / (uNearFar.y - depth * (uNearFar.y - uNearFar.x));
  vec3 p = vec3((vUv * 2.0 - 1.0) * uView * away, 8.0 - away); // the camera is at z = 8
  p.x -= p.y * p.y * 0.05 + uDrag; // undo the column curve of plane.vert
  return p;
}

// Which layers are in front of it (1 = in front). There are only three kinds of solid things,
// each with its own place between the layers: near cards, beads around the axis, far cards.
vec4 layersInFront(vec3 p) {
  float bead = 1.0 - smoothstep(1.7, 2.2, length(p.xz));
  float behind = 1.0 - smoothstep(-0.5, 0.5, p.z); // soft, for cards seen side-on
  return vec4(1.0, max(behind, bead), behind * (1.0 - bead), 0.0);
}

// All colours here are premultiplied. `over` puts a in front of b.
vec4 over(vec4 a, vec4 b) {
  return a + b * (1.0 - a.a);
}

vec4 addFog(vec4 scene) {
  vec4 light = texture2D(tFogLight, vUv);
  vec4 alpha = texture2D(tFogAlpha, vUv);
  vec4 airLit = vec4(0.0);
  vec4 airDark = vec4(0.0);
  vec4 front = vec4(1.0);

  float depth = texture2D(tDepth, vUv).x;
  bool solid = depth < 0.99999;
  vec3 p;
  if (solid) {
    p = placeAt(depth);
    front = layersInFront(p);
  }

  if (uRays > 0.0) {
    // Clouds and cards cast soft shadows on the cards.
    if (solid) {
      vec3 sunny = mix(vec3(1.0 - uShadows), uTint, sunAt(p));
      scene.rgb = min(scene.rgb * mix(vec3(1.0), sunny, uRays), scene.a);
    }
    airLit = 1.0 - exp(-uAir.x * uRays * texture2D(tAirLit, vUv));
    airDark = 1.0 - exp(-uAir.y * uRays * texture2D(tAirDark, vUv));
    airLit *= mix(vec4(1.0), vec4(uOnCards), front * scene.a); // keep the photos clear
    // The light comes from behind, so a cloud's thin edges light up.
    light = min(light * (1.0 + uRim * uRays * (1.0 - alpha)), alpha);
  }

  // Each layer is a slice of cloud with lit and shaded air behind it. First the slices behind
  // the scene, nearest first: they only show where it's see-through (a card's soft edge).
  vec3 shadow = mix(uFogShadowLow, uFogShadow, smoothstep(0.1, 0.75, vUv.y));
  vec4 behind = vec4(0.0);
  vec4 before = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 cloud = vec4(shadow * alpha[i] + (uFogLit - shadow) * light[i], alpha[i]);
    vec4 air = over(vec4(uAirLit, 1.0) * airLit[i], vec4(uAirDark, 1.0) * airDark[i]);
    vec4 slice = over(cloud, air);
    before = over(before, slice * front[i]);
    behind = over(behind, slice * (1.0 - front[i]));
  }
  return over(before, over(scene, behind));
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
  scene *= f;
  // A pinch of noise: long soft gradients show steps otherwise.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  gl_FragColor = scene + grain / 255.0 * step(0.004, scene.a) * step(0.001, uRays);
}
