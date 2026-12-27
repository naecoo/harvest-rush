import type { Renderer } from '../render/renderer';
import type { Ui } from './ui';
import { CHARACTERS, WEAPONS, ENEMIES, WAVES, waveDef, xpToNext, maxWaves, type ModeId } from './content';
import { DASH_COOLDOWN, CHILI_FUSE } from './rules';
import type {
  PlayerState,
  Enemy,
  Projectile,
  ProjectileKind,
  Pickup,
  Particle,
  Effect,
  FloatText,
  Zone,
  AfterImage,
  ScarecrowUnit,
  Decor,
  SettingsState,
  State,
} from './types';
import { resolvePlayerFrame, type PlayerAnimKind } from './playerAnim';
import { resolveEnemyFrame, type EnemyAnimKind } from './enemyAnim';

export interface RenderWorld {
  player: PlayerState;
  enemies: Enemy[];
  projectiles: Projectile[];
  pickups: Pickup[];
  particles: Particle[];
  effects: Effect[];
  floatTexts: FloatText[];
  zones: Zone[];
  afterimages: AfterImage[];
  scarecrows: ScarecrowUnit[];
  decor: Decor[];
  regionDecor: Record<string, Decor[]>;
  selectedChar: string;
  settings: SettingsState;
  currentRegion: string;
  mode: ModeId;
  state: State;
  wave: number;
  waveTime: number;
  time: number;
}

