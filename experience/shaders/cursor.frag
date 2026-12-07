// Cursor card fragment shader: two images, one masked over the other.

uniform sampler2D uTexture;      // image currently shown
uniform vec2 uImageSizes;
uniform sampler2D uTextureNext;  // image being wiped in
uniform vec2 uImageSizesNext;
uniform float uMix;              // 0 = only current, 1 = only next
uniform float uDir;              // +1 wipe rises from the bottom, -1 drops from the top
uniform vec2 uPlaneSizes;
uniform float uRevealProgress;   // card-level appear/disappear (rounded-rect mask)

varying vec2 vUv;

// object-fit: cover, for one image on this card.
vec2 coverUv(vec2 uv, vec2 imageSizes) {
  vec2 ratio = vec2(
    min((uPlaneSizes.x / uPlaneSizes.y) / (imageSizes.x / imageSizes.y), 1.0),
    min((uPlaneSizes.y / uPlaneSizes.x) / (imageSizes.y / imageSizes.x), 1.0)
  );
  return uv * ratio + (1.0 - ratio) * 0.5;
}

float roundedRectSDF(vec2 p, vec2 halfSize, float radius) {
  vec2 d = abs(p) - halfSize + radius;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
}

void main() {
  // --- the two images ---
  vec4 current = texture2D(uTexture, coverUv(vUv, uImageSizes));

  // The incoming image starts zoomed 15% and settles as it wipes in.
  float zoom = 1.15 - 0.15 * uMix;
  vec2 nextUv = (coverUv(vUv, uImageSizesNext) - 0.5) / zoom + 0.5;
  vec4 next = texture2D(uTextureNext, nextUv);

  // --- the wipe mask ---
  // 0 at the edge the wipe starts from, 1 at the far edge.
  float along = uDir > 0.0 ? vUv.y : 1.0 - vUv.y;
  // Bow the edge so it isn't a flat ruler line.
  along += sin(vUv.x * 3.14159265) * 0.01;
  // Soft edge. The front overshoots (x1.3) so the card is fully covered
  // by uMix ~0.97, before the JS swaps the images at 0.98.
  float soft = 0.0;
  float front = uMix * 1.3;
  float mask = 1.0 - smoothstep(front - soft, front, along);

  vec3 color = mix(current.rgb, next.rgb, mask);

  // --- card appear / disappear (same as plane.frag) ---
  float reveal = clamp(uRevealProgress, 0.0, 1.0);
  vec2 p = (vUv - 0.5) * uPlaneSizes;
  float sdf = roundedRectSDF(p, 0.5 * uPlaneSizes * reveal, 0.06 * reveal);
  float aa = fwidth(sdf);
  float alpha = (1.0 - smoothstep(-aa, aa, sdf)) * smoothstep(0.1, 1.0, uRevealProgress);

  gl_FragColor = vec4(color, alpha);
}