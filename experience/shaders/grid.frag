// Background grid fragment shader (GridBackdrop.ts).

#define PI 3.14159265359

uniform vec3 uColor;          // page text colour, sRGB numbers
uniform float uOpacity;       // ~0.08
uniform float uColumns;       // vertical lines around the full circle (whole number)
uniform float uRowHeight;     // vertical spacing of the helical lines (divides the pitch)
uniform float uPitchPerRadian;// helix rise per radian: VERTICAL_GAP / ANGLE_GAP
uniform float uRotation;      // the spiral's turn (scrollOffset * ANGLE_GAP), scaled by FOLLOW
uniform vec2 uResolution;     // drawing buffer size, device px
uniform float uPixelRatio;

varying vec3 vWorld;

// 1 on a grid line, 0 elsewhere, anti-aliased to `width` screen pixels wide.
// fwidth = how much `c` changes per pixel, so lines stay hairline at any distance.
float gridLine(float c, float width) {
  float d = abs(fract(c - 0.5) - 0.5) / fwidth(c);
  return 1.0 - clamp(d - 0.5 * (width - 1.0), 0.0, 1.0);
}

void main() {
  // Angle around the axis, same convention as the cards (x = cos a, z = sin a).
  // Shifted so the -π/+π jump sits at the FRONT (z > 0), which is culled
  // (BackSide), so fwidth never sees the discontinuity.
  float a = atan(vWorld.z, vWorld.x);
  if (a > 0.5 * PI) a -= 2.0 * PI;

  // Vertical lines turn WITH the spiral (cards sit at angle (k - scroll) * GAP).
  float column = (a + uRotation) / (2.0 * PI) * uColumns;
  // Helical lines: constant "height above the helix path through this angle".
  // Invariant under the spiral's screw motion, so they slide along themselves.
  float row = (vWorld.y - a * uPitchPerRadian) / uRowHeight;

  float lines = max(gridLine(column, uPixelRatio), gridLine(row, uPixelRatio));

  // Soft elliptical vignette in SCREEN space (~96% x 98% of the viewport):
  // full in the middle 40%, fading to nothing at the ellipse edge.
  vec2 s = (gl_FragCoord.xy / uResolution - 0.5) / vec2(0.48, 0.49);
  float vignette = 1.0 - smoothstep(0.4, 1.0, length(s));

  // Straight alpha; three's NormalBlending composites it correctly into the
  // premultiplied target (see Renderer.renderOverlay).
  gl_FragColor = vec4(uColor, lines * uOpacity * vignette);
}
