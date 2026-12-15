// Dark polished glass with no colour of its own: what you see is what it REFLECTS.
//  1. A little studio, made up here: black room, a few soft coloured lights.
//  2. The project photo that's front and centre, blurred, as if it lit the helix.

uniform float uDark; // 1 = dark page, 0 = light page
uniform sampler2D uPhotoA; // cross-fading from A to B as the centred project changes
uniform sampler2D uPhotoB;
uniform float uPhotoMix;

varying float vReveal;
varying vec3 vSolid;   // position fixed to the helix
varying vec3 vNormal;
varying vec3 vView;

// A soft light in direction `d`. Higher `size` = smaller, sharper.
float lamp(vec3 r, vec3 d, float size) {
  return pow(max(dot(r, normalize(d)), 0.0), size);
}

// What the studio looks like in direction r (view space: +x right, +y up, +z to the camera).
vec3 studio(vec3 r) {
  vec3 c = vec3(0.015, 0.018, 0.03) + vec3(0.03, 0.035, 0.06) * (r.y * 0.5 + 0.5);
  c += vec3(0.82, 1.0, 0.96) * lamp(r, vec3(-0.45, 0.75, 0.5), 22.0) * 1.1; // key: cool white, small
  c += vec3(0.95, 0.22, 0.55) * lamp(r, vec3(0.9, -0.35, 0.1), 5.0) * 0.75; // magenta, low right
  c += vec3(0.1, 0.55, 0.75) * lamp(r, vec3(-0.95, -0.1, -0.1), 5.0) * 0.7; // teal, left
  c += vec3(0.42, 0.3, 0.95) * lamp(r, vec3(0.35, 0.8, -0.6), 4.0) * 0.7;   // violet, behind and above
  return c;
}

// The mip bias blurs it to broad colours: you shouldn't recognise the picture.
vec3 photo(vec2 uv) {
  vec3 c = mix(texture2D(uPhotoA, uv, 3.5).rgb, texture2D(uPhotoB, uv, 3.5).rgb, uPhotoMix);
  return max(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.5), 0.0); // a bit more saturated
}

void main() {
  vec3 normal = normalize(vNormal);
  vec3 eye = normalize(vView); // from the camera to here
  if (dot(normal, eye) > 0.0) normal = -normal;

  // Edge softness from the true shape, before the ripples.
  float edge = smoothstep(0.0, 0.2, -dot(normal, eye));

  // Slow ripples in the surface, fixed to the helix. A perfectly even tube shows each
  // light as one straight stripe (the cartoon look); these make the lights wander and
  // break up as it turns, like poured glass.
  vec3 s = vSolid;
  normal = normalize(normal + RIPPLE * vec3(
    sin(s.y * 9.0 + s.x * 14.0),
    sin(s.x * 17.0 + s.z * 11.0 + s.y * 5.0),
    sin(s.z * 13.0 - s.y * 8.0)
  ));

  float facing = clamp(-dot(normal, eye), 0.0, 1.0); // 1 in the middle of a tube, 0 at its edge
  float fresnel = 0.25 + 0.75 * pow(1.0 - facing, 2.0); // glass mirrors more at its edges
  vec3 r = reflect(eye, normal);

  vec3 color = studio(r) * (0.55 + 0.9 * fresnel);
  // Seen through the body (bent by the surface) and mirrored at the edges.
  color += photo(normal.xy * 0.4 + 0.5) * PHOTO * 0.45 * facing;
  color += photo(r.xy * 0.5 + 0.5) * PHOTO * fresnel;

  // On a white page a black body is too heavy: lift it to a smoky glass.
  color = mix(color * 0.85 + vec3(0.1, 0.11, 0.14), color, uDark);
  color = 1.0 - exp(-color * 1.35); // soft shoulder, so bright spots roll off instead of clipping

  float alpha = edge * smoothstep(0.0, 1.0, vReveal) * HELIX_OPACITY;
  gl_FragColor = vec4(color * alpha, alpha); // premultiplied, see Stem.ts
}
