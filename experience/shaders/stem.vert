// Glass helix vertex shader: puts a copy of the joint (stemGeometry.ts) at every
// card. VERTICAL_GAP, ANGLE_GAP and TRUNK_DRAG are defines set in Stem.ts.

attribute vec3 aCard;  // per card: helix angle, world y, reveal 0..1

uniform float uScrollOffset;
uniform float uScrollSpeed;

varying float vReveal;
varying vec3 vSolid;   // position fixed to the helix
varying vec3 vNormal;  // view space
varying vec3 vView;    // view-space position

// Around the helix's axis. By aCard.x: from the card's own frame to the world.
vec3 turn(vec3 p, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}

void main() {
  vec3 world = turn(position, aCard.x);
  world.y += aCard.y;

  // Undo the scroll's screw motion, so the surface pattern travels with the glass and
  // neighbouring joints agree where they meet (no seams).
  vSolid = turn(world, uScrollOffset * ANGLE_GAP);
  vSolid.y += uScrollOffset * VERTICAL_GAP;

  vec4 viewPosition = viewMatrix * vec4(world, 1.0);
  // The same bends as plane.vert: the column curve, and the scroll drag.
  viewPosition.x += world.y * world.y * 0.05;
  viewPosition.x += uScrollSpeed * TRUNK_DRAG;

  gl_Position = projectionMatrix * viewPosition;
  vReveal = aCard.z;
  vNormal = mat3(viewMatrix) * turn(normal, aCard.x);
  vView = viewPosition.xyz;
}
