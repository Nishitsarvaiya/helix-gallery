// Post pass: blend the top and bottom 20% of the frame into uFillColor.

uniform sampler2D tDiffuse; // the rendered scene (filled in by ShaderPass)
uniform vec3 uFillColor;

varying vec2 vUv;

float remap(float v, float a1, float b1, float a2, float b2) {
  return a2 + (v - a1) * (b2 - a2) / (b1 - a1);
}

void main() {
  float bottom = clamp(remap(vUv.y, 0.0, 0.2, 1.0, 0.0), 0.0, 1.0);
  float top    = clamp(remap(vUv.y, 0.8, 1.0, 0.0, 1.0), 0.0, 1.0);
  float strength = clamp(top + bottom, 0.0, 1.0);

  vec4 scene = texture2D(tDiffuse, vUv);
  gl_FragColor = vec4(mix(scene.rgb, uFillColor, strength), 1.0);
}
