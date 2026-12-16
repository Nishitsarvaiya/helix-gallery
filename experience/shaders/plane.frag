// Project card fragment shader.

uniform sampler2D uTexture;
uniform float uColorStrength;   // hover darken, 0..0.55
uniform float uZoom;            // hover zoom, 1..1.05
uniform vec2 uPlaneSizes;       // plane aspect (1.7 x 1)
uniform vec2 uImageSizes;       // texture pixel size
uniform float uRevealProgress;  // 0 = collapsed, 1 = full card

uniform float uBreak;           // 0 = sharp image, 1 = broken into grain (World.updateGrain)
uniform vec2 uDrift;            // direction of movement, length 0..1, card units
uniform float uCell;            // one grain, device pixels: the size of a cloud pixel
uniform float uFrame;
uniform sampler2D uGrains;      // which of its pixels have been swept off (CardGrains.ts)
uniform vec2 uTiles;
uniform vec2 uTile;
uniform float uSwept;           // 0 = none, skip the lookup

varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vLook;

#define TRAIL 0.5       // how far the loosest grains trail behind, card units (max: the room in plane.vert)
#define HOLES 0.35       // share of grains missing from the MIDDLE of a fully broken card
#define CRUMBLE 0.24     // how far in from the edge it crumbles faster than that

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


