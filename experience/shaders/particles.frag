// One bead: a flat point drawn as a small polished ball, or a capsule when it's streaking.

uniform float uDark;  // 1 = dark page, 0 = light page
uniform float uClock; // seconds

varying vec3 vColor;
varying float vShade;
varying vec2 vAxis;
varying vec2 vShape;
varying vec4 vRandom;
varying float vSpin;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y; // point sprites run top-down

  // Offset from the nearest point of the streak's centre line, in bead radii.
  vec2 d = (p - vAxis * clamp(dot(p, vAxis), -vShape.y, vShape.y)) / vShape.x;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  vec3 normal = vec3(d, sqrt(1.0 - r2));

  // Shimmer: the reflection rocks to and fro a little, each bead in its own time.
  float rock = 0.12 * sin(uClock + vRandom.z * 20.0) + 0.15 * sin(vSpin);
  float c = cos(rock);
  float s = sin(rock);
  normal.xy = vec2(c * normal.x - s * normal.y, s * normal.x + c * normal.y);

  // Polished stone: dark in itself, with the sky mirrored in it, clearest toward its rim.
  // The camera looks straight down -z, so what it sees in the bead is easy to work out.
  vec3 mirrored = 2.0 * normal.z * normal - vec3(0.0, 0.0, 1.0);
  vec3 sky = min(skyAt(mirrored, 1.5), vec3(4.0)); // the bare sun would turn whole beads white
  sky = mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))), sky, SKY_COLOR);
  vec3 color = vColor * (0.55 + 0.35 * normal.y) + sky * SHINE * mix(0.16, 0.6, pow(1.0 - normal.z, 3.0));

  // A few beads glint faintly now and then.
  float glint = pow(vRandom.x, 10.0) * smoothstep(0.55, 1.0, sin(uClock * 2.2 + vRandom.y * 40.0));
  color = mix(color, vec3(1.0), glint * 0.2 * uDark);

  color *= vShade;
  // Extra contrast, so colours are deep and only the highlights are light. Gentler on a
  // light page, where the dark parts would otherwise read as dirt.
  color = pow(color * 1.25, vec3(mix(1.15, 1.35, uDark)));
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
