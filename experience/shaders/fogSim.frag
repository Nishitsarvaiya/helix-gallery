// What the cards do to the fog, and the smoke itself. One program each (FogField.ts).
// uv = (angle / 2 PI, height): the cylinder the cards travel on, unrolled.
// Flow is in field heights per second, as in fluid.frag.

#define TAU 6.28318530718

uniform sampler2D uFlow;
uniform sampler2D uOther;  // SMOKE: last frame's smoke
uniform float uAspect;
uniform float uDelta;      // seconds
uniform float uScroll;     // in cards, 0..1
uniform vec2 uCardFlow;    // the cards' own velocity
uniform float uCardSize;   // 1 = full, 0 = collapsed
uniform float uTime;

varying vec2 vUv;

// 1 under a card, 0 away from all of them. Same layout as ProjectPlane.update().
// Only cards within reach of this height are worth testing: two either side.
float cards() {
  float angle = vUv.x * TAU;
  float y = (vUv.y - 0.5) * FIELD_HEIGHT;
  float nearest = floor((y + 0.8) / VERTICAL_GAP + uScroll + 0.5);
  float covered = 0.0;
  for (int j = -2; j <= 2; j++) {
    float k = nearest + float(j) - uScroll;
    float across = mod(angle - k * ANGLE_GAP + 0.5 * TAU, TAU) - 0.5 * TAU;
    vec2 d = abs(vec2(across * RADIUS, y - k * VERTICAL_GAP + 0.8)) - vec2(0.82, 0.5) * uCardSize;
    covered = max(covered, 1.0 - smoothstep(-0.1, 0.1, max(d.x, d.y)));
  }
  return covered * uCardSize;
}

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

void main() {
  float card = cards();

#ifdef CARDS
  // Under a card the fluid moves WITH the card, also when the card stands still, so
  // currents have to find their way around it.
  gl_FragColor = vec4(mix(texture2D(uFlow, vUv).xy, uCardFlow, card * 0.6), 0.0, 1.0);
#endif

#ifdef SMOKE
  // Carried along by the flow.
  vec2 moved = uDelta * texture2D(uFlow, vUv).xy;
  vec3 before = texture2D(uOther, vUv - moved / vec2(uAspect, 1.0)).xyz;
  float smoke = before.x;

  // How far this bit has been pushed, in world units; clouds.frag moves its surface
  // detail along with it. Slowly forgotten (the further, the faster), or the detail
  // would end up stretched into threads.
  vec2 pushed = before.yz + moved * FIELD_HEIGHT;
  pushed *= exp(-uDelta * (0.3 + 0.8 * length(pushed)));

  // Billows to grow back into. Sampled in 3D on the cylinder, so there's no seam.
  float angle = vUv.x * TAU;
  vec3 p = vec3(cos(angle) * RADIUS, (vUv.y - 0.5) * FIELD_HEIGHT, sin(angle) * RADIUS) + 40.0;
  p.y -= uTime;
  float billows = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    billows += weight * noise(p * 0.9 + vec3(0.0, 0.0, uTime));
    p = p * 2.03 + 7.1;
    weight *= 0.5;
  }
  billows = smoothstep(0.3, 0.68, billows);

  smoke += (billows - smoke) * (1.0 - exp(-REFILL * uDelta));
  smoke *= mix(1.0, exp(-CLEAR * uDelta), card);
  gl_FragColor = vec4(smoke, pushed, card); // card: for sunlight.glsl
#endif
}
