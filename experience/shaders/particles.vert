// The bead column: where every bead is, how big, and its colour. See ParticleColumn.ts (defines, uniforms).

#define SPAN 8.0        // height of the column; taller than the view, so the wrap is off-screen
#define SHAPE_FOLLOW 0.8 // how much of the spiral's climb the swirls themselves take
// The tornado's height: its foot and top sit just inside the faded edges of the screen.
#define FOOT_Y -1.9     // these two: keep in sync with clouds.frag
#define TOP_Y 2.1
#define ARMS 3.0        // spiral bands winding up its wall
#define DRAG 0.8        // sideways drag while scrolling; the cards' is 2.0 (plane.vert)

// position = start: (angle, height 0..1, radius)
attribute vec4 aRandom; // size, how closely it follows the scroll, colour, stream (0 = column, 1..3)

uniform float uTime;
uniform float uScrollOffset;
uniform float uScrollSpeed;
uniform float uStir;
uniform float uShown;
uniform float uViewHeight;
uniform sampler2D uFluid; // the cursor's currents: displacement in screen heights
uniform float uClock;    // seconds; for twinkling, unlike uTime it isn't slowed down
uniform vec3 uRamp[5];   // colours from the sparse outside to the heart of a cluster

varying vec3 vColor;
varying float vShade;    // light reaching this grain, 0..1
varying vec2 vAxis;      // direction of its streak on screen
varying vec4 vRandom;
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

// 0 at the tornado's foot, 1 at its top.
float heightIn(float y) {
  return (y - FOOT_Y) / (TOP_Y - FOOT_Y);
}

// How far around a bead has been carried by the time it's at this height: a vortex turns
// faster the narrower it gets, so the bands wind up tightly toward the foot.
float twistAt(float y) {
  return -4.0 * exp(-3.0 * heightIn(y));
}

vec4 toView(vec3 world) {
  vec4 view = viewMatrix * vec4(world, 1.0);
  view.x += world.y * world.y * 0.05 + uScrollSpeed * DRAG; // same column curve as plane.vert
  return view;
}

