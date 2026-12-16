// Draws puffy, sunlit clouds in the shell around the spiral, as four layers (Fog.ts).
//
// The fluid says WHERE there's cloud and how it's being pushed; 3D noise gives it its
// cauliflower surface; a short walk toward the sun from every point gives it light.

#define TAU 6.28318530718
#define CARDS 2.77       // how far from the axis the (bowed) cards are
#define MIDDLE 2.75      // of the shell
#define HALF_WIDTH 1.1
// Nothing beyond these, in front of and behind the axis.
#define FRONT_REACH 4.1
#define BACK_REACH (4.1 + 0.8 * SPREAD)
// How close to and far from the axis the shell ever gets; follows from bodyAt().
#define INNER max(MIDDLE - HALF_WIDTH - 0.6 * FUNNEL - 0.1 * SPREAD, 0.05)
#define OUTER (MIDDLE + HALF_WIDTH + 0.25 * FUNNEL + 0.8 * SPREAD)

uniform sampler2D uSmoke;  // (angle / 2 PI, height) -> amount, how far it's been pushed
uniform highp sampler3D uNoise;
uniform sampler2D uLastLight;
uniform sampler2D uLastAlpha;
uniform float uHistory;    // share of last frame kept
uniform float uFrame;
uniform vec2 uView;        // half the view's size at distance 1
uniform float uDrag;
uniform float uOpacity;
uniform float uTime;

// The tornado's height: keep in sync with particles.vert.
#define FOOT_Y -1.9
#define TOP_Y 2.1

varying vec2 vUv;

layout(location = 0) out vec4 outLight; // light per layer, already times its alpha
layout(location = 1) out vec4 outAlpha;

const vec3 SUN = normalize(vec3(-0.55, 0.7, 0.45));

// The cloud's rough body: above 0 inside, below 0 outside. `smoke` = what the fluid says
// about this spot. `r` and `angle`: p around the axis, which callers know already.
float bodyAt(vec3 p, float r, float angle, out vec4 smoke) {
  smoke = vec4(0.0);
  if (r < INNER || r > OUTER) return -1.0;
  // Shaped a little like the tornado in the middle: closer in at its foot, wider at its
  // top. Only the shape: the clouds don't turn or lean with the scroll.
  float up = smoothstep(FOOT_Y, TOP_Y, p.y);
  // Spread out to the sides and the back, but not toward the camera: in front, bigger
  // clouds would only cover the cards.
  float spread = SPREAD * (1.0 - smoothstep(-0.2, 0.7, p.z / r));
  float middle = MIDDLE + 0.35 * spread + FUNNEL * mix(-0.6, 0.25, up);
  float h = (r - middle) / (HALF_WIDTH + 0.45 * spread);
  if (abs(h) > 1.0) return -1.0;
  smoke = texture2D(uSmoke, vec2(angle / TAU, p.y / FIELD_HEIGHT + 0.5));
  // Big clouds behind the spiral, smaller ones in front, so the cards stay readable.
  float front = smoothstep(-0.5, 1.0, p.z) * FRONT_CUT;
  // 1.3: even the fullest billow ends before the shell does, or it would be cut off flat.
  return smoke.x * COVER - 1.3 * h * h - 0.12 - front;
}

// Large billows only: enough for shadows.
float lumpy(float body, vec3 q) {
  vec4 n = texture(uNoise, q * 0.4 + vec3(0.0, -uTime * 0.006, 0.0));
  return body + dot(n.rgb, vec3(0.4, 0.45, 0.15)) - 0.474;
}

// How much cloud the sunlight has crossed to get to p. `q` = p in the cloud's own
// coordinates, `sun` = the sun's direction in those.
// PERF: this runs for every bit of visible cloud, so no trigonometry: over such short
// steps the angle changes by the cross product, and q simply moves along.
float shadowAt(vec3 p, float r, float angle, vec3 q, vec3 sun) {
  float depth = 0.0;
  float size = 0.09;
  vec3 at = p;
  for (int i = 0; i < 4; i++) {
    at += SUN * size;
    q += sun * size;
    float far = length(at.xz);
    vec4 smoke;
    float body = bodyAt(at, far, angle + (p.x * at.z - p.z * at.x) / (r * max(far, 0.5)), smoke);
    if (body > -0.34) depth += size * smoothstep(0.0, 0.2, lumpy(body, q));
    size *= 1.7;
  }
  return depth * THICKNESS;
}

