// Moves the cards' grains (CardGrains.ts). One texel per grain:
// xy = how far it is from its place, along the spiral's surface (around, up), world units.

#define TAU 6.28318530718

uniform sampler2D uState;
uniform sampler2D uFlow;    // the clouds' currents: (angle / 2 PI, height), field heights per second
uniform vec2 uCardFlow;     // the cards' own velocity, same units
uniform vec2 uTiles;        // cards across and down this texture
uniform vec2 uGrid;         // grains per card
uniform float uScroll;      // in cards, 0..uCount
uniform float uCount;       // cards on the spiral
uniform float uTime;
uniform float uDelta;       // seconds
uniform float uReach;       // cards further up or down than this are off screen
uniform float uCalm;        // 0 = moving or only just stopped, 1 = settled down

varying vec2 vUv;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 at = vUv * uTiles;
  vec2 tile = floor(at);
  vec2 cell = floor(fract(at) * uGrid);
  vec2 card = ((cell + 0.5) / uGrid - 0.5) * vec2(1.7, 1.0); // place on the card, card units
  float index = tile.y * uTiles.x + tile.x;

  vec2 away = texture2D(uState, vUv).xy;

  // Where the grain is now. Same layout as ProjectPlane.update(); a card's right is
  // toward SMALLER angles.
  float k = mod(index - uScroll, uCount) - floor(uCount * 0.5);
  // PERF: off screen, every grain is simply home.
  if (abs(k * VERTICAL_GAP - 0.8) > uReach) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec2 p = vec2(k * ANGLE_GAP * RADIUS - card.x, k * VERTICAL_GAP - 0.8 + card.y) + away;
  vec2 flow = texture2D(uFlow, vec2(p.x / (RADIUS * TAU), p.y / FIELD_HEIGHT + 0.5)).xy;

  // Wind as the card feels it: the headwind of its own movement, bent by the currents.
  // Only partly: the fluid right at the cards moves along with them, and would shelter
  // the grains completely.
  vec2 wind = (flow * 0.55 - uCardFlow) * FIELD_HEIGHT;
  // Small eddies, too fine for the fluid's grid; they curl the trails into wisps.
  vec2 eddy = vec2(cos(p.y * 5.0 + 1.5 * sin(p.x * 3.0 + uTime)), sin(p.x * 5.0 + 1.5 * cos(p.y * 4.0 - uTime)));
  wind += eddy * 0.35 * length(wind);

  // How loosely it sits: whole patches go together, edges more than the middle, and some
  // grains in a patch more than others, which draws a patch out into a wisp.
  vec2 rim = abs(card) - vec2(0.85, 0.5);
  float edge = smoothstep(-0.25, 0.0, max(rim.x, rim.y));
  float patchy = noise(card * 3.0 + index * 7.3) * 0.65 + noise(card * 8.0 + index * 3.1) * 0.35;
  float loose = smoothstep(1.0 - LOOSE, 1.35 - LOOSE, patchy + 0.3 * edge);
  loose *= 0.15 + 0.85 * pow(hash(cell + index * 131.0), 2.0);

  away += wind * loose * SWEEP * uDelta;

  // Home again: a pull, plus a steady grip that light wind can't overcome and that
  // makes the last bit of the way finish instead of creeping. Firm while the card moves,
  // or the trails would never end. After a stop it lets go, then gathers gently, and
  // sooner for some grains than for others, so they trickle in.
  float speed = length(uCardFlow) * FIELD_HEIGHT;
  float windy = speed / (speed + 0.4);
  float own = hash(cell * 1.7 + index * 57.0 + 9.0);
  float ease = uCalm * uCalm * (3.0 - 2.0 * uCalm);
  float pull = mix(RETURN * mix(0.6, 1.4, own) * mix(0.12, 1.0, ease), PULL, windy);
  float grip = mix(0.1 * ease, HOLD, windy) * (0.15 + 0.85 * loose);
  away *= exp(-pull * uDelta);
  float far = length(away);
  away *= max(far - grip * uDelta, 0.0) / max(far, 1e-5);

  gl_FragColor = vec4(away, 0.0, 1.0);
}
