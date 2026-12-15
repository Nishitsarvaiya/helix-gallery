// A mote: small soft centre, faint halo, in a colour picked from the centred photo.

uniform float uDark; // 1 = dark page, 0 = light page

varying vec3 vColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0; // 0 centre, 1 edge of the sprite
  if (d > 1.0) discard;
  float core = 1.0 - smoothstep(0.08, 0.26, d);
  float halo = (1.0 - d) * (1.0 - d) * 0.22;

  // Keep dark picks visible on a dark page, and pale ones on a light page.
  vec3 color = mix(vColor * 0.75, vColor * 0.8 + 0.25, uDark);
  float alpha = min(core + halo, 1.0) * vAlpha * PARTICLE_OPACITY;
  gl_FragColor = vec4(min(color, 1.0) * alpha, alpha); // premultiplied, see Stem.ts
}
