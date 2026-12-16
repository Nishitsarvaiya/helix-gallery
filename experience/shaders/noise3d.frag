// Bakes one slice of the cloud noise (noiseVolume.ts). Tiles in every direction.
// r = soft lumps, gba = round cells at three sizes (1 in a cell's centre, 0 between).

uniform float uSlice; // 0..1

varying vec2 vUv;

vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float lumps(vec3 p, float size) {
  p *= size;
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float sum = 0.0;
  for (int n = 0; n < 8; n++) {
    vec3 corner = vec3(n & 1, (n >> 1) & 1, (n >> 2) & 1);
    vec3 w = mix(1.0 - f, f, corner);
    sum += w.x * w.y * w.z * hash3(mod(i + corner, size) + 17.0).x;
  }
  return sum;
}

float cells(vec3 p, float size) {
  p *= size;
  vec3 i = floor(p);
  vec3 f = fract(p);
  float nearest = 1.0;
  for (int z = -1; z <= 1; z++)
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++) {
    vec3 o = vec3(x, y, z);
    vec3 d = o + hash3(mod(i + o, size) + 5.0 * size) - f;
    nearest = min(nearest, dot(d, d));
  }
  return 1.0 - sqrt(nearest);
}

void main() {
  vec3 p = vec3(vUv, uSlice);
  float soft = 0.55 * lumps(p, 4.0) + 0.3 * lumps(p, 8.0) + 0.15 * lumps(p, 16.0);
  gl_FragColor = vec4(soft, cells(p, 4.0), cells(p, 8.0), cells(p, 16.0));
}
