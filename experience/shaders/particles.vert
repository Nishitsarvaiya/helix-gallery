// The grain column's motion, all of it. See ParticleColumn.ts (defines, uniforms).

#define SPAN 8.0        // height of the column; taller than the view, so the wrap is off-screen
#define SHAPE_FOLLOW 0.8 // how much of the spiral's climb the swirls themselves take
#define DRAG 0.8        // sideways drag while scrolling; the cards' is 2.0 (plane.vert)

// position = start: (angle, height 0..1, radius)
attribute vec3 aRandom; // size, how closely it follows the scroll, shade of grey

uniform float uTime;
uniform float uScrollOffset;
uniform float uScrollSpeed;
uniform float uStir;
uniform float uShown;
uniform float uViewHeight;
uniform vec2 uTones; // darkest and lightest grey

varying float vTone;     // this grain's grey
varying float vShade;    // light reaching this grain, 0..1
varying vec2 vAxis;      // direction of its streak on screen
varying float vPixels;   // radius on screen
varying float vSeed;     // 0..1, different per grain
varying float vSpin;     // how far it has tumbled, radians
varying vec2 vShape;     // (grain radius, half streak length) as shares of the sprite

// A smooth flow that neither piles up nor thins out (it has no divergence), so it folds
// the column into wisps the way ink moves in water. Just six sines.
vec3 flow(vec3 p) {
  return vec3(sin(p.z) + cos(p.y), sin(p.x) + cos(p.z), sin(p.y) + cos(p.x));
}

vec3 turn(vec3 p, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}

vec4 toClip(vec3 world) {
  vec4 view = viewMatrix * vec4(world, 1.0);
  view.x += world.y * world.y * 0.05 + uScrollSpeed * DRAG; // same column curve as plane.vert
  return projectionMatrix * view;
}

void main() {
  // --- Where the scroll has carried it: the cards' screw motion (turn + climb) ---
  // Some grains keep up with the cards, others lag, so the column shears as it moves.
  float follow = mix(0.6, 1.0, aRandom.y);
  float angle = position.x - uScrollOffset * ANGLE_GAP * follow + uTime * 0.6;
  float y = position.y * SPAN - uScrollOffset * VERTICAL_GAP * follow + uTime * 0.25;
  y = mod(y, SPAN) - SPAN * 0.5;
  float radius = position.z * mix(0.4, 1.0, uShown) * (1.0 + 0.35 * uStir);
  vec3 start = vec3(cos(angle) * radius, y, sin(angle) * radius);

  // --- Swirl: follow the flow in three steps, big bends to small curls ---
  // The flow pattern climbs with the scroll too, so you see whole wisps rise or sink.
  vec3 climb = vec3(0.0, uScrollOffset * VERTICAL_GAP * SHAPE_FOLLOW, 0.0);
  float amount = SWIRL * (1.0 + 0.9 * uStir) * mix(0.3, 1.0, uShown);
  vec3 p = start;
  p += flow((p + climb) * 2.1 + uTime * 0.7) * 0.13 * amount;
  p += flow((p + climb).yzx * 4.7 - uTime * 0.9) * 0.065 * amount;
  p += flow((p + climb).zxy * 10.0 + uTime * 1.3) * 0.028 * amount;

  // --- Roughness: break up what the flow leaves too smooth ---
  // Every grain sits off its ideal spot. Cubed, so most barely move and a few flake
  // well away from the edge.
  vec3 random = fract(aRandom.yzx * vec3(91.7, 57.3, 73.1)) * 2.0 - 1.0;
  p += random * random * random * 0.16 * ROUGH;
  // Rattle while scrolling: tied to the scroll, so it stops dead when the scroll does.
  p += sin(uScrollOffset * (30.0 + 20.0 * random.yzx) + random * 40.0) * 0.014 * uStir * ROUGH;

  // Clumps and torn gaps, carried along with the wisps. The random part frays the edge
  // of a gap instead of cutting it clean.
  vec3 q = p + climb;
  float density = dot(sin(q * 6.3 + 1.7), cos(q.yzx * 4.9)) + 0.6 * dot(sin(q.zxy * 13.0), cos(q.yzx * 11.0));
  float keep = mix(1.0, smoothstep(-0.9, 0.5, density + random.x * 0.9), min(ROUGH, 1.0));

  vec4 clip = toClip(p);
  gl_Position = clip;

  // --- Size: mostly dust, some grains, a few chunks ---
  float size = SIZE * (0.0045 + 0.011 * pow(aRandom.x, 3.0) + 0.026 * pow(aRandom.x, 28.0)) * smoothstep(0.0, 0.6, uShown);
  float toPixels = 0.5 * uViewHeight;
  float ball = max(size * projectionMatrix[1][1] * toPixels / clip.w, 0.75) * mix(0.5, 1.0, keep);
  if (keep < 0.12) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // in a gap: off-screen, costs nothing
  vPixels = ball;
  vSeed = fract(aRandom.x * 37.7 + aRandom.y * 11.3);
  vSpin = vSeed * 6.28318 + uScrollOffset * random.y * 2.5; // tumbles as you scroll

  // --- Streak: how far it moved on screen over the last STREAK frames ---
  float moved = uScrollSpeed * follow * STREAK;
  vec3 before = turn(p, moved * ANGLE_GAP);
  before.y += moved * VERTICAL_GAP;
  vec4 clipBefore = toClip(before);
  vec2 streak = (clip.xy / clip.w - clipBefore.xy / clipBefore.w) * toPixels;
  streak.x *= projectionMatrix[1][1] / projectionMatrix[0][0]; // aspect
  float len = length(streak);
  float halfStreak = min(len * 0.5, ball * 5.0);
  vAxis = len > 0.001 ? streak / len : vec2(0.0, 1.0);

  float halfSprite = ball + halfStreak;
  gl_PointSize = 2.0 * halfSprite;
  vShape = vec2(ball, halfStreak) / halfSprite;

  // --- Light on the column as a whole: this is what gives the cloud its volume ---
  // Lit from the upper left; the far side and the inside fall into shadow.
  vec3 outward = normalize(vec3(p.x, (p.y - start.y) * 1.5, p.z) + 1e-4);
  float lit = 0.5 + 0.5 * dot(outward, normalize(vec3(-0.5, 0.6, 0.62)));
  float depth = smoothstep(0.05, 0.42, length(p.xz)); // 0 deep inside, 1 at the surface
  // Each grain catches a bit more or less, so the shadow's edge is gritty, not a gradient.
  vShade = smoothstep(0.3, 0.68, lit + random.z * 0.16) * mix(0.3, 1.0, depth);

  vTone = mix(uTones.x, uTones.y, aRandom.z);
}
