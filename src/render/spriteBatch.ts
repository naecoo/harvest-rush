import type { Atlas } from './atlas';

export interface SpriteDraw {
  frame: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** 绕中心旋转（弧度，逆时针） */
  rot?: number;
  flip?: boolean;
  /** 0xRRGGBB 乘色 */
  tint?: number;
  alpha?: number;
  /** 0..1 受击闪白 */
  flash?: number;
  /** 绘制顺序，小的先画 */
  order?: number;
}

const MAX_INSTANCES = 4096;
const STRIDE = 16; // floats per instance

const VERT = /* glsl */ `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in vec3 iPos;
layout(location=3) in vec2 iSize;
layout(location=4) in vec4 iUv;
layout(location=5) in vec4 iTint;
layout(location=6) in vec3 iMisc;
uniform vec2 uCam;
uniform vec2 uHalf;
out vec2 vUv;
out vec4 vTint;
out float vFlash;
void main() {
  vec2 p = aPos.xy * iSize;
  float c = cos(iMisc.y);
  float s = sin(iMisc.y);
  vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  vec2 wp = iPos.xy + rp;
  vec2 ndc = (wp - uCam) / uHalf;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vec2 quv = aUv;
  if (iMisc.x > 0.5) quv.x = 1.0 - quv.x;
  vUv = iUv.xy + quv * iUv.zw;
  vTint = iTint;
  vFlash = iMisc.z;
}
`;

const FRAG = /* glsl */ `#version 300 es
precision mediump float;
uniform sampler2D uMap;
in vec2 vUv;
in vec4 vTint;
in float vFlash;
out vec4 outColor;
void main() {
  vec4 tex = texture(uMap, vUv);
  if (tex.a < 0.02) discard;
  vec3 col = tex.rgb * vTint.rgb;
  col = mix(col, vec3(1.0), clamp(vFlash, 0.0, 1.0));
  outColor = vec4(col, tex.a * vTint.a);
}
`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('shader compile failed: ' + log);
  }
  return sh;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const prog = gl.createProgram()!;
  const v = compile(gl, gl.VERTEX_SHADER, vs);
  const f = compile(gl, gl.FRAGMENT_SHADER, fs);
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error('program link failed: ' + log);
  }
  return prog;
}

/**
 * 单 draw call 精灵批处理（原生 WebGL2 实例化渲染，零引擎依赖）。
 * 所有精灵共享同一张图集，逐实例写入位置/尺寸/UV/颜色/翻转/旋转/闪白。
 */
export class SpriteBatch {
  private gl: WebGL2RenderingContext;
  private atlas: Atlas;
  private draws: SpriteDraw[] = [];
  private colorCache = new Map<number, [number, number, number]>();

  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private instBuf: WebGLBuffer;
  private data = new Float32Array(MAX_INSTANCES * STRIDE);
  private count = 0;

  private uCam: WebGLUniformLocation | null;
  private uHalf: WebGLUniformLocation | null;

  constructor(gl: WebGL2RenderingContext, atlas: Atlas) {
    this.gl = gl;
    this.atlas = atlas;
    this.program = link(gl, VERT, FRAG);
    this.uCam = gl.getUniformLocation(this.program, 'uCam');
    this.uHalf = gl.getUniformLocation(this.program, 'uHalf');

    // 图集纹理
    const tex = (this.texture = gl.createTexture()!);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // 基础四边形
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);

    const quad = new Float32Array([
      -0.5, 0.5, 0, 0, 0,
      0.5, 0.5, 0, 1, 0,
      -0.5, -0.5, 0, 0, 1,
      0.5, -0.5, 0, 1, 1,
    ]);
    const quadBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);

    const idxBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 2, 1, 1, 2, 3]), gl.STATIC_DRAW);

    // 实例数据：交错布局，stride = 16 floats
    this.instBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const bytes = STRIDE * 4;
    const attrs: [number, number, number, number][] = [
      [2, 3, 0, 0], // iPos
      [3, 2, 3, 0], // iSize
      [4, 4, 5, 0], // iUv
      [5, 4, 9, 0], // iTint
      [6, 3, 13, 0], // iMisc
    ];
    for (const [loc, size, off] of attrs) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, bytes, off * 4);
      gl.vertexAttribDivisor(loc, 1);
    }

    gl.bindVertexArray(null);
    this.vao = vao;

    // 纹理单元
    gl.useProgram(this.program);
    gl.uniform1i(gl.getUniformLocation(this.program, 'uMap'), 0);
    gl.useProgram(null);
  }

  private color(hex: number): [number, number, number] {
    let c = this.colorCache.get(hex);
    if (!c) {
      c = [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255];
      this.colorCache.set(hex, c);
    }
    return c;
  }

  begin() {
    this.draws.length = 0;
  }

  push(d: SpriteDraw) {
    if (this.draws.length >= MAX_INSTANCES) return;
    this.draws.push(d);
  }

  end() {
    const list = this.draws;
    list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const data = this.data;
    const aw = this.atlas.width;
    const ah = this.atlas.height;
    let n = 0;
    for (const d of list) {
      const f = this.atlas.frames[d.frame];
      if (!f) continue;
      const o = n * STRIDE;
      data[o] = d.x;
      data[o + 1] = d.y;
      data[o + 2] = 0;
      data[o + 3] = d.w ?? f.w;
      data[o + 4] = d.h ?? f.h;
      data[o + 5] = f.x / aw;
      data[o + 6] = f.y / ah;
      data[o + 7] = f.w / aw;
      data[o + 8] = f.h / ah;
      if (d.tint !== undefined) {
        const c = this.color(d.tint);
        data[o + 9] = c[0];
        data[o + 10] = c[1];
        data[o + 11] = c[2];
      } else {
        data[o + 9] = 1;
        data[o + 10] = 1;
        data[o + 11] = 1;
      }
      data[o + 12] = d.alpha ?? 1;
      data[o + 13] = d.flip ? 1 : 0;
      data[o + 14] = d.rot ?? 0;
      data[o + 15] = d.flash ?? 0;
      n++;
    }
    this.count = n;

    if (n > 0) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * STRIDE);
    }
  }

  draw(camX: number, camY: number, halfW: number, halfH: number) {
    if (this.count <= 0) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uCam, camX, camY);
    gl.uniform2f(this.uHalf, halfW, halfH);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture ?? null);
    gl.bindVertexArray(this.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, this.count);
    gl.bindVertexArray(null);
  }

  private texture: WebGLTexture | null = null;

  /** 供外部绑定（构造时创建） */
  bindTexture(tex: WebGLTexture) {
    this.texture = tex;
  }
}
