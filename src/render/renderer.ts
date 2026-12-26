import { buildAtlas, makeGrassCanvas, type Atlas, type GrassTheme } from './atlas';
import { SpriteBatch } from './spriteBatch';
import { ARENA_W, ARENA_H } from '../core/arena';
export { ARENA_W, ARENA_H } from '../core/arena';

export const VIEW_W = 480;
export const VIEW_H = 270;

const GROUND_VERT = /* glsl */ `#version 300 es
layout(location=0) in vec2 aPos;
uniform vec2 uCam;
uniform vec2 uHalf;
out vec2 vUv;
void main() {
  vec2 ndc = (aPos - uCam) / uHalf;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vUv = (aPos + vec2(${ARENA_W / 2}.0, ${ARENA_H / 2}.0)) / 64.0;
}
`;

const GROUND_FRAG = /* glsl */ `#version 300 es
precision mediump float;
uniform sampler2D uMap;
in vec2 vUv;
out vec4 outColor;
void main() {
  outColor = texture(uMap, vUv);
}
`;

const POST_VERT = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const POST_FRAG = /* glsl */ `#version 300 es
precision mediump float;
uniform sampler2D uScene;
uniform vec2 uTexel;
uniform vec3 uGrade;
uniform float uVignette;
uniform float uBloom;
uniform float uTheme;
uniform float uTime;
in vec2 vUv;
out vec4 outColor;

vec3 bright(vec2 uv) {
  vec3 c = texture(uScene, uv).rgb;
  float lum = max(c.r, max(c.g, c.b));
  return c * smoothstep(0.62, 0.96, lum);
}

void main() {
  vec3 c = texture(uScene, vUv).rgb;
  vec2 t = uTexel * 2.0;
  vec3 bloom = bright(vUv + vec2(t.x, 0.0)) + bright(vUv - vec2(t.x, 0.0))
    + bright(vUv + vec2(0.0, t.y)) + bright(vUv - vec2(0.0, t.y))
    + bright(vUv + t) + bright(vUv - t)
    + bright(vUv + vec2(t.x, -t.y)) + bright(vUv + vec2(-t.x, t.y));
  bloom /= 8.0;
  c += bloom * uBloom;
  c *= uGrade;
  c = clamp(c, 0.0, 1.0);
  // 柔和对比曲线，避免平涂过灰
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  // 月·花房：斜向月光光柱 + 轻微闪烁
  if (uTheme > 3.5) {
    float sway = 0.03 * sin(uTime * 0.35);
    float coord = vUv.x * 0.85 + (1.0 - vUv.y) * 0.55;
    float b1 = smoothstep(0.045, 0.0, abs(coord - 0.52 - sway));
    float b2 = smoothstep(0.028, 0.0, abs(coord - 0.8 + sway * 0.7));
    float beam = (b1 * 0.7 + b2 * 0.45) * smoothstep(0.0, 0.35, vUv.y) * (0.75 + 0.25 * sin(uTime * 0.8));
    c += vec3(0.72, 0.68, 1.0) * beam * 0.085;
  }
  // 暗角
  vec2 q = vUv - vec2(0.5);
  q.x *= 1.12;
  float vig = 1.0 - uVignette * smoothstep(0.34, 0.78, length(q));
  c *= vig;
  outColor = vec4(c, 1.0);
}
`;

interface PostTheme {
  grade: [number, number, number];
  vignette: number;
  bloom: number;
  theme: number;
}

const POST_THEMES: Record<GrassTheme, PostTheme> = {
  spring: { grade: [1.03, 1.01, 0.96], vignette: 0.16, bloom: 0.3, theme: 0 },
  summer: { grade: [1.0, 1.03, 1.02], vignette: 0.14, bloom: 0.34, theme: 1 },
  autumn: { grade: [1.05, 1.0, 0.93], vignette: 0.2, bloom: 0.36, theme: 2 },
  winter: { grade: [0.97, 1.0, 1.05], vignette: 0.17, bloom: 0.3, theme: 3 },
  moon: { grade: [0.96, 0.98, 1.08], vignette: 0.3, bloom: 0.5, theme: 4 },
};

function compileGround(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('ground shader compile failed: ' + log);
  }
  return sh;
}

