// One bead: a flat point drawn as a small pearly ball, or a capsule when it's streaking.

uniform float uDark;  // 1 = dark page, 0 = light page
uniform float uClock; // seconds

varying vec3 vColor;
varying float vShade;
varying vec2 vAxis;
varying vec2 vShape;
varying vec4 vRandom;
varying float vSpin;

// Photoshop's "soft light": b brightens or darkens a, keeping a's colour.
vec3 softLight(vec3 a, vec3 b) {
  return mix(
    2.0 * a * b + a * a * (1.0 - 2.0 * b),
    sqrt(a) * (2.0 * b - 1.0) + 2.0 * a * (1.0 - b),
    step(0.5, b));
}

// The shine on a soap bubble or a pearl, for a surface facing `n`: a bright window, a
// cool and a warm glow on opposite sides, a dim middle and a thin light rim. The glows are
// almost neutral, so they don't tint the site's greys.
vec3 pearl(vec3 n) {
  vec3 c = vec3(0.31, 0.31, 0.33);
  c += vec3(0.95, 0.97, 1.0) * smoothstep(0.72, 0.97, dot(n, normalize(vec3(-0.45, 0.6, 0.66))));
  c += vec3(0.48, 0.53, 0.62) * pow(max(dot(n, normalize(vec3(0.85, 0.3, 0.25))), 0.0), 2.5) * 0.75;
  c += vec3(0.68, 0.52, 0.44) * pow(max(dot(n, normalize(vec3(-0.3, -0.9, 0.3))), 0.0), 2.5) * 0.7;
  c += vec3(0.78, 0.78, 0.82) * pow(1.0 - n.z, 3.0) * 0.5;
  return c;
}

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y; // point sprites run top-down

  // Offset from the nearest point of the streak's centre line, in bead radii.
  vec2 d = (p - vAxis * clamp(dot(p, vAxis), -vShape.y, vShape.y)) / vShape.x;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  vec3 normal = vec3(d, sqrt(1.0 - r2));

  // Shimmer: the reflection rocks to and fro, each bead in its own time.
  float rock = 0.5 * sin(uClock + vRandom.z * 20.0) + vSpin;
  float c = cos(rock);
  float s = sin(rock);
  normal.xy = vec2(c * normal.x - s * normal.y, s * normal.x + c * normal.y);

  vec3 sheen = pearl(normal);
  vec3 color = mix(vColor, softLight(vColor, min(sheen, 1.0)), 0.85);
  color += sheen * sheen * 0.16;

  // A few beads glint white now and then.
  float glint = pow(vRandom.x, 10.0) * smoothstep(0.55, 1.0, sin(uClock * 2.2 + vRandom.y * 40.0));
  color = mix(color, vec3(1.0), glint * 0.6 * uDark);

  color *= vShade;
  // Extra contrast, so colours are deep and only the highlights are light. Gentler on a
  // light page, where the dark parts would otherwise read as dirt.
  color = pow(color * 1.25, vec3(mix(1.15, 1.35, uDark)));
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
