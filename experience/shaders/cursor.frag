// Cursor card fragment shader: a base image with up to 8 wipes stacked on top.
// Each wipe layer has its own progress, so several can play at once (see CursorPlane.ts).

#define PI 3.14159265359
// The slot count must match CursorPlane.MAX_WIPES and the LAYER(0..7) lines below.
#define MAX_WIPES 8

uniform sampler2D uTexture;              // base image (under every wipe)
uniform vec2 uImageSizes;
uniform sampler2D uLayerTex[MAX_WIPES];  // wipe layers, oldest first = drawn bottom to top
uniform vec2 uLayerSizes[MAX_WIPES];
uniform float uLayerMix[MAX_WIPES];      // 0 = not started (or unused slot), ~1 = covers the card
uniform float uLayerDir[MAX_WIPES];      // +1 rises from the bottom, -1 drops from the top
uniform vec2 uPlaneSizes;
uniform float uRevealProgress;           // card-level appear/disappear (squircle mask)

varying vec2 vUv;

// object-fit: cover, for one image on this card.
vec2 coverUv(vec2 uv, vec2 imageSizes) {
  vec2 ratio = vec2(
    min((uPlaneSizes.x / uPlaneSizes.y) / (imageSizes.x / imageSizes.y), 1.0),
    min((uPlaneSizes.y / uPlaneSizes.x) / (imageSizes.y / imageSizes.x), 1.0)
  );
  return uv * ratio + (1.0 - ratio) * 0.5;
}

// Same corner shape as plane.frag (keep these two in sync).
#define CORNER_RADIUS 0.07  // in card units (card is 1 x 0.59); as round as the cards on the spiral
#define SQUIRCLE_N 4.0

// Squircle corners: a rounded rect whose corners are SUPERELLIPSE arcs,
// |x|^n + |y|^n = r^n, instead of circles (n = 2). n = 4 is the classic squircle:
// the edge stays straight longer and curves more smoothly (no visible "kink"
// where the straight edge meets the arc, unlike a circular corner).
// Not an exact distance in the corners, but close enough for an AA'd mask.
// The radius is clamped to the current half-size, so it can't fold over itself
// while the card is still growing during the reveal.
float squircleSDF(vec2 p, vec2 halfSize, float radius, float n) {
  radius = min(radius, min(halfSize.x, halfSize.y));
  vec2 d = abs(p) - halfSize + radius;
  vec2 q = max(d, 0.0);
  // max(..., 1e-8): keep pow() away from pow(0, 1/n) on picky drivers.
  float corner = pow(max(pow(q.x, n) + pow(q.y, n), 1e-8), 1.0 / n);
  return corner + min(max(d.x, d.y), 0.0) - radius;
}


// Paint one wipe layer over `below`.
vec3 applyLayer(vec3 below, sampler2D tex, vec2 imageSizes, float progress, float dir) {
  if (progress <= 0.0) return below; // unused slot or not started: nothing to draw

  // The incoming image starts zoomed 15% and settles as it wipes in.
  float zoom = 1.15 - 0.15 * progress;
  vec2 uv = (coverUv(vUv, imageSizes) - 0.5) / zoom + 0.5;
  vec3 img = texture2D(tex, uv).rgb;

  // 0 at the edge the wipe starts from, 1 at the far edge.
  float along = dir > 0.0 ? vUv.y : 1.0 - vUv.y;
  // Bow the edge so it isn't a flat ruler line.
  along += sin(vUv.x * PI) * 0.01;
  // Soft edge. The front overshoots (x1.3) so the card is fully covered
  // by progress ~0.97, before the JS makes it the base at 0.98.
  // `soft` must stay > 0: smoothstep with equal edges is undefined in GLSL.
  float soft = 0.05;
  float front = progress * 1.3;
  float mask = 1.0 - smoothstep(front - soft, front, along);

  return mix(below, img, mask);
}

// Sampler arrays may only be indexed with constants in GLSL ES 3.00, so the
// layers are unrolled instead of looped.
#define LAYER(i) color = applyLayer(color, uLayerTex[i], uLayerSizes[i], uLayerMix[i], uLayerDir[i]);

void main() {
  vec3 color = texture2D(uTexture, coverUv(vUv, uImageSizes)).rgb;

  LAYER(0) LAYER(1) LAYER(2) LAYER(3) LAYER(4) LAYER(5) LAYER(6) LAYER(7)

  // --- card appear / disappear (same as plane.frag) ---
  float reveal = clamp(uRevealProgress, 0.0, 1.0);
  vec2 p = (vUv - 0.5) * uPlaneSizes;
  float sdf = squircleSDF(p, 0.5 * uPlaneSizes * reveal, CORNER_RADIUS, SQUIRCLE_N);
  float aa = fwidth(sdf);
  float alpha = (1.0 - smoothstep(-aa, aa, sdf)) * smoothstep(0.1, 1.0, uRevealProgress);

  gl_FragColor = vec4(color, alpha);
}
