// Project card vertex shader.
// The plane geometry is 1x1 with 8x8 segments. The segments are what make the
// bends below look smooth; a 1x1-segment quad would only move its 4 corners.

#define PI 3.14159265359

uniform float uScrollSpeed; // Controls.velocity, roughly -2..2

varying vec2 vUv;

void main() {
  // World position of the vertex BEFORE our edits. Used for the column curve.
  vec3 worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;

  vec3 p = position;

  // 1) Bow each card outward like a curved screen: z = 0 at the left/right
  //    edges, 0.2 in the middle. sin(0..PI) is a cheap arch.
  p.z = sin(uv.x * PI) * 0.2;

  vec4 viewPosition = viewMatrix * modelMatrix * vec4(p, 1.0);

  // 2) Bend the whole column into a curve, in VIEW space. Cards far above or
  //    below the centre get pushed right by y². Done after the view matrix so
  //    it's always "screen-right", whatever the card's rotation on the helix.
  viewPosition.x += pow(worldPosition.y, 2.0) * 0.05;

  // 3) Scroll bend: the middle of each card (uv.y = 0.5) shifts sideways in
  //    proportion to scroll speed, so cards "drag" through the air. At rest
  //    uScrollSpeed is near the idle drift, so this is almost zero.
  viewPosition.x += cos(uv.y * PI) * uScrollSpeed * 0.8;
  viewPosition.x += sin(uv.y * PI) * uScrollSpeed * 2.0;

  gl_Position = projectionMatrix * viewPosition;
  vUv = uv;
}
