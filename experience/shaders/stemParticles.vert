// Motes orbiting the helix, moved entirely here. See createParticles().
// VERTICAL_GAP, ANGLE_GAP and TRUNK_DRAG are defines set in Stem.ts.

#define SPAN 8.0     // height they're spread over; taller than the view, so the wrap is off-screen
#define FOLLOW 0.65  // share of the spiral's motion they take: loosely carried, not locked

// position = (start angle, start height 0..1, radius)
attribute vec4 aMotion; // turn speed, climb speed, size, random 0..1

uniform float uTime;
uniform float uScrollOffset;
uniform float uScrollSpeed;
uniform float uShown;
uniform float uViewHeight;
uniform sampler2D uPhotoA;
uniform sampler2D uPhotoB;
uniform float uPhotoMix;

varying vec3 vColor;
varying float vAlpha;

void main() {
  float angle = position.x + uTime * aMotion.x - uScrollOffset * ANGLE_GAP * FOLLOW;
  float y = position.y * SPAN + uTime * aMotion.y - uScrollOffset * VERTICAL_GAP * FOLLOW;
  y = mod(y, SPAN) - SPAN * 0.5;
  float bob = sin(uTime * 0.9 + aMotion.w * 40.0);
  // Drawn in toward the axis as the spiral collapses.
  float radius = (position.z + 0.03 * bob) * mix(0.3, 1.0, uShown);

  vec3 world = vec3(cos(angle) * radius, y + 0.04 * bob, sin(angle) * radius);
  vec4 viewPosition = viewMatrix * vec4(world, 1.0);
  // Same column curve and drag as the helix (stem.vert).
  viewPosition.x += world.y * world.y * 0.05 + uScrollSpeed * TRUNK_DRAG;
  gl_Position = projectionMatrix * viewPosition;

  // The sprite is 5x the mote: the rest is its halo (stemParticles.frag).
  gl_PointSize = 5.0 * aMotion.z * projectionMatrix[1][1] * uViewHeight / -viewPosition.z;

  // Each mote keeps its own spot in the photo, and takes the colour it finds there.
  vec2 spot = vec2(aMotion.w, fract(aMotion.w * 7.13));
  vColor = mix(texture2D(uPhotoA, spot).rgb, texture2D(uPhotoB, spot).rgb, uPhotoMix);
  float twinkle = 0.65 + 0.35 * sin(uTime * (0.8 + aMotion.w) + aMotion.w * 60.0);
  vAlpha = twinkle * uShown * mix(1.0, 0.5, smoothstep(7.5, 9.0, -viewPosition.z));
}
