// One grain: a plain square, like a pixel of the card it came from.

varying vec3 vColor;

void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