/**
 * 轻量原生 WebGL2 渲染器：正交相机 + 平铺草地 + 单 draw call 精灵批处理。
 * 不再依赖 Three.js，包体更小、启动更快，便于小游戏端移植。
 */
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly atlas: Atlas;
  readonly batch: SpriteBatch;

  camX = 0;
  camY = 0;
  private zoom = 1;
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;

  private groundProgram: WebGLProgram;
  private groundVao: WebGLVertexArrayObject;
  private grassTex: WebGLTexture;
  private grassThemes: Record<GrassTheme, WebGLTexture>;
  private region: GrassTheme = 'spring';
  private gCam: WebGLUniformLocation | null;
  private gHalf: WebGLUniformLocation | null;

  // 轻量全屏后处理：Bloom + 色调 + 暗角 + 月夜光柱
  private postOk = false;
  private sceneFbo: WebGLFramebuffer | null = null;
  private sceneTex: WebGLTexture | null = null;
  private postProgram: WebGLProgram | null = null;
  private postVao: WebGLVertexArrayObject | null = null;
  private postUniforms: Record<string, WebGLUniformLocation | null> = {};
  private postTheme: PostTheme = POST_THEMES.spring;

  constructor(canvas: HTMLCanvasElement, overrides: Record<string, HTMLImageElement> = {}) {
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('WebGL2 不可用');
    this.gl = gl;

    this.atlas = buildAtlas(overrides);
    this.batch = new SpriteBatch(gl, this.atlas);

    // 草地贴图（可重复，四季主题）
    this.grassThemes = {
      spring: this.createTexture(makeGrassCanvas('spring'), true),
      summer: this.createTexture(makeGrassCanvas('summer'), true),
      autumn: this.createTexture(makeGrassCanvas('autumn'), true),
      winter: this.createTexture(makeGrassCanvas('winter'), true),
      moon: this.createTexture(makeGrassCanvas('moon'), true),
    };
    this.grassTex = this.grassThemes.spring;

    // 地面程序
    const vs = compileGround(gl, gl.VERTEX_SHADER, GROUND_VERT);
    const fs = compileGround(gl, gl.FRAGMENT_SHADER, GROUND_FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('ground program link failed: ' + gl.getProgramInfoLog(prog));
    }
    this.groundProgram = prog;
    this.gCam = gl.getUniformLocation(prog, 'uCam');
    this.gHalf = gl.getUniformLocation(prog, 'uHalf');
    gl.useProgram(prog);
    gl.uniform1i(gl.getUniformLocation(prog, 'uMap'), 0);
    gl.useProgram(null);

    // 地面 VAO
    const hw = ARENA_W / 2;
    const hh = ARENA_H / 2;
    const verts = new Float32Array([
      -hw, -hh, hw, -hh, hw, hh,
      -hw, -hh, hw, hh, -hw, hh,
    ]);
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.groundVao = vao;

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.initPost();
  }

  private initPost(): void {
    const gl = this.gl;
    try {
      const tex = gl.createTexture();
      const fbo = gl.createFramebuffer();
      if (!tex || !fbo) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, VIEW_W, VIEW_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        return;
      }
      const vs = compileGround(gl, gl.VERTEX_SHADER, POST_VERT);
      const fs = compileGround(gl, gl.FRAGMENT_SHADER, POST_FRAG);
      const prog = gl.createProgram()!;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        return;
      }
      const vao = gl.createVertexArray()!;
      this.sceneFbo = fbo;
      this.sceneTex = tex;
      this.postProgram = prog;
      this.postVao = vao;
      for (const name of ['uScene', 'uTexel', 'uGrade', 'uVignette', 'uBloom', 'uTheme', 'uTime']) {
        this.postUniforms[name] = gl.getUniformLocation(prog, name);
      }
      this.postOk = true;
    } catch {
      this.postOk = false;
    }
  }

  private createTexture(src: HTMLCanvasElement, repeat: boolean): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  /** 切换区域草地主题 */
  setRegion(theme: GrassTheme) {
    this.region = theme;
    this.grassTex = this.grassThemes[theme] ?? this.grassThemes.spring;
    this.postTheme = POST_THEMES[theme] ?? POST_THEMES.spring;
  }

  /** 镜头轻微推近（暴击 / 重击 / Boss 阶段切换） */
  zoomPunch(amount: number) {
    this.zoom = Math.max(this.zoom, 1 + amount);
  }

  addShake(mag: number, duration = 0.25) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  updateCamera(targetX: number, targetY: number, dt: number, snap = false) {
    const halfW = VIEW_W / 2;
    const halfH = VIEW_H / 2;
    const tx = Math.max(-ARENA_W / 2 + halfW, Math.min(ARENA_W / 2 - halfW, targetX));
    const ty = Math.max(-ARENA_H / 2 + halfH, Math.min(ARENA_H / 2 - halfH, targetY));
    if (snap) {
      this.camX = tx;
      this.camY = ty;
      this.zoom = 1;
    } else {
      const k = 1 - Math.exp(-7 * dt);
      this.camX += (tx - this.camX) * k;
      this.camY += (ty - this.camY) * k;
      this.zoom += (1 - this.zoom) * (1 - Math.exp(-9 * dt));
    }
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const f = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
      this.shakeX = (Math.random() * 2 - 1) * this.shakeMag * f;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeMag * f;
      if (this.shakeTime <= 0) {
        this.shakeMag = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }
  }

  render() {
    const gl = this.gl;
    const usePost = this.postOk && !!this.sceneFbo && !!this.sceneTex && !!this.postProgram && !!this.postVao;
    if (usePost) gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.viewport(0, 0, VIEW_W, VIEW_H);
    gl.clearColor(0x74 / 255, 0xbf / 255, 0x4d / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const camX = Math.round(this.camX + this.shakeX);
    const camY = Math.round(this.camY + this.shakeY);
    const halfW = VIEW_W / 2 / this.zoom;
    const halfH = VIEW_H / 2 / this.zoom;

    // 地面
    gl.useProgram(this.groundProgram);
    gl.uniform2f(this.gCam, camX, camY);
    gl.uniform2f(this.gHalf, halfW, halfH);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.grassTex);
    gl.bindVertexArray(this.groundVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    // 精灵
    this.batch.draw(camX, camY, halfW, halfH);

    if (usePost && this.postProgram && this.sceneTex && this.postVao) {
      const cfg = this.postTheme;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, VIEW_W, VIEW_H);
      gl.disable(gl.BLEND);
      gl.useProgram(this.postProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.uniform1i(this.postUniforms.uScene, 0);
      gl.uniform2f(this.postUniforms.uTexel, 1 / VIEW_W, 1 / VIEW_H);
      gl.uniform3f(this.postUniforms.uGrade, cfg.grade[0], cfg.grade[1], cfg.grade[2]);
      gl.uniform1f(this.postUniforms.uVignette, cfg.vignette);
      gl.uniform1f(this.postUniforms.uBloom, cfg.bloom);
      gl.uniform1f(this.postUniforms.uTheme, cfg.theme);
      gl.uniform1f(this.postUniforms.uTime, performance.now() / 1000);
      gl.bindVertexArray(this.postVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(null);
    }
  }
}
