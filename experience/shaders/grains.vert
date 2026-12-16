// A card's swept-off grains (CardGrains.ts). `position.xy` = the grain's place on the card, 0..1.

#define PI 3.14159265359
#define HOME 0.006 // closer than this it's part of the card; keep in sync with plane.frag

uniform sampler2D uGrains;
uniform vec2 uTiles;
uniform vec2 uTile;
uniform sampler2D uTexture;
uniform vec2 uPlaneSizes;
uniform vec2 uImageSizes;
uniform float uRevealProgress;
uniform float uScrollSpeed;
uniform float uSize;

varying vec3 vColor;
varying float vAlpha;
varying float vRound; // 0 = square cell of the card, 1 = soft round speck

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 cardUv = position.xy;
  vec2 away = textureLod(uGrains, (uTile + cardUv) / uTiles, 0.0).xy;
  float far = length(away);

  // Grains outside the card's rounded corners (or its reveal mask) don't exist.
  vec2 corner = max(abs(cardUv - 0.5) * uPlaneSizes - 0.5 * uPlaneSizes * clamp(uRevealProgress, 0.0, 1.0) + 0.12, 0.0) / 0.12;
  corner *= corner;
  if (far < HOME || dot(corner, corner) > 1.0 || uRevealProgress < 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // off screen, costs nothing
    gl_PointSize = 1.0;
    return;
  }

  // Its place on the card, bowed like plane.vert...
  vec3 home = vec3(cardUv - 0.5, sin(cardUv.x * PI) * 0.2);
  vec3 p = (modelMatrix * vec4(home, 1.0)).xyz;
  // ...then around the spiral and up, and a little off the surface, mostly outward.
  float turn = away.x / RADIUS;
  float c = cos(turn);
  float s = sin(turn);
  p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
  p.y += away.y;
  bool front = dot(modelMatrix[2].xyz, cameraPosition - modelMatrix[3].xyz) > 0.0;
  p.xz += normalize(p.xz) * ((front ? 0.015 : -0.015) + far * 0.4 * (hash(cardUv * 913.0) - 0.3));

  // The same bends as the card: column curve and scroll drag, see plane.vert.
  vec4 view = viewMatrix * vec4(p, 1.0);
  view.x += p.y * p.y * 0.05;
  view.x += (cos(cardUv.y * PI) * 0.8 + sin(cardUv.y * PI) * 2.0) * uScrollSpeed;
  gl_Position = projectionMatrix * view;

  // As big as its cell, so nothing shows when it lets go; further out it wears down.
  float height = length(modelMatrix[1].xyz) / ROWS;
  gl_PointSize = max(uSize * height / -view.z * mix(1.25, 0.9, smoothstep(0.0, 1.5, far)), 1.5);

  // It fades in as plane.frag fades its cell out, so nothing pops; then it thins with distance.
  vAlpha = smoothstep(HOME, 0.06, far) * mix(1.0, 0.25, smoothstep(0.1, 1.8, far));
  vRound = smoothstep(0.0, 0.1, far);

  // Its colour: object-fit: cover, as in plane.frag. Read from blurrier copies of the
  // picture the further it goes, so neighbours blend into a haze. Backs are blurred anyway.
  vec2 ratio = min(vec2(
    (uPlaneSizes.x / uPlaneSizes.y) / (uImageSizes.x / uImageSizes.y),
    (uPlaneSizes.y / uPlaneSizes.x) / (uImageSizes.y / uImageSizes.x)), 1.0);
  vColor = textureLod(uTexture, cardUv * ratio + (1.0 - ratio) * 0.5, front ? mix(1.5, 4.0, smoothstep(0.0, 1.0, far)) : 5.0).rgb;
}
