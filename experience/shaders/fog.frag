// The 'fog' style: draws the fog shell into a small image, as four layers (Fog.ts explains the split).

#define TAU 6.28318530718
#define CARDS 2.77       // how far from the axis the (bowed) cards are
#define MIDDLE 2.75      // of the shell
#define HALF_WIDTH 0.8
#define REACH 3.6        // nothing beyond this

uniform sampler2D uSmoke; // (angle / 2 PI, height)
uniform vec2 uView;       // half the view's size at distance 1
uniform float uDrag;
uniform float uOpacity;

varying vec2 vUv;

layout(location = 0) out vec4 outLight; // light per layer, already times its alpha
layout(location = 1) out vec4 outAlpha;

// The simulated sheet, given thickness: thick smoke billows further in and out than thin.
float fogAt(vec3 p) {
  float r = length(p.xz);
  float angle = atan(p.z, p.x);
  float middle = MIDDLE + 0.22 * sin(angle * 3.0 + p.y * 1.3);
  float h = (r - middle) / HALF_WIDTH;
  if (abs(h) > 1.0) return 0.0;
  // Slanted a little through the shell, so it doesn't look like one extruded picture.
  vec2 uv = vec2(angle / TAU + h * 0.012, p.y / FIELD_HEIGHT + 0.5 + h * 0.05);
  return smoothstep(0.0, 0.6, texture2D(uSmoke, uv).x - 0.8 * h * h);
}

void main() {
  vec2 ray = (vUv * 2.0 - 1.0) * uView;
  float stepZ = 2.0 * REACH / float(STEPS);
  float stepLength = stepZ * length(vec3(ray, 1.0));
  vec2 facing = normalize(vec2(ray.x, -1.0));

  // Start each ray at a slightly different depth: fine grain instead of visible slices.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

  vec4 light = vec4(0.0);
  vec4 through = vec4(1.0); // how much still gets through each layer

  for (int i = 0; i < STEPS; i++) {
    float z = REACH - (float(i) + jitter) * stepZ;
    float far = 8.0 - z; // the camera is at z = 8
    vec3 p = vec3(ray * far, z);
    p.x -= p.y * p.y * 0.05 + uDrag; // undo the column curve of plane.vert

    float density = fogAt(p);
    if (density < 0.003) continue;

    float r = length(p.xz);
    bool outside = r > CARDS;
    vec4 layer = z > 0.0
      ? (outside ? vec4(1, 0, 0, 0) : vec4(0, 1, 0, 0))
      : (outside ? vec4(0, 0, 0, 1) : vec4(0, 0, 1, 0));

    // Looking along the shell at its sides would pile up into two solid bars.
    float thick = density * mix(0.35, 1.0, abs(dot(p.xz / r, facing)));
    thick *= z > 0.0 && outside ? FRONT : 1.0;
    float alpha = 1.0 - exp(-thick * uOpacity * stepLength);

    // Lit from the upper left: bright where there's less fog on that side.
    float shade = clamp(0.5 + 0.9 * (density - fogAt(p + vec3(-0.16, 0.22, 0.14))), 0.0, 1.0);

    light += layer * through * alpha * shade;
    through *= 1.0 - layer * alpha;
  }

  outLight = light;
  outAlpha = 1.0 - through;
}