void main() {
  // --- Where the scroll has carried it: the cards' screw motion (turn + climb) ---
  // Some beads keep up with the cards, others lag, so the column shears as it moves.
  float follow = mix(0.6, 1.0, aRandom.y);
  float spin = uTime * 0.6 - uScrollOffset * ANGLE_GAP * SPIN; // the whole vortex
  float angle = position.x - uScrollOffset * ANGLE_GAP * SPIN * follow + uTime * 0.6;
  float y = position.y * SPAN - uScrollOffset * VERTICAL_GAP * follow + uTime * 0.25;
  y = mod(y, SPAN) - SPAN * 0.5;

  // --- Funnel: a thin foot opening into a wide top ---
  float up = clamp(heightIn(y), 0.0, 1.0);
  float wall = RADIUS * mix(FOOT, TOP, pow(up, 1.9)) * mix(0.4, 1.0, uShown) * (1.0 + 0.2 * uStir);
  float radius = wall * mix(0.55, 1.0, position.z / RADIUS); // mostly wall, hollow inside
  // Gather the beads into bands that climb the wall.
  angle += twistAt(y);
  angle -= 0.28 * sin(ARMS * (angle - spin - twistAt(y)));

  if (aRandom.w > 0.5) {
    // Outer streams: three ribbons at the cards' own pitch, so beads climb alongside the
    // cards. `angle` only spreads them across the ribbon.
    angle = aRandom.w * 2.0944 + y * (ANGLE_GAP / VERTICAL_GAP) + uTime * 0.8
      + 0.35 * sin(position.x) + 0.2 * sin(uTime * 2.0 + position.x * 3.0);
    y += 0.12 * cos(position.x);
    // Just outside the wall: debris flung around the foot, loose wisps at the top.
    radius = wall * 1.15 + (position.z - RADIUS) * mix(0.7, 0.2, up) * uShown;
  }
  vec3 start = vec3(cos(angle) * radius, y, sin(angle) * radius);

  // The column winds around its axis like a loose rope. The winding travels with the
  // scroll, opens up while you scroll and relaxes when you stop.
  float wind = y * 1.5 + uScrollOffset * ANGLE_GAP * 0.5 + length(start.xz) * 1.5 + uTime;
  start.xz += vec2(cos(wind), sin(wind)) * SPIRAL * (0.35 + 0.65 * uStir) * uShown * (aRandom.w > 0.5 ? 0.4 : 1.0) * mix(0.4, 1.0, up);
  // The whole funnel leans and bends, its foot wandering the most.
  float sway = uScrollOffset * 0.25 + uTime * 0.8;
  vec2 axis = vec2(sin(y * 1.1 + sway), cos(y * 0.9 + sway * 0.7)) * SWAY * mix(1.0, 0.25, up) * uShown;
  start.xz += axis;
  // A few stragglers trail far behind the rest, then catch up.
  start.y += clamp(uScrollSpeed * 3.0, -1.0, 1.0) * pow(aRandom.y, 10.0);

  // --- Swirl: follow the flow in three steps, big bends to small curls ---
  // The flow pattern climbs with the scroll too, so you see whole wisps rise or sink.
  vec3 climb = vec3(0.0, uScrollOffset * VERTICAL_GAP * SHAPE_FOLLOW, 0.0);
  float amount = SWIRL * (1.0 + 0.9 * uStir) * mix(0.3, 1.0, uShown);
  vec3 p = start;
  p += flow((p + climb) * 2.1 + uTime * 0.7) * 0.13 * amount;
  p += flow((p + climb).yzx * 4.7 - uTime * 0.9) * 0.065 * amount;
  p += flow((p + climb).zxy * 10.0 + uTime * 1.3) * 0.028 * amount;

  // --- Roughness: break up what the flow leaves too smooth ---
  // Every bead sits off its ideal spot. Cubed, so most barely move and a few flake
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

  // --- Cursor: carried by the current at its spot on screen; dust a little further ---
  vec4 view = toView(p);
  vec4 home = projectionMatrix * view;
  vec2 current = texture2D(uFluid, home.xy / home.w * 0.5 + 0.5).xy * FLUID * mix(1.25, 0.75, aRandom.x);
  current /= 1.0 + 1.5 * length(current);                    // a violent swipe levels off
  float screenHeight = 2.0 * -view.z / projectionMatrix[1][1]; // in world units, at this depth
  vec3 carried = vec3(current, random.z * length(current) * 0.4) * screenHeight * uShown;
  view.xyz += carried;
  vec4 clip = projectionMatrix * view;
  gl_Position = clip;

  // --- Size: small beads of fairly even size, a few larger; each one breathes a little ---
  float size = SIZE * (0.006 + 0.01 * aRandom.x + 0.014 * pow(aRandom.x, 16.0)) * smoothstep(0.0, 0.6, uShown);
  size *= 1.0 + 0.15 * sin(uClock * 3.0 + aRandom.y * 20.0);
  float toPixels = 0.5 * uViewHeight;
  float ball = max(size * projectionMatrix[1][1] * toPixels / clip.w, 0.75) * mix(0.5, 1.0, keep);
  if (keep < 0.12) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // in a gap: off-screen, costs nothing
  vRandom = aRandom;
  vSpin = random.z * 0.6 + uScrollOffset * random.y * 2.5; // tumbles as you scroll

  // --- Streak: how far it moved on screen over the last STREAK frames ---
  float moved = uScrollSpeed * follow * STREAK;
  vec3 before = turn(p, moved * (ANGLE_GAP * SPIN + VERTICAL_GAP * (twistAt(p.y + 0.05) - twistAt(p.y - 0.05)) * 10.0));
  before.y += moved * VERTICAL_GAP;
  vec4 viewBefore = toView(before);
  viewBefore.xyz += carried;
  vec4 clipBefore = projectionMatrix * viewBefore;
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
  vec3 outward = normalize(vec3(p.x - axis.x, (p.y - start.y) * 1.5, p.z - axis.y) + 1e-4);
  float lit = 0.5 + 0.5 * dot(outward, normalize(vec3(-0.5, 0.6, 0.62)));
  float depth = smoothstep(0.35, 0.95, length(p.xz - axis) / wall); // 0 deep inside, 1 at the surface
  // Gentle: the beads' own sheen and colour do most of the work.
  vShade = mix(0.5, 1.0, smoothstep(0.1, 0.75, lit)) * mix(0.55, 1.0, depth);
  vShade *= mix(1.0, 0.65, smoothstep(7.6, 9.4, clip.w)); // farther = dimmer (the axis is at 8)

  // --- Colour: clusters: black hearts in a cloud of dark greys ---
  // The cluster pattern is fixed to the column, so whole blooms rise and sink with the
  // scroll. Each bead strays a little, which keeps the colours mixed instead of banded.
  vec3 c = p + climb;
  float bloom = sin(c.y * 2.1 + 1.3 * sin(c.x * 2.6 + 0.8)) + 0.7 * sin(c.y * 3.7 + c.z * 3.1 + 2.0) + 0.4 * sin(c.x * 6.0 - c.y * 5.0);
  float heat = 0.4 + 0.25 * bloom + 0.3 * (aRandom.z - 0.5);
  heat -= 0.45 * smoothstep(1.15, 2.2, length(start.xz - axis) / wall); // cooler away from the wall
  heat = clamp(heat, 0.0, 0.999) * 4.0;
  int step0 = int(floor(heat));
  vec3 from = uRamp[0];
  vec3 to = uRamp[1];
  if (step0 == 1) { from = uRamp[1]; to = uRamp[2]; }
  else if (step0 == 2) { from = uRamp[2]; to = uRamp[3]; }
  else if (step0 == 3) { from = uRamp[3]; to = uRamp[4]; }
  vColor = mix(from, to, fract(heat)) * mix(0.75, 1.15, fract(aRandom.z * 17.3));
}
