import * as THREE from 'three';
import { buildAtlas, makeGrassTexture, type Atlas } from './atlas';
import { SpriteBatch } from './spriteBatch';

export const VIEW_W = 480;
export const VIEW_H = 270;
export const ARENA_W = 960;
export const ARENA_H = 540;

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  readonly atlas: Atlas;
  readonly batch: SpriteBatch;

  camX = 0;
  camY = 0;
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    this.gl.setPixelRatio(1);
    this.gl.setSize(VIEW_W, VIEW_H, false);
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.setClearColor(0x74bf4d, 1);

    this.camera = new THREE.OrthographicCamera(-VIEW_W / 2, VIEW_W / 2, VIEW_H / 2, -VIEW_H / 2, 0.1, 100);
    this.camera.position.set(0, 0, 20);

    this.atlas = buildAtlas();
    this.batch = new SpriteBatch(this.atlas);
    this.scene.add(this.batch.mesh);

    // 地面草地
    const grass = makeGrassTexture();
    grass.repeat.set(ARENA_W / 64, ARENA_H / 64);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_W, ARENA_H),
      new THREE.MeshBasicMaterial({ map: grass, depthTest: false, depthWrite: false }),
    );
    ground.position.z = -1;
    ground.renderOrder = 0;
    this.scene.add(ground);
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
    } else {
      const k = 1 - Math.exp(-7 * dt);
      this.camX += (tx - this.camX) * k;
      this.camY += (ty - this.camY) * k;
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
    this.camera.position.set(Math.round(this.camX + this.shakeX), Math.round(this.camY + this.shakeY), 20);
    this.gl.render(this.scene, this.camera);
  }
}
