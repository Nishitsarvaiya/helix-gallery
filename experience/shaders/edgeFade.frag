// Post pass: fade the top and bottom 30% of the frame to TRANSPARENT, so the
// cards dissolve into the page behind the canvas.

uniform sampler2D tDiffuse; // the rendered scene (filled in by ShaderPass)

varying vec2 vUv;

float remap(float v, float a1, float b1, float a2, float b2) {
  return a2 + (v - a1) * (b2 - a2) / (b1 - a1);
}

void main() {
  float bottom = clamp(remap(vUv.y, 0.0, 0.3, 1.0, 0.0), 0.0, 1.0);
  float top    = clamp(remap(vUv.y, 0.7, 1.0, 0.0, 1.0), 0.0, 1.0);
  float strength = clamp(top + bottom, 0.0, 1.0);

  vec4 scene = texture2D(tDiffuse, vUv);
  float f = 1.0 - strength;

  // PREMULTIPLIED: scale rgb AND alpha by f, not just alpha.
  // The scene target already holds premultiplied colour: it was cleared to
  // (0,0,0,0) and the cards were drawn with SRC_ALPHA / ONE_MINUS_SRC_ALPHA
  // blending, so every texel is (colour * a, a). The canvas is premultiplied too
  // (WebGLRenderer default), and the browser composites it as
  //   page * (1 - a) + rgb.
  // Fading alpha alone would leave rgb at full strength while letting the page
  // through, i.e. page + card: the faded edges would glow brighter than the
  // card. Scaling both keeps it a true fade: page * (1 - a*f) + colour * a*f.
  // Where a card is solid (a = 1) and f = 1, the output is the texel unchanged,
  // so card colours are identical to the old opaque canvas.
  gl_FragColor = vec4(scene.rgb * f, scene.a * f);
}
