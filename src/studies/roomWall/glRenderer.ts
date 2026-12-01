import { MAX_LEAVES, sway, type Layout, type Rig } from './rig';

/**
 * GLSL renderer: the same light layer, computed per pixel in one fragment
 * shader. Every shape is a signed distance (negative inside); blur becomes the
 * width of a smoothstep across that edge instead of a real Gaussian.
 */
const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uScale;
uniform vec3 uShade; uniform vec3 uPatch;
uniform vec4 uP; uniform vec3 uP2; uniform float uBar; uniform vec2 uSlat;
uniform int uLeafN; uniform vec4 uLeafA[${MAX_LEAVES}]; uniform vec4 uLeafB[${MAX_LEAVES}];
uniform vec4 uPlantRect; uniform vec4 uPlantSh; uniform float uTexPerPx; uniform sampler2D uPlant;
out vec4 o;

// CSS blur() is a Gaussian. Blurring a band of half-width hw gives exactly
// Phi((hw - d)/s) - Phi((-hw - d)/s), so the shader uses that instead of guessing.
float erf_(float x){ float a = 0.147; float x2 = x * x;
  return sign(x) * sqrt(1.0 - exp(-x2 * (1.2732395 + a * x2) / (1.0 + a * x2))); }
float Phi(float x){ return 0.5 * (1.0 + erf_(x * 0.70710678)); }
float band(float d, float hw, float s){ return Phi((hw - d) / s) - Phi((-hw - d) / s); }

void main(){
  vec2 P = vec2(gl_FragCoord.x, uRes.y * uScale - gl_FragCoord.y) / uScale; // CSS px, y down
  // Undo the patch transform (skewX then scaleY about its centre).
  float yl = (P.y - uP.y) / uP2.y;
  float xl = (P.x - uP.x) - uP2.x * (P.y - uP.y);
  float s = max(0.5, uP2.z);
  vec2 hb = uP.zw * 0.5;

  // Window opening = the patch minus its steel frame.
  float lit = band(xl, hb.x - uBar, s) * band(yl, hb.y - uBar, s);
  // Two mullions and a transom.
  lit *= 1.0 - min(1.0, band(xl - uP.z / 6.0, uBar * 0.5, s) + band(xl + uP.z / 6.0, uBar * 0.5, s));
  lit *= 1.0 - band(yl + 0.18 * uP.w, uBar * 0.5, s);

  // Blind slats: bands from the top of the patch (sum the 3 nearest).
  float per = uP.w / uSlat.x;
  float hw = uSlat.y * per * 0.5;
  float t = yl + hb.y;
  float k = floor(t / per);
  float sl = 0.0;
  for (int j = -1; j <= 1; j++) sl += band(t - ((k + float(j)) * per + hw), hw, s);
  lit *= 1.0 - min(1.0, sl);

  // Street-tree leaves: ellipses, each with its own blur (distance) on top of the patch blur.
  for (int i = 0; i < ${MAX_LEAVES}; i++) {
    if (i >= uLeafN) break;
    vec4 A = uLeafA[i]; vec4 B = uLeafB[i];
    vec2 d = vec2(xl, yl) - A.xy;
    float c = cos(-B.x), sn = sin(-B.x);
    d = vec2(c * d.x - sn * d.y, sn * d.x + c * d.y);
    float dist = (length(d / A.zw) - 1.0) * min(A.z, A.w);
    lit *= 1.0 - Phi(-dist / sqrt(B.y * B.y + s * s));
  }

  // The plant's own silhouette, shifted/scaled by the sun, blurred by its gap to the wall.
  vec2 O = vec2(uPlantRect.x + uPlantRect.z * 0.5, uPlantRect.y + uPlantRect.w);
  vec2 pp = O + (P - O - uPlantSh.xy) / uPlantSh.z;
  vec2 uv = (pp - uPlantRect.xy) / uPlantRect.zw;
  if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
    float lod = log2(max(1.0, uPlantSh.w * 2.0 * uTexPerPx));
    lit *= 1.0 - textureLod(uPlant, uv, lod).a;
  }

  o = vec4(mix(uShade, uPatch, lit), 1.0);
}`;

export class GlLight {
  readonly ok: boolean;
  private gl!: WebGL2RenderingContext;
  private prog!: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture | null = null;
  private texW = 1;
  quality = 0;
  lost = false;

  constructor(private canvas: HTMLCanvasElement, plantUrl: string) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false });
    this.ok = !!gl;
    if (!gl) return;
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init(plantUrl);
    });
    this.init(plantUrl);
  }

  private init(plantUrl: string) {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    this.prog = p;
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRes', 'uScale', 'uShade', 'uPatch', 'uP', 'uP2', 'uBar', 'uSlat', 'uLeafN', 'uLeafA', 'uLeafB', 'uPlantRect', 'uPlantSh', 'uTexPerPx', 'uPlant'])
      this.u[n] = gl.getUniformLocation(p, n);

    // The plant silhouette becomes a mipmapped texture: mip level ≈ blur radius.
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 512;
      c.getContext('2d')!.drawImage(img, 0, 0, 256, 512);
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tex = t;
      this.texW = 256;
    };
    img.src = plantUrl;
  }

  set visible(v: boolean) {
    this.canvas.hidden = !v;
  }

  render(r: Rig, L: Layout, timeS: number): void {
    if (!this.ok || this.lost) return;
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = this.quality >= 1 ? Math.min(dpr, 1) * 0.6 : dpr;
    const cw = Math.max(1, Math.round(L.W * scale));
    const ch = Math.max(1, Math.round(L.H * scale));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    gl.viewport(0, 0, cw, ch);
    gl.useProgram(this.prog);
    const u = this.u;
    const p = r.patch;
    gl.uniform2f(u.uRes, L.W, L.H);
    gl.uniform1f(u.uScale, cw / L.W);
    gl.uniform3fv(u.uShade, r.shade);
    gl.uniform3fv(u.uPatch, r.patchColor);
    gl.uniform4f(u.uP, p.cx, p.cy, p.w, p.h);
    gl.uniform3f(u.uP2, Math.tan((p.skew * Math.PI) / 180), p.stretch, p.soft);
    gl.uniform1f(u.uBar, r.bar);
    gl.uniform2f(u.uSlat, r.slats.count, r.slats.duty);

    const n = this.quality >= 2 ? Math.ceil(MAX_LEAVES / 2) : MAX_LEAVES;
    const A = new Float32Array(MAX_LEAVES * 4);
    const B = new Float32Array(MAX_LEAVES * 4);
    r.leaves.slice(0, n).forEach((l, i) => {
      const [sx, sy] = sway(l, timeS);
      A.set([l.x + sx, l.y + sy, l.rx, l.ry], i * 4);
      B.set([(l.rot * Math.PI) / 180, l.blur, l.dur, l.phase], i * 4);
    });
    gl.uniform1i(u.uLeafN, n);
    gl.uniform4fv(u.uLeafA, A);
    gl.uniform4fv(u.uLeafB, B);

    const pl = L.plant;
    const sh = r.plantShadow;
    if (this.tex) gl.uniform4f(u.uPlantRect, pl.left, pl.top, pl.width, pl.height);
    else gl.uniform4f(u.uPlantRect, -1e5, -1e5, 1, 1); // texture still loading: no plant shadow yet
    gl.uniform4f(u.uPlantSh, sh.dx, sh.dy, sh.scale, this.tex ? sh.blur : 0);
    gl.uniform1f(u.uTexPerPx, this.texW / pl.width);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(u.uPlant, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