/** 世界渲染 + HUD 刷新（从 Game 抽离的视图层） */
export function renderGame(renderer: Renderer, ui: Ui, view: RenderWorld, dt: number): void {
    const r = renderer;
    const batch = r.batch;
    const p = view.player;
    const atlas = r.atlas;

    r.updateCamera(p.x, p.y + 10, dt, false);

    batch.begin();

    // 背景装饰（始终在角色之下）
    for (const d of view.decor) {
      batch.push({ frame: d.frame, x: d.x, y: d.y, w: d.w, h: d.h, order: -1000 - d.y * 0.01 });
    }
    const curRegion = view.currentRegion || 'spring';
    for (const d of view.regionDecor[curRegion] ?? []) {
      batch.push({ frame: d.frame, x: d.x, y: d.y, w: d.w, h: d.h, order: -999 - d.y * 0.01 });
    }
    // 夏 / 月 池塘动态水波与水面闪光
    if (curRegion === 'summer' || curRegion === 'moon') {
      const ponds = (view.regionDecor[curRegion] ?? []).filter((d) => d.frame === 'pond');
      for (let pi = 0; pi < ponds.length; pi++) {
        const p = ponds[pi];
        for (let k = 0; k < 3; k++) {
          const period = 2.6 + k * 0.75;
          const phase = (view.time / period + pi * 0.37 + k * 0.29) % 1;
          const alpha = Math.sin(phase * Math.PI) * (curRegion === 'moon' ? 0.2 : 0.26);
          const size = p.w * (0.2 + phase * 0.7);
          batch.push({
            frame: 'ring',
            x: p.x + Math.sin(pi * 1.7 + k) * p.w * 0.04,
            y: p.y + p.h * 0.06,
            w: size,
            h: size * 0.44,
            alpha,
            tint: curRegion === 'moon' ? 0xd9c9ff : 0xd9f6ff,
            order: -995 - p.y * 0.01 + k * 0.01,
          });
        }
        const tw = 0.5 + 0.5 * Math.sin(view.time * 1.8 + pi * 2.1);
        batch.push({
          frame: 'spark',
          x: p.x + Math.cos(view.time * 0.7 + pi) * p.w * 0.24,
          y: p.y + p.h * 0.04 + Math.sin(view.time * 1.1 + pi * 1.3) * p.h * 0.12,
          w: 2.4,
          h: 2.4,
          alpha: 0.12 + 0.34 * tw,
          tint: curRegion === 'moon' ? 0xf2e8ff : 0xffffff,
          order: -994 - p.y * 0.01,
        });
      }
    }

    // 火焰区域
    for (const z of view.zones) {
      const lifeT = z.life / z.maxLife;
      const pulse = 0.6 + 0.4 * Math.sin(view.time * 12 + z.x);
      const r = z.radius * (0.85 + 0.15 * pulse);
      batch.push({ frame: 'ring', x: z.x, y: z.y, w: r * 2, h: r * 2, alpha: Math.min(1, lifeT * 2) * 0.45, tint: 0xff7a3c, order: -2000 });
      batch.push({ frame: 'ring', x: z.x, y: z.y, w: r * 1.2, h: r * 1.2, alpha: Math.min(1, lifeT * 2) * 0.3, tint: 0xffd75e, order: -1999 });
    }

    // 掉落物
    for (const pk of view.pickups) {
      if (pk.dead) continue;
      const bob = Math.sin(view.time * 5 + pk.x * 0.1) * 1.5;
      batch.push({ frame: 'shadow', x: pk.x, y: pk.y - 2, w: 8, h: 4, alpha: 0.7, order: -pk.y - 0.2 });
      batch.push({ frame: 'pickup', x: pk.x, y: pk.y + bob + 1, order: -pk.y });
    }

    // 敌人
    for (const e of view.enemies) {
      if (e.dead) continue;
      const animKind: EnemyAnimKind = e.hurtT > 0 ? 'hurt' : e.windup > 0 || e.dashTime > 0 ? 'attack' : 'walk';
      const enemyFrame = resolveEnemyFrame(e.type, e.sprite, animKind, view.time * (e.boss ? 5 : 8) + e.phase, atlas.frames);
      const f = atlas.frames[enemyFrame] ?? atlas.frames[e.sprite];
      if (!f) continue;
      // 出场弹入
      const st = Math.min(1, e.spawnT / 0.25);
      const pop = st < 1 ? 0.4 + 0.6 * st + Math.sin(st * Math.PI) * 0.18 : 1;
      const ph = view.time * 1.0 + e.phase;
      let bob = 0;
      let rot = 0;
      let sy = 1;
      switch (e.type) {
        case 'aphid':
          bob = Math.abs(Math.sin(ph * 10)) * 2.4;
          rot = Math.sin(ph * 10) * 0.13;
          break;
        case 'ladybug':
          bob = Math.abs(Math.sin(ph * 7)) * 1.4;
          rot = Math.sin(ph * 7) * 0.08;
          break;
        case 'snail':
          bob = Math.sin(ph * 3) * 0.8;
          rot = Math.sin(ph * 3) * 0.04;
          break;
        case 'sparrow':
          bob = Math.sin(ph * 8) * 1.4;
          sy = 0.92 + Math.abs(Math.sin(ph * 16)) * 0.18;
          break;
        case 'vole':
          bob = Math.abs(Math.sin(ph * 4)) * 2.2;
          sy = 1 - Math.abs(Math.sin(ph * 4)) * 0.03;
          rot = Math.sin(ph * 4) * 0.025;
          break;
      }
      const w = f.w * e.scale * pop;
      const h = f.h * e.scale * pop * sy;

      // 攻击预警线
      if ((e.type === 'sparrow' || e.type === 'hedgehog') && e.windup > 0) {
        const base = Math.atan2(view.player.y - e.y, view.player.x - e.x);
        const len = 130;
        const total = e.type === 'hedgehog' ? 0.45 : 0.5;
        const prog = 1 - Math.max(0, e.windup) / total;
        const spread = e.type === 'hedgehog' ? [-0.28, 0, 0.28] : [0];
        for (const off of spread) {
          const ang = base + off;
          batch.push({
            frame: 'spark',
            x: e.x + Math.cos(ang) * (len / 2),
            y: e.y + Math.sin(ang) * (len / 2),
            w: len,
            h: 1 + prog * 1.5,
            rot: ang,
            alpha: 0.12 + prog * 0.38,
            tint: 0xff5a3c,
            order: -e.y + 0.25,
          });
        }
      }
      if (e.type === 'vole' && e.windup > 0) {
        const ang = Math.atan2(e.dashDirY, e.dashDirX);
        const len = 130;
        const pulse = 0.5 + 0.5 * Math.sin(view.time * 24);
        batch.push({
          frame: 'spark',
          x: e.x + e.dashDirX * (len / 2),
          y: e.y + e.dashDirY * (len / 2),
          w: len,
          h: 3 + pulse * 2,
          rot: ang,
          alpha: 0.25 + pulse * 0.35,
          tint: 0xff4a3c,
          order: -e.y + 0.25,
        });
      }
      if (e.type === 'crow' && e.windup > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(view.time * 24);
        if (e.windupKind === 'dash') {
          const ang = Math.atan2(e.dashDirY, e.dashDirX);
          const len = 140;
          batch.push({
            frame: 'spark',
            x: e.x + e.dashDirX * (len / 2),
            y: e.y + e.dashDirY * (len / 2),
            w: len,
            h: 3 + pulse * 2,
            rot: ang,
            alpha: 0.25 + pulse * 0.35,
            tint: 0xff4a3c,
            order: -e.y + 0.25,
          });
        } else {
          const base = Math.atan2(view.player.y - e.y, view.player.x - e.x);
          const len = 140;
          const prog = 1 - Math.max(0, e.windup) / 0.5;
          for (const off of [-0.24, 0, 0.24]) {
            const ang = base + off;
            batch.push({
              frame: 'spark',
              x: e.x + Math.cos(ang) * (len / 2),
              y: e.y + Math.sin(ang) * (len / 2),
              w: len,
              h: 1 + prog * 1.5,
              rot: ang,
              alpha: 0.12 + prog * 0.38,
              tint: 0xff5a3c,
              order: -e.y + 0.25,
            });
          }
        }
      }

      if (e.type === 'kingsui' && e.windup > 0) {
        const ang = Math.atan2(e.dashDirY, e.dashDirX);
        const len = 140;
        const pulse = 0.5 + 0.5 * Math.sin(view.time * 24);
        batch.push({
          frame: 'spark',
          x: e.x + e.dashDirX * (len / 2),
          y: e.y + e.dashDirY * (len / 2),
          w: len,
          h: 3 + pulse * 2,
          rot: ang,
          alpha: 0.25 + pulse * 0.35,
          tint: 0xffd75e,
          order: -e.y + 0.25,
        });
      }

      if (e.elite) {
        const ar = e.radius * 4.6;
        batch.push({
          frame: 'ring',
          x: e.x,
          y: e.y - e.radius * 0.4,
          w: ar,
          h: ar * 0.55,
          alpha: 0.3 + 0.16 * Math.sin(view.time * 6 + e.phase),
          tint: 0xffd75e,
          order: -e.y - 0.3,
        });
      }
      // Boss 阶段光环：二阶段橙焰，三阶段金穗双环 + 环绕光点
      if (e.boss && e.bossPhase >= 2) {
        const ph = e.bossPhase;
        const pulse = 0.5 + 0.5 * Math.sin(view.time * (ph >= 3 ? 7 : 5) + e.phase);
        const ar = e.radius * (4.9 + pulse * 0.6);
        batch.push({
          frame: 'ring',
          x: e.x,
          y: e.y - e.radius * 0.35,
          w: ar,
          h: ar * 0.58,
          alpha: (ph >= 3 ? 0.42 : 0.3) + pulse * 0.16,
          tint: ph >= 3 ? 0xff7a3c : 0xffb04a,
          order: -e.y - 0.35,
        });
        if (ph >= 3) {
          const ar2 = e.radius * (6.2 + pulse * 0.5);
          batch.push({
            frame: 'ring',
            x: e.x,
            y: e.y - e.radius * 0.35,
            w: ar2,
            h: ar2 * 0.5,
            alpha: 0.22 + pulse * 0.12,
            tint: 0xffe58a,
            rot: view.time * 0.8,
            order: -e.y - 0.36,
          });
          for (let k = 0; k < 3; k++) {
            const ang = view.time * 1.6 + k * ((Math.PI * 2) / 3);
            batch.push({
              frame: 'spark',
              x: e.x + Math.cos(ang) * e.radius * 2.4,
              y: e.y - e.radius * 0.2 + Math.sin(ang) * e.radius * 1.2,
              w: 4,
              h: 4,
              alpha: 0.55 + 0.3 * Math.sin(view.time * 9 + k),
              tint: k === 0 ? 0xfff3a8 : 0xffc75f,
              order: -e.y + 0.4,
            });
          }
        }
      }
      batch.push({
        frame: 'shadow',
        x: e.x,
        y: e.y - f.h * e.scale * 0.36,
        w: w * 0.62,
        h: w * 0.31,
        alpha: 0.9 * st,
        order: -e.y - 0.2,
      });
      batch.push({
        frame: enemyFrame,
        x: e.x,
        y: e.y + bob,
        w,
        h,
        rot,
        order: -e.y,
        flash: e.flash > 0 ? Math.min(1, e.flash / 0.12) : e.windup > 0 ? 0.18 + 0.18 * Math.sin(view.time * 26) : 0,
        tint: e.elite
          ? 0xfff0c8
          : e.boss
            ? e.bossPhase >= 3
              ? 0xff9a8a
              : e.bossPhase === 2
                ? 0xffc2b0
                : e.type === 'crow' && !atlas.frames['crow']
                  ? 0x9a93c2
                  : undefined
            : e.wetTime > 0
              ? 0xbfe6ff
              : undefined,
      });
    }

    // 冲刺残影
    if (view.settings.particles) for (const a of view.afterimages) {
      if (a.life <= 0) continue;
      const af = atlas.frames[a.frame];
      if (!af) continue;
      batch.push({
        frame: a.frame,
        x: a.x,
        y: a.y,
        w: af.w,
        h: af.h,
        rot: a.rot,
        flip: a.flip,
        alpha: (a.life / a.maxLife) * 0.5,
        tint: 0x9be7ff,
        order: -a.y + 0.01,
      });
    }

    // 玩家
    {
      const blink = p.invuln > 0 && Math.floor(p.invuln * 24) % 2 === 0;
      const baseFrame = view.selectedChar === 'ahe' ? 'player' : `char_${view.selectedChar}`;
      const aiChar = !!atlas.overridden[baseFrame];
      const dead = view.state === 'gameover' && p.hp <= 0;
      const kind: PlayerAnimKind = dead
        ? 'death'
        : p.hurtTimer > 0
          ? 'hurt'
          : p.dashTime > 0
            ? 'dash'
            : p.attackTimer > 0
              ? 'attack'
              : p.moving
                ? 'walk'
                : 'idle';
      const ph = p.moveTime * 6.5;
      const frame = resolvePlayerFrame(view.selectedChar, kind, ph, { frames: renderer.atlas.frames, overridden: renderer.atlas.overridden });
      // AI 动作帧已包含姿态变化：不再叠加起伏/倾斜/压缩（修复“忽高忽低”）；旧程序化精灵仍保留原动效
      let bob = 0;
      let rot = 0;
      let sy = 1;
      if (!aiChar) {
        bob = Math.sin(view.time * 2.4) * 0.6;
        sy = 1 + Math.sin(view.time * 2.4) * 0.015;
        if (p.moving) {
          bob = Math.abs(Math.sin(ph)) * 1.8;
          rot = Math.sin(ph) * 0.055;
          sy = 1 + Math.sin(ph) * 0.025;
        }
      }
      const pf = atlas.frames[frame] ?? atlas.frames.player;
      batch.push({
        frame: 'shadow',
        x: p.x,
        y: p.y + bob - pf.h * 0.42,
        w: pf.w + 2,
        h: (pf.w + 2) * 0.5,
        alpha: 0.9,
        order: -p.y - 0.2,
      });
      batch.push({
        frame,
        x: p.x,
        y: p.y + bob,
        w: pf.w,
        h: pf.h * sy,
        rot,
        flip: p.faceLeft,
        order: -p.y,
        flash: p.hitFlash > 0 ? 0.6 : 0,
        alpha: blink ? 0.45 : 1,
      });
    }

    // 蜜蜂
    if (p.bees.length > 0) {
      const bf = atlas.frames.bee;
      for (const bee of p.bees) {
        const lunging = (bee.lungeT ?? 0) > 0;
        if (lunging) {
          // 俯冲拖尾：从蜜蜂朝玩家方向拖出一颗金色光点，直观看到蜜蜂离轨出击
          const bx = bee.x + (p.x - bee.x) * 0.32;
          const by = bee.y + (p.y - bee.y) * 0.32;
          batch.push({
            frame: 'spark',
            x: bx,
            y: by,
            w: 4,
            h: 4,
            alpha: 0.65,
            tint: 0xffe08a,
            order: -bee.y + 0.02,
          });
        }
        batch.push({
          frame: 'bee',
          x: bee.x,
          y: bee.y + (lunging ? 0 : Math.sin(view.time * 12 + bee.angle) * 1.4),
          w: bf.w * (lunging ? 1.15 : 1),
          h: bf.h * (lunging ? 1.15 : 1),
          rot: Math.sin(view.time * 26 + bee.angle) * 0.14,
          order: -bee.y + 0.1,
        });
      }
    }

    // 稻草人
    for (const sc of view.scarecrows) {
      const sf = atlas.frames.scarecrow;
      const bob = Math.sin(view.time * 3 + sc.x) * 1;
      const fade = sc.life < 0.6 ? Math.max(0, sc.life / 0.6) : 1;
      batch.push({ frame: 'shadow', x: sc.x, y: sc.y - 10, w: 18, h: 9, alpha: 0.8 * fade, order: -sc.y - 0.2 });
      batch.push({
        frame: 'scarecrow',
        x: sc.x,
        y: sc.y + bob,
        w: sf.w,
        h: sf.h,
        rot: Math.sin(view.time * 3 + sc.x) * 0.04,
        alpha: fade,
        order: -sc.y,
      });
    }

    // 子弹
    for (const pr of view.projectiles) {
      if (pr.dead) continue;
      const kind: ProjectileKind = pr.kind ?? (pr.friendly ? 'seed' : 'enemy');
      if (kind === 'boomerang') {
        batch.push({ frame: 'frisbee', x: pr.x, y: pr.y, w: 13, h: 13, rot: view.time * 15, order: -pr.y + 0.2 });
      } else if (kind === 'chili') {
        const t = Math.min(1, (pr.age ?? 0) / CHILI_FUSE);
        const arc = Math.sin(t * Math.PI) * 14;
        batch.push({ frame: 'shadow', x: pr.x, y: pr.y - 2, w: 8, h: 4, alpha: 0.6, order: -pr.y - 0.1 });
        batch.push({ frame: 'projectile', x: pr.x, y: pr.y + arc, w: 9, h: 9, rot: view.time * 9, tint: 0xff6a4a, order: -pr.y + 0.2 });
      } else {
        batch.push({
          frame: 'projectile',
          x: pr.x,
          y: pr.y,
          w: 6 * pr.scale,
          h: 6 * pr.scale,
          rot: pr.friendly ? view.time * 10 : view.time * 4,
          tint: pr.friendly ? undefined : 0xff9a7a,
          order: -pr.y + 0.2,
        });
      }
    }

    // 攻击/预警特效
    for (const ef of view.effects) {
      if (ef.life <= 0) continue;
      const t = Math.max(0, ef.life / ef.maxLife);
      if (ef.kind === 'slash') {
        const size = (34 + (1 - t) * 26) * (ef.radius || 1);
        const swing = -0.45 + (1 - t) * 0.9;
        batch.push({
          frame: 'slash',
          x: ef.x,
          y: ef.y,
          rot: ef.rot + swing,
          w: size,
          h: size,
          alpha: Math.min(1, t * 1.3),
          tint: ef.color ?? 0xfff2b0,
          order: -ef.y + 0.3,
        });
      } else {
        const rr = ef.radius * (0.65 + 0.6 * (1 - t));
        batch.push({
          frame: 'ring',
          x: ef.x,
          y: ef.y,
          w: rr * 2,
          h: rr * 2,
          alpha: t * 0.85,
          tint: ef.color ?? 0xffe58a,
          order: -ef.y + 0.3,
        });
      }
    }

    // 粒子
    if (view.settings.particles) {
      for (const pt of view.particles) {
        if (pt.life <= 0) continue;
        const t = pt.life / pt.maxLife;
        batch.push({ frame: 'spark', x: pt.x, y: pt.y, w: pt.size, h: pt.size, alpha: Math.min(1, t * 1.6), tint: pt.color, order: 1000 });
      }
    }

    // 伤害飘字
    for (const ft of view.floatTexts) {
      if (ft.life <= 0) continue;
      const t = ft.life / ft.maxLife;
      const alpha = t < 0.35 ? t / 0.35 : 1;
      const pop = t > 0.82 ? 1 + (t - 0.82) * 1.6 : 1;
      const s = (ft.crit ? 2.1 : 1.6) * pop;
      const cw = 4 * s;
      const startX = ft.x - ((ft.text.length - 1) * cw) / 2;
      for (let i = 0; i < ft.text.length; i++) {
        const frame = 'd' + ft.text[i];
        const f = atlas.frames[frame];
        if (!f) continue;
        const dx = startX + i * cw;
        // 深色描影保证亮背景上可读
        batch.push({ frame, x: dx + 0.9, y: ft.y - 0.9, w: 3 * s, h: 5 * s, alpha: alpha * 0.75, tint: 0x3a2a2e, order: 2000 });
        batch.push({ frame, x: dx, y: ft.y, w: 3 * s, h: 5 * s, alpha, tint: ft.color, order: 2001 });
      }
    }

    // 环境飘浮花粉
    if (view.settings.particles) {
      const cx = r.camX;
      const cy = r.camY;
      for (let i = 0; i < 14; i++) {
        const t = view.time * (0.25 + (i % 3) * 0.08) + i * 1.9;
        const bx = cx + Math.sin(t + i) * 215 + Math.cos(t * 0.7 + i * 2.1) * 60;
        const by = cy + Math.cos(t * 0.8 + i * 1.3) * 120 + Math.sin(t + i * 0.5) * 30;
        const alpha = 0.22 + 0.22 * Math.sin(t * 2 + i);
        const sz = 2 + (i % 2);
        const pollenTint =
          view.currentRegion === 'summer'
            ? 0xb8f0ff
            : view.currentRegion === 'autumn'
              ? 0xffb36b
              : view.currentRegion === 'winter'
                ? 0xffffff
                : view.currentRegion === 'moon'
                  ? 0xd9c7ff
                  : 0xfff6c0;
        batch.push({
          frame: 'spark',
          x: bx,
          y: by,
          w: sz,
          h: sz,
          alpha,
          tint: i % 3 === 0 ? pollenTint : 0xffffff,
          order: 1500,
        });
      }
      // 季节漂落物：春花瓣 / 夏绿叶 / 秋落叶 / 冬雪花 / 月夜萤火
      const reg = view.currentRegion || 'spring';
      const sfFrame = reg === 'spring' ? 'petal' : reg === 'summer' ? 'leaf' : reg === 'autumn' ? 'leaf' : reg === 'winter' ? 'flake' : 'firefly';
      const sfTint = reg === 'summer' ? 0x9bd86b : reg === 'autumn' ? 0xffb347 : reg === 'moon' ? 0xfff3a8 : undefined;
      const driftCount = reg === 'spring' ? 10 : reg === 'summer' ? 8 : reg === 'autumn' ? 13 : reg === 'winter' ? 14 : 13;
      for (let i = 0; i < driftCount; i++) {
        const speed = reg === 'moon' ? -9 : 22 + (i % 3) * 7;
        const px = cx + Math.sin(view.time * 0.5 + i * 1.9) * 55 + (((i * 97) % 460) - 230);
        const span = 300;
        const py = cy + ((((i * 53 + view.time * speed) % span) + span) % span) - span / 2;
        const al = 0.45 + 0.3 * Math.sin(view.time * (reg === 'moon' ? 4 : 2) + i);
        batch.push({
          frame: sfFrame,
          x: px,
          y: py,
          w: sfFrame === 'leaf' ? 5 : 4,
          h: sfFrame === 'leaf' ? 4 : 4,
          alpha: Math.max(0.18, al),
          tint: sfTint,
          rot: reg === 'moon' ? 0 : Math.sin(view.time * 2 + i) * 0.6,
          order: 1600,
        });
      }
    }

    batch.end();
    r.render();

    // HUD
    if (view.state === 'playing' || view.state === 'levelup' || view.state === 'shop') {
      const def = waveDef(view.wave, view.mode);
      const boss = view.enemies.find((e) => e.boss && !e.dead);
      const charDef = CHARACTERS.find((c) => c.id === view.selectedChar) ?? CHARACTERS[0];
      ui.updateHud({
        hp: p.hp,
        maxHp: p.stats.maxHp,
        level: p.level,
        xp: p.xp,
        xpNeed: xpToNext(p.level),
        wave: view.wave,
        waveTotal: maxWaves(view.mode),
        timeLeft: view.waveTime,
        isBoss: !!def?.boss,
        materials: p.materials,
        dashPct: Math.max(0, Math.min(1, 1 - p.dashCd / DASH_COOLDOWN)),
        dashSkill: charDef.skill,
        weapons: p.weapons.map((w) => ({ id: w.id, name: WEAPONS[w.id]?.name ?? w.id, level: w.level })),
        boss: boss
          ? {
              name:
                (ENEMIES[boss.type]?.name ?? 'BOSS') +
                (boss.bossPhase === 2 ? ' · 狂怒' : boss.bossPhase >= 3 ? ' · 狂暴' : ''),
              hp: boss.hp,
              maxHp: boss.maxHp,
            }
          : undefined,
      });
    }
}
