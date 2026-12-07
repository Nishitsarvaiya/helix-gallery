// Cursor card vertex shader: directional bend while it chases the mouse.

#define PI 3.14159265359

// How far (in the card's own units) the card lags behind the cursor,
// already flipped so the middle TRAILS the motion.
uniform vec2 uBend;

varying vec2 vUv;

void main() {
  vec3 p = position;

  // Same trick as the spiral's scroll bend in plane.vert: sin(uv * PI) is 0 at
  // the edges and 1 in the middle, so the card bows instead of sliding.
  //  - moving sideways bends rows sideways (most in the middle row)
  //  - moving up/down bends columns up/down (most in the middle column)
  p.x -= sin(uv.y * PI) * uBend.x;
  p.y -= sin(uv.x * PI) * uBend.y;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vUv = uv;
}