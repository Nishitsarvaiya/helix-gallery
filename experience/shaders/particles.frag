// One grain: a flat point drawn as a chip of crushed stone. Matte, flat-faced, speckled.

uniform float uDark; // 1 = dark page, 0 = light page

varying float vTone;
varying float vShade;
varying vec2 vAxis;
varying vec2 vShape;
varying float vPixels; // radius on screen
varying float vSeed;   // 0..1, different per grain
varying float vSpin;   // how far it has tumbled, radians

#define FACES 7

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y; // point sprites run top-down

  // Offset from the nearest point of the streak's centre line, in grain radii.
  vec2 d = (p - vAxis * clamp(dot(p, vAxis), -vShape.y, vShape.y)) / vShape.x;
  if (dot(d, d) > 1.0) discard;

  vec3 normal = vec3(0.0, 0.0, 1.0);
  // Below ~1.5px there's nothing to see in a shape: leave it a speck of dust.
  if (vPixels > 1.5) {
    // A stone cut by a few random flat planes. Looking straight at it, the surface is
    // the LOWEST of the planes at this pixel, and that plane's direction is the face we
    // see: hard edges and flat faces, with an outline that's never round.
    float height = 1.0;
    for (int i = 0; i < FACES; i++) {
      float k = float(i);
      float a = k * 2.4 + vSpin + hash(vec2(vSeed, k)) * 1.6;
      float tilt = mix(0.18, 0.85, hash(vec2(k, vSeed + 3.0))); // toward the viewer
      vec3 n = vec3(vec2(cos(a), sin(a)) * sqrt(1.0 - tilt * tilt), tilt);
      float cut = mix(0.45, 0.8, hash(vec2(vSeed + 7.0, k)));
      float z = (cut - dot(n.xy, d)) / n.z;
      if (z < height) { height = z; normal = n; }
    }
    if (height < 0.0) discard;
  }

  // Hard light, no shine: a face is either lit or it isn't.
  float diffuse = smoothstep(0.1, 0.7, dot(normal, normalize(vec3(-0.5, 0.6, 0.62))));

  // Speckle, fixed to the grain.
  float speck = hash(floor(d * 5.0) + vSeed * 97.0) - 0.5;

  float shadow = mix(vTone * 0.35 + 0.08, vTone * 0.1 + 0.02, uDark);
  float lit = vTone * (0.35 + 0.8 * diffuse);
  float tone = mix(shadow, lit, vShade) * (1.0 + speck * 0.4);
  gl_FragColor = vec4(vec3(clamp(tone, 0.0, 1.0)), 1.0);
}
