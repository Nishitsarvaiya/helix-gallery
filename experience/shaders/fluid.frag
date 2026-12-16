// The steps of a fluid, one program each (FluidSolver.ts; STIR and EASE: FluidField.ts).
// Flow is in grid heights per second; for the cursor's fluid that's screen heights.

uniform sampler2D uFlow;   // the flow (or, in PRESSURE, last step's pressure)
uniform sampler2D uOther;
uniform vec2 uTexel;       // one grid cell, in uv
uniform float uAspect;
uniform float uDelta;      // seconds
uniform vec2 uFrom;        // the cursor's path this frame, uv
uniform vec2 uTo;
uniform vec2 uStir;        // the cursor's velocity
uniform float uEase;

varying vec2 vUv;

void main() {
  vec2 dx = vec2(uTexel.x, 0.0);
  vec2 dy = vec2(0.0, uTexel.y);

#ifdef ADVECT
  // What's here now is what was upstream a moment ago.
  vec2 flow = texture2D(uFlow, vUv).xy;
  vec2 from = vUv - uDelta * flow / vec2(uAspect, 1.0);
  gl_FragColor = vec4(texture2D(uFlow, from).xy * exp(-FADE * uDelta), 0.0, 1.0);
#endif

#ifdef STIR
  // Near the cursor's path the fluid takes on its speed. A blend, not an addition, so
  // scrubbing back and forth can't build up without limit.
  vec2 scale = vec2(uAspect, 1.0);
  vec2 p = (vUv - uFrom) * scale;
  vec2 path = (uTo - uFrom) * scale;
  float along = clamp(dot(p, path) / max(dot(path, path), 1e-8), 0.0, 1.0);
  vec2 d = p - path * along;
  float near = exp(-dot(d, d) / (RADIUS * RADIUS));
  gl_FragColor = vec4(mix(texture2D(uFlow, vUv).xy, uStir, near * 0.5), 0.0, 1.0);
#endif

#ifdef CURL
  // How fast it spins here.
  float c = texture2D(uFlow, vUv + dx).y - texture2D(uFlow, vUv - dx).y
          - texture2D(uFlow, vUv + dy).x + texture2D(uFlow, vUv - dy).x;
  gl_FragColor = vec4(0.5 * c, 0.0, 0.0, 1.0);
#endif

#ifdef SWIRL
  // A coarse grid smears small eddies away; push around their centres to keep them.
  float right = abs(texture2D(uOther, vUv + dx).x);
  float left = abs(texture2D(uOther, vUv - dx).x);
  float top = abs(texture2D(uOther, vUv + dy).x);
  float bottom = abs(texture2D(uOther, vUv - dy).x);
  vec2 slope = vec2(right - left, top - bottom);
  slope /= length(slope) + 1e-4;
  float spin = texture2D(uOther, vUv).x;
  vec2 force = vec2(slope.y, -slope.x) * spin * CURL_STRENGTH;
  gl_FragColor = vec4(texture2D(uFlow, vUv).xy + force * uDelta, 0.0, 1.0);
#endif

#ifdef DIVERGENCE
  // How much more flows out of this cell than in.
  float d = texture2D(uFlow, vUv + dx).x - texture2D(uFlow, vUv - dx).x
          + texture2D(uFlow, vUv + dy).y - texture2D(uFlow, vUv - dy).y;
  gl_FragColor = vec4(0.5 * d, 0.0, 0.0, 1.0);
#endif

#ifdef PRESSURE
  // One step toward the pressure that cancels that out.
  float sum = texture2D(uFlow, vUv + dx).x + texture2D(uFlow, vUv - dx).x
            + texture2D(uFlow, vUv + dy).x + texture2D(uFlow, vUv - dy).x;
  gl_FragColor = vec4((sum - texture2D(uOther, vUv).x) * 0.25, 0.0, 0.0, 1.0);
#endif

#ifdef PROJECT
  // Push from high pressure to low: what's left only swirls.
  vec2 slope = vec2(
    texture2D(uOther, vUv + dx).x - texture2D(uOther, vUv - dx).x,
    texture2D(uOther, vUv + dy).x - texture2D(uOther, vUv - dy).x
  );
  gl_FragColor = vec4(texture2D(uFlow, vUv).xy - 0.5 * slope, 0.0, 1.0);
#endif

#ifdef EASE
  // The displacement things are drawn with: eases toward where the flow would carry them.
  vec2 target = texture2D(uFlow, vUv).xy * CARRY;
  gl_FragColor = vec4(mix(texture2D(uOther, vUv).xy, target, uEase), 0.0, 1.0);
#endif
}
