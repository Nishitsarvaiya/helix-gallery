// Background grid vertex shader (GridBackdrop.ts).
// Same column bends as plane.vert, so the grid curves together with the cards.

uniform float uScrollSpeed; // Controls.velocity

varying vec3 vWorld; // world position BEFORE the bends: the grid's own coordinates

void main() {
  vec3 worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
  vWorld = worldPosition;

  vec4 viewPosition = viewMatrix * vec4(worldPosition, 1.0);

  // 1) Column curve, identical to plane.vert step 2: push right by y².
  viewPosition.x += pow(worldPosition.y, 2.0) * 0.05;

  // 2) Scroll drag. plane.vert shifts each card by cos/sin of its own uv.y
  //    (0.8 at the edges, 2.0 in the middle). The grid has no "card", so it
  //    takes the card's AVERAGE shift: the mean of 2.0 * sin over 0..PI is
  //    2.0 * 2/PI ≈ 1.27 (the cos terms cancel out).
  viewPosition.x += uScrollSpeed * 1.27;

  gl_Position = projectionMatrix * viewPosition;
}
