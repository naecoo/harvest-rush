import * as THREE from 'three';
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

/**
 * 单 draw call 精灵批处理：
 * 所有精灵来自同一张图集，通过实例化属性逐实例更新位置/UV/着色。
 */
export class SpriteBatch {
  readonly mesh: THREE.Mesh;
  private draws: SpriteDraw[] = [];
  private colorCache = new Map<number, [number, number, number]>();

  private aPos: THREE.InstancedBufferAttribute;
  private aSize: THREE.InstancedBufferAttribute;
  private aUv: THREE.InstancedBufferAttribute;
  private aTint: THREE.InstancedBufferAttribute;
  private aMisc: THREE.InstancedBufferAttribute;
  private geo: THREE.InstancedBufferGeometry;

  constructor(private atlas: Atlas) {
    const g = new THREE.InstancedBufferGeometry();
    const positions = new Float32Array([
      -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0,
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex([0, 2, 1, 1, 2, 3]);

    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 2), 2);
    this.aUv = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    this.aTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    this.aMisc = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    for (const a of [this.aPos, this.aSize, this.aUv, this.aTint, this.aMisc]) {
      a.setUsage(THREE.DynamicDrawUsage);
    }
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iSize', this.aSize);
    g.setAttribute('iUv', this.aUv);
    g.setAttribute('iTint', this.aTint);
    g.setAttribute('iMisc', this.aMisc);
    g.instanceCount = 0;
    this.geo = g;

    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: atlas.texture } },
      vertexShader: /* glsl */ `
        attribute vec3 iPos;
        attribute vec2 iSize;
        attribute vec4 iUv;
        attribute vec4 iTint;
        attribute vec3 iMisc; // flip, rot, flash
        varying vec2 vUv;
        varying vec4 vTint;
        varying float vFlash;
        void main() {
          vec3 p = position;
          p.x *= iSize.x;
          p.y *= iSize.y;
          float c = cos(iMisc.y);
          float s = sin(iMisc.y);
          vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
          vec3 wp = vec3(iPos.xy + rp, iPos.z);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(wp, 1.0);
          vec2 quv = uv;
          if (iMisc.x > 0.5) quv.x = 1.0 - quv.x;
          vUv = iUv.xy + quv * iUv.zw;
          vTint = iTint;
          vFlash = iMisc.z;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec2 vUv;
        varying vec4 vTint;
        varying float vFlash;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.02) discard;
          vec3 col = tex.rgb * vTint.rgb;
          col = mix(col, vec3(1.0), clamp(vFlash, 0.0, 1.0));
          gl_FragColor = vec4(col, tex.a * vTint.a);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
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

    const pos = this.aPos.array as Float32Array;
    const size = this.aSize.array as Float32Array;
    const uv = this.aUv.array as Float32Array;
    const tint = this.aTint.array as Float32Array;
    const misc = this.aMisc.array as Float32Array;

    const aw = this.atlas.width;
    const ah = this.atlas.height;
    let n = 0;
    for (const d of list) {
      const f = this.atlas.frames[d.frame];
      if (!f) continue;
      const w = d.w ?? f.w;
      const h = d.h ?? f.h;
      pos[n * 3] = d.x;
      pos[n * 3 + 1] = d.y;
      pos[n * 3 + 2] = 0;
      size[n * 2] = w;
      size[n * 2 + 1] = h;
      uv[n * 4] = f.x / aw;
      uv[n * 4 + 1] = f.y / ah;
      uv[n * 4 + 2] = f.w / aw;
      uv[n * 4 + 3] = f.h / ah;
      const c = d.tint !== undefined ? this.color(d.tint) : null;
      tint[n * 4] = c ? c[0] : 1;
      tint[n * 4 + 1] = c ? c[1] : 1;
      tint[n * 4 + 2] = c ? c[2] : 1;
      tint[n * 4 + 3] = d.alpha ?? 1;
      misc[n * 3] = d.flip ? 1 : 0;
      misc[n * 3 + 1] = d.rot ?? 0;
      misc[n * 3 + 2] = d.flash ?? 0;
      n++;
    }

    this.geo.instanceCount = n;
    this.aPos.needsUpdate = true;
    this.aSize.needsUpdate = true;
    this.aUv.needsUpdate = true;
    this.aTint.needsUpdate = true;
    this.aMisc.needsUpdate = true;
  }
}
