// Project card fragment shader.

uniform sampler2D uTexture;
uniform float uColorStrength;   // hover darken, 0..0.55
uniform float uZoom;            // hover zoom, 1..1.05
uniform vec2 uPlaneSizes;       // plane aspect (1.7 x 1)
uniform vec2 uImageSizes;       // texture pixel size
uniform float uRevealProgress;  // 0 = collapsed, 1 = full card

varying vec2 vUv;

// Corner shape of the card mask (see squircleSDF). Shared with cursor.frag.
#define CORNER_RADIUS 0.12  // in card units (card is 1.7 x 1)
#define SQUIRCLE_N 4.0      // 2 = ordinary round corners, 4 = squircle, higher = squarer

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


void main() {
  // --- object-fit: cover -------------------------------------------------
  // Shrink the UV range on whichever axis the image overflows, then recentre.
  // This lets one geometry show images of any aspect without stretching.
  vec2 ratio = vec2(
    min((uPlaneSizes.x / uPlaneSizes.y) / (uImageSizes.x / uImageSizes.y), 1.0),
    min((uPlaneSizes.y / uPlaneSizes.x) / (uImageSizes.y / uImageSizes.x), 1.0)
  );
  vec2 uv = vUv * ratio + (1.0 - ratio) * 0.5;

  vec4 color;

  if (gl_FrontFacing) {
    // Front: zoom from the centre and darken toward black on hover.
    vec2 zoomedUv = (uv - 0.5) / uZoom + 0.5;
    color = texture2D(uTexture, zoomedUv);
    color.rgb = mix(color.rgb, vec3(0.0), uColorStrength);
  } else {
    // Back faces (cards on the far side of the helix): a 3x3 Gaussian-ish blur
    // with a wide 40px tap spacing. 9 texture reads, no extra render target.
    // It's a cheap "frosted" back that reads as depth.
    float o = 40.0 / 512.0;
    vec4 c = vec4(0.0);
    c += texture2D(uTexture, uv + vec2(-o, -o)) * 1.0;
    c += texture2D(uTexture, uv + vec2( 0., -o)) * 2.0;
    c += texture2D(uTexture, uv + vec2( o, -o)) * 1.0;
    c += texture2D(uTexture, uv + vec2(-o, 0.)) * 2.0;
    c += texture2D(uTexture, uv)                * 4.0;
    c += texture2D(uTexture, uv + vec2( o, 0.)) * 2.0;
    c += texture2D(uTexture, uv + vec2(-o,  o)) * 1.0;
    c += texture2D(uTexture, uv + vec2( 0.,  o)) * 2.0;
    c += texture2D(uTexture, uv + vec2( o,  o)) * 1.0;
    color = c / 16.0;
  }

  // --- reveal / hide mask --------------------------------------------------
  // Instead of scaling the mesh, shrink a squircle mask inside it, so the card
  // opens from its centre. Free anti-aliasing via smoothstep on the SDF.
  float reveal = clamp(uRevealProgress, 0.0, 1.0);
  // Measured in the card's real size, not UV space, so a radius stays round on any aspect.
  vec2 p = (vUv - 0.5) * uPlaneSizes;
  float sdf = squircleSDF(p, 0.5 * uPlaneSizes * reveal, CORNER_RADIUS, SQUIRCLE_N);
  // fwidth: how much the SDF changes per screen pixel, giving a crisp 1px edge at any size.
  float aa = fwidth(sdf);
  float alpha = 1.0 - smoothstep(-aa, aa, sdf);
  alpha *= smoothstep(0.1, 1.0, uRevealProgress);

  // (The original writes gl_FragColor twice; only the second line counts.)
  gl_FragColor = vec4(color.rgb, alpha);
}
