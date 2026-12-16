// The sky that shiny things reflect: a real photo, all the way around (scripts/optimise-skies.py).
// Pasted in front of particles.frag and plane.frag.

uniform sampler2D uSky;

// `direction`: normalised, world space. `blur`: 0 = as sharp as the photo is (256 x 128), each
// step halves that. Brighter than 1 where the sun is.
vec3 skyAt(vec3 direction, float blur) {
  vec2 at = vec2(atan(direction.z, direction.x) / 6.28318530718 + 0.5, asin(clamp(direction.y, -1.0, 1.0)) / 3.14159265359 + 0.5);
  vec3 c = textureLod(uSky, at, blur).rgb;
  return c / (1.004 - c); // stored as c / (1 + c), so the sun fits in
}
