// Project card vertex shader.
// The plane geometry is 1x1 with 8x8 segments. The segments are what make the
// bends below look smooth; a 1x1-segment quad would only move its 4 corners.

#define PI 3.14159265359

uniform float uScrollSpeed; // Controls.velocity, roughly -2..2
uniform float uBreak;       // 0 = whole card, 1 = broken into grain

varying vec2 vUv;
varying vec3 vNormalWorld; // for the reflection
varying vec3 vLook;        // from the camera to here

void main() {
  // Room around the card for the grain it sheds (card units: 1.7 x 1). None at rest.
  // `uv` runs past 0..1 out there, which continues the bends below smoothly.
  vec2 room = 1.0 + uBreak * vec2(1.0 / 1.7, 0.4);
  vec2 cardUv = (uv - 0.5) * room + 0.5;
  vec3 p = vec3(position.xy * room, position.z);

  // World position of the vertex BEFORE our edits. Used for the column curve.
  vec3 worldPosition = (modelMatrix * vec4(p, 1.0)).xyz;

  // 1) Bow each card outward like a curved screen: z = 0 at the left/right
  //    edges, 0.2 in the middle. sin(0..PI) is a cheap arch.
  p.z = sin(cardUv.x * PI) * 0.2;

  // Which way this bit of the arch faces. The card is 1.7 wide, hence the slope's scale.
  float slope = 0.2 * PI * cos(cardUv.x * PI) / length(modelMatrix[0].xyz);
  vNormalWorld = normalize(modelMatrix[2].xyz) - normalize(modelMatrix[0].xyz) * slope;
  vLook = (modelMatrix * vec4(p, 1.0)).xyz - cameraPosition;

  vec4 viewPosition = viewMatrix * modelMatrix * vec4(p, 1.0);

  // 2) Bend the whole column into a curve, in VIEW space. Cards far above or
  //    below the centre get pushed right by y². Done after the view matrix so
  //    it's always "screen-right", whatever the card's rotation on the helix.
  viewPosition.x += pow(worldPosition.y, 2.0) * 0.05;

  // 3) Scroll bend: the middle of each card (uv.y = 0.5) shifts sideways in
  //    proportion to scroll speed, so cards "drag" through the air. At rest
  //    uScrollSpeed is near the idle drift, so this is almost zero.
  viewPosition.x += cos(cardUv.y * PI) * uScrollSpeed * 0.8;
  viewPosition.x += sin(cardUv.y * PI) * uScrollSpeed * 2.0;

  gl_Position = projectionMatrix * viewPosition;
  vUv = cardUv;
}