float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  // Screen-size of a step in the image. Taken before the grain scrambles things, or the
  // GPU would read the scramble as "tiny, far away" and pick a blurry mip level.
  vec2 dx = dFdx(vUv);
  vec2 dy = dFdy(vUv);

  vec2 cardUv = vUv; // which spot of the card this pixel shows
  float grain = 0.5;
  float lost = 1.0;
  if (uBreak > 0.0) {
    // The clouds' own pixel grid and dither (clouds.frag), so both flicker as one.
    vec2 cell = floor(gl_FragCoord.xy / uCell) + 0.5;
    grain = fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))) + uFrame * 0.61803399);

    // One colour per grain, instead of per pixel.
    vec2 toCentre = cell * uCell - gl_FragCoord.xy;
    cardUv += (dx * toCentre.x + dy * toCentre.y) * smoothstep(0.0, 0.15, uBreak);

    // Loose grains lag behind the card: here we see what belongs further ahead. Cubed,
    // so most barely move and the picture stays readable. These numbers stick to the
    // card, so gaps and clumps travel with it and only part of it flickers.
    vec2 spot = floor(cardUv * uPlaneSizes * 110.0);
    float loose = hash(spot);
    float sway = hash(spot + 71.0) - 0.5;
    vec2 shift = uDrift * (loose * loose * loose * TRAIL);
    shift += vec2(-uDrift.y, uDrift.x) * (sway * loose * 0.12);
    cardUv += shift / uPlaneSizes;
    lost = mix(hash(spot + 23.0), grain, 0.25); // mostly steady, a little flicker
  }

  // --- object-fit: cover -------------------------------------------------
  // Shrink the UV range on whichever axis the image overflows, then recentre.
  // This lets one geometry show images of any aspect without stretching.
  vec2 ratio = vec2(
    min((uPlaneSizes.x / uPlaneSizes.y) / (uImageSizes.x / uImageSizes.y), 1.0),
    min((uPlaneSizes.y / uPlaneSizes.x) / (uImageSizes.y / uImageSizes.x), 1.0)
  );
  vec2 uv = cardUv * ratio + (1.0 - ratio) * 0.5;

  vec4 color;

  if (gl_FrontFacing) {
    // Front: zoom from the centre and darken toward black on hover.
    vec2 zoomedUv = (uv - 0.5) / uZoom + 0.5;
    color = textureGrad(uTexture, zoomedUv, dx * ratio, dy * ratio);
    color.rgb = mix(color.rgb, vec3(0.0), uColorStrength);
    // A glossy print: hardly a mirror when you look straight at it, more and more so from
    // the side (Schlick's formula). The sun shows up as a soft streak as a card turns.
    vec3 look = normalize(vLook);
    vec3 normal = normalize(vNormalWorld);
    float mirror = 0.04 + 0.96 * pow(1.0 - clamp(-dot(look, normal), 0.0, 1.0), 5.0);
    vec3 sheen = min(skyAt(reflect(look, normal), 2.0) * mirror * GLOSS, vec3(0.5));
    color.rgb += sheen * (1.0 - color.rgb);
  } else {
    // Back faces (cards on the far side of the helix): a 3x3 Gaussian-ish blur
    // with a wide 40px tap spacing. 9 texture reads, no extra render target.
    // It's a cheap "frosted" back that reads as depth.
    float o = 40.0 / 512.0;
    vec2 gx = dx * ratio;
    vec2 gy = dy * ratio;
    vec4 c = vec4(0.0);
    c += textureGrad(uTexture, uv + vec2(-o, -o), gx, gy) * 1.0;
    c += textureGrad(uTexture, uv + vec2( 0., -o), gx, gy) * 2.0;
    c += textureGrad(uTexture, uv + vec2( o, -o), gx, gy) * 1.0;
    c += textureGrad(uTexture, uv + vec2(-o, 0.), gx, gy) * 2.0;
    c += textureGrad(uTexture, uv, gx, gy)                * 4.0;
    c += textureGrad(uTexture, uv + vec2( o, 0.), gx, gy) * 2.0;
    c += textureGrad(uTexture, uv + vec2(-o,  o), gx, gy) * 1.0;
    c += textureGrad(uTexture, uv + vec2( 0.,  o), gx, gy) * 2.0;
    c += textureGrad(uTexture, uv + vec2( o,  o), gx, gy) * 1.0;
    color = c / 16.0;
  }

  // --- reveal / hide mask --------------------------------------------------
  // Instead of scaling the mesh, shrink a squircle mask inside it, so the card
  // opens from its centre. Free anti-aliasing via smoothstep on the SDF.
  float reveal = clamp(uRevealProgress, 0.0, 1.0);
  // Measured in the card's real size, not UV space, so a radius stays round on any aspect.
  vec2 p = (cardUv - 0.5) * uPlaneSizes;
  float sdf = squircleSDF(p, 0.5 * uPlaneSizes * reveal, CORNER_RADIUS, SQUIRCLE_N);
  // fwidth: how much the SDF changes per screen pixel, giving a crisp 1px edge at any size.
  // Measured on the unbroken card: the grain's own jumps mustn't blur the edge.
  float aa = fwidth(squircleSDF((vUv - 0.5) * uPlaneSizes, 0.5 * uPlaneSizes * reveal, CORNER_RADIUS, SQUIRCLE_N));
  float alpha = 1.0 - smoothstep(-aa, aa, sdf);
  alpha *= smoothstep(0.1, 1.0, uRevealProgress);

  // --- swept off -----------------------------------------------------------
  // This spot's grain is out there somewhere, drawn by grains.vert: leave a hole. Faded, not cut:
  // the two swap over while the grain is still next to its place.
  if (uSwept > 0.0) {
    vec2 spot = clamp(cardUv, 0.001, 0.999);
    alpha *= 1.0 - smoothstep(0.006, 0.06, length(textureLod(uGrains, (uTile + spot) / uTiles, 0.0).xy));
  }

  // --- breaking up ---------------------------------------------------------
  // Each grain drops out once the loss passes its own number; the edges go first.
  if (uBreak > 0.0) {
    float edge = smoothstep(-CRUMBLE, 0.0, sdf);
    // A wide threshold: grains thin out one after another instead of switching off.
    alpha *= smoothstep(0.0, 0.4 * uBreak + 0.001, lost - uBreak * mix(HOLES, 1.0, edge));
    color.rgb *= 1.0 + (grain - 0.5) * 0.15 * uBreak; // the clouds' uneven light
  }

  // The corners must not hide the fog behind them: no depth there either.
  if (alpha < 0.01) discard;

  // (The original writes gl_FragColor twice; only the second line counts.)
  gl_FragColor = vec4(color.rgb, alpha);
}
