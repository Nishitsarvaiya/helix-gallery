// Sun or moon light hanging in hazy air (LightRays.ts). A short walk along each pixel's line of
// sight adds up the haze that's lit and the haze that's in shadow. The shafts are nothing
// but the places where light gets through the gaps between clouds and cards.
// sunlight.glsl comes before this.

varying vec2 vUv;

#ifdef MARCH
#define CARDS 2.77 // as in clouds.frag
#define REACH 5.2  // no haze beyond this

uniform vec2 uView; // half the view's size at distance 1
uniform float uDrag;

// Per layer, nearest first, split like the clouds: outside/inside the cards, then inside/outside behind the axis.
layout(location = 0) out vec4 outLit;
layout(location = 1) out vec4 outDark;

void main() {
  vec2 ray = (vUv * 2.0 - 1.0) * uView;
  float stepZ = 2.0 * REACH / float(STEPS);
  float slant = length(vec3(ray, 1.0));
  // Neighbours start at different depths, in a fixed pattern that the next pass averages out.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

  // Haze throws light mostly onward, so it's brightest when you look toward the source.
  float toward = dot(vec3(ray, -1.0) / slant, TO_SUN);
  float glow = (1.0 - FORWARD * FORWARD) / pow(1.0 + FORWARD * FORWARD - 2.0 * FORWARD * toward, 1.5);

  vec4 lit = vec4(0.0);
  vec4 dark = vec4(0.0);
  for (int i = 0; i < STEPS; i++) {
    float z = REACH - (float(i) + jitter) * stepZ;
    vec3 p = vec3(ray * (8.0 - z), z); // the camera is at z = 8
    p.x -= p.y * p.y * 0.05 + uDrag; // undo the column curve of plane.vert
    float r = length(p.xz);
    if (r > REACH) continue;
    // Thickest around the spiral, gone well before the edges of a wide page.
    float haze = exp(-r * r / (HAZE * HAZE)) - exp(-REACH * REACH / (HAZE * HAZE));
    vec4 layer = z > 0.0
      ? (r > CARDS ? vec4(1, 0, 0, 0) : vec4(0, 1, 0, 0))
      : (r > CARDS ? vec4(0, 0, 0, 1) : vec4(0, 0, 1, 0));
    float through;
    float sun = sunAt(p, through);
    // Light from the open sky would only be an even glow that drowns the shafts: turned down.
    lit += layer * haze * sun * mix(OPEN_SKY, 1.0, through);
    dark += layer * haze * (1.0 - sun);
  }
  outLit = lit * stepZ * slant * glow;
  outDark = dark * stepZ * slant;
}
#endif

#ifdef SMOOTH
uniform sampler2D uLit;
uniform sampler2D uDark;
uniform vec2 uTexel;

layout(location = 0) out vec4 outLit;
layout(location = 1) out vec4 outDark;

// Four reads between pixels = a soft 3 x 3 average.
vec4 soft(sampler2D image) {
  vec2 o = uTexel * 0.5;
  return 0.25 * (texture2D(image, vUv + o) + texture2D(image, vUv - o)
    + texture2D(image, vUv + vec2(o.x, -o.y)) + texture2D(image, vUv + vec2(-o.x, o.y)));
}

void main() {
  outLit = soft(uLit);
  outDark = soft(uDark);
}
#endif
