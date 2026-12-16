// One grain: starts as a square cell of its card, softens into a round speck as it drifts.

varying vec3 vColor;
varying float vAlpha;
varying float vRound;

void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float alpha = vAlpha * mix(1.0, 1.0 - smoothstep(0.2, 1.0, r), vRound);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(vColor, alpha);
}
