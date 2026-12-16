// How much sun (or moon) light reaches a point. Pasted in front of lightRays.frag and edgeFade.frag.
//
// Everything that can block it sits on one cylinder around the axis, and the fog's
// simulation (fogSim.frag) already knows what's where on it: x = cloud, w = card. So there's no
// need to search along the way to the sun: work out where that line crosses the
// cylinder, and look there. That's twice at most: once going in, once coming out.

uniform sampler2D uSmoke;

const vec3 TO_SUN = normalize(vec3(SUN_DIRECTION));

float blockedAt(vec3 p, float t) {
  if (t <= 0.0) return 0.0; // behind us, not toward the sun
  p += TO_SUN * t;
  float v = p.y / FIELD_HEIGHT + 0.5;
  v = 1.0 - abs(1.0 - v); // above the simulated part: more of the same, mirrored
  vec4 here = texture2D(uSmoke, vec2(atan(p.z, p.x) / 6.28318530718, v));
  // Not by what it's part of itself: a card mustn't shade its own surface.
  return max(smoothstep(0.05, CLOUD_GAPS, here.x) * CLOUD_BLOCK, here.w) * smoothstep(0.15, 0.8, t);
}

// `through` = 1 where the light has come through the clouds, 0 where it arrives from open sky.
float sunAt(vec3 p, out float through) {
  through = 0.0;
  float a = dot(TO_SUN.xz, TO_SUN.xz);
  float b = dot(p.xz, TO_SUN.xz) / a;
  float c = (dot(p.xz, p.xz) - SHELL * SHELL) / a;
  float inside = b * b - c;
  if (inside <= 0.0) return 1.0; // passes the cylinder by
  float half_ = sqrt(inside);
  through = smoothstep(0.0, 1.0, half_ - b) * smoothstep(0.0, 1.2, inside);
  float open = (1.0 - blockedAt(p, -b - half_)) * (1.0 - blockedAt(p, half_ - b));
  return mix(1.0, open, smoothstep(0.0, 1.2, inside)); // soft where it only grazes it
}

float sunAt(vec3 p) {
  float through;
  return sunAt(p, through);
}