void main() {
  vec2 ray = (vUv * 2.0 - 1.0) * uView;
  float stepZ = (FRONT_REACH + BACK_REACH) / float(STEPS);
  float stepLength = stepZ * length(vec3(ray, 1.0));

  // Start each ray at a slightly different depth, changing every frame; blending with
  // the last frame then averages the grain away.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame * 0.61803399);

  vec4 light = vec4(0.0);
  vec4 through = vec4(1.0); // how much still gets through each layer
  float left = 1.0;         // ...and through all of them
  float sunlight = 0.0;
  int litAt = -1;           // the step sunlight was last worked out at

  for (int i = 0; i < STEPS; i++) {
    float z = FRONT_REACH - (float(i) + jitter) * stepZ;
    float far = 8.0 - z; // the camera is at z = 8
    vec3 p = vec3(ray * far, z);
    p.x -= p.y * p.y * 0.05 + uDrag; // undo the column curve of plane.vert

    float r = length(p.xz);
    if (r < INNER || r > OUTER) continue; // no texture read at all
    float angle = atan(p.z, p.x);
    vec4 smoke;
    float body = bodyAt(p, r, angle, smoke);
    if (body < -0.48) continue; // clear air: one texture read

    // Where this bit of cloud came from, so its surface detail travels with it instead of
    // sliding past.
    float turn = -smoke.y / MIDDLE;
    float c = cos(turn);
    float s = sin(turn);
    vec3 q = vec3(c * p.x - s * p.z, p.y - smoke.z, s * p.x + c * p.z);

    float shape = lumpy(body, q);
    if (shape < -0.15) continue;
    // Small billows eat into the surface only; the inside is solid anyway.
    vec4 fine = texture(uNoise, q * 1.25 + vec3(0.0, -uTime * 0.02, 0.0));
    shape += 0.4 * (dot(fine.gba, vec3(0.5, 0.3, 0.2)) - 0.48);
    float density = smoothstep(0.0, 0.16, shape);
    if (density < 0.004) continue;

    vec4 layer = z > 0.0
      ? (r > CARDS ? vec4(1, 0, 0, 0) : vec4(0, 1, 0, 0))
      : (r > CARDS ? vec4(0, 0, 0, 1) : vec4(0, 0, 1, 0));
    float alpha = 1.0 - exp(-density * THICKNESS * uOpacity * stepLength);

    // Direct sun fades quickly inside; light that has bounced around reaches deeper.
    // PERF: by far the most expensive part, and it changes slowly along a ray. So it's
    // worked out every other step, and not at all for what's barely visible.
    if (litAt < 0 || (i - litAt >= 2 && left * alpha > 0.02)) {
      float shadow = shadowAt(p, r, angle, q, vec3(c * SUN.x - s * SUN.z, SUN.y, s * SUN.x + c * SUN.z));
      sunlight = 0.62 * exp(-shadow) + 0.26 * exp(-0.22 * shadow);
      litAt = i;
    }
    float shade = sunlight;
    // Sky light: creases between billows are darker than their tops.
    shade += 0.14 * clamp(1.0 - shape * 1.6, 0.0, 1.0);

    light += layer * through * alpha * min(shade, 1.0);
    through *= 1.0 - layer * alpha;
    // A layer always covers the ones behind it, so once it's solid we're done.
    left = through.x * through.y * through.z * through.w;
    if (left < 0.01) break;
  }

  outLight = mix(light, texture2D(uLastLight, vUv), uHistory);
  outAlpha = mix(1.0 - through, texture2D(uLastAlpha, vUv), uHistory);
}
