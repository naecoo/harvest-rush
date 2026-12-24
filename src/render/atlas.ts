export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Atlas {
  canvas: HTMLCanvasElement;
  frames: Record<string, Frame>;
  /** 被 AI 生成资产覆盖的帧名集合 */
  overridden: Record<string, boolean>;
  width: number;
  height: number;
}

/** 暖色田园色板 */
const PALETTE: Record<string, string> = {
  o: '#3a2a2e',
  s: '#f4c98f',
  S: '#d69f6b',
  e: '#2b1d24',
  h: '#f7d65c',
  H: '#cfa233',
  b: '#e4572e',
  t: '#5fb8e8',
  T: '#3f8cc2',
  p: '#35586e',
  P: '#26404f',
  n: '#b07d4f',
  N: '#7d5633',
  g: '#6fb94a',
  G: '#9bd86b',
  d: '#4e9239',
  r: '#e4572e',
  R: '#b23a1f',
  y: '#ffe58a',
  Y: '#f5b942',
  k: '#f26d9c',
  u: '#574a6b',
  c: '#8fd3f4',
  C: '#5fb8e8',
  x: '#b9b3a8',
  X: '#8a8377',
  w: '#fff6dc',
  W: '#e8d7b0',
  q: '#c79bf0',
  v: '#9a6bd0',
  V: '#734aa8',
};

/** 这些精灵（敌人/掉落物）自动加一圈奶白色外描边，与草地拉开对比 */
const OUTLINED = new Set(['snail', 'aphid', 'ladybug', 'sparrow', 'hedgehog', 'vole', 'bee', 'pickup', 'frisbee', 'scarecrow']);
const OUTLINE_COLOR = '#fff8e0';

const SPRITES: Record<string, string[]> = {
  player: [
    '....oooooooo....',
    '...ohhhhhhhho...',
    '..ohhHyhhhHhho..',
    '..oHHHHHHHHHHo..',
    '.oobbbbbbbbbboo.',
    '.osssssssssssso.',
    '.osssessssessso.',
    '.osssssssssssso.',
    '.oSssssssssssSo.',
    '..oSssssssssSo..',
    '..otttttttttto..',
    '.otttttttttttto.',
    '..ottbbbbbbtto..',
    '..osppppppppso..',
    '...oppppppppo...',
    '...oppo..oppo...',
    '...oppo..oppo...',
    '...oNNo..oNNo...',
    '...oooo..oooo...',
  ],
  player_walk: [
    '....oooooooo....',
    '...ohhhhhhhho...',
    '..ohhHyhhhHhho..',
    '..oHHHHHHHHHHo..',
    '.oobbbbbbbbbboo.',
    '.osssssssssssso.',
    '.osssessssessso.',
    '.osssssssssssso.',
    '.oSssssssssssSo.',
    '..oSssssssssSo..',
    '..otttttttttto..',
    '.otttttttttttto.',
    '..ottbbbbbbtto..',
    '..osppppppppso..',
    '...oppppppppo...',
    '....oppppppo....',
    '...oppo..oppo...',
    '..oNNo....oNNo..',
    '..oooo....oooo..',
  ],
  snail: [
    '................',
    '.....oooooo.....',
    '...oohhhhhhoo...',
    '..ohhhyhhhhyhho.',
    '..oHHHHHHHHHHHo.',
    '.oHHHHHHHHHHHHo.',
    '.osssssssssssso.',
    '.osesssssssseso.',
    '.osssssssssssso.',
    '..oSssssssssSo..',
    '...oooooooooo...',
  ],
  aphid: [
    '............',
    '...oooooo...',
    '..ovvvvvvo..',
    '.ovqvvvqvvo.',
    '.ovevvvvevo.',
    '.ovvvvvvvvo.',
    '..oVVVVVVo..',
    '...oovvoo...',
    '....oooo....',
    '............',
  ],
  ladybug: [
    '................',
    '.....oooooo.....',
    '...oorrrrrroo...',
    '..orrrrrrrrrro..',
    '.orrrXrrrrXrrro.',
    '.orrrrXrrXrrrro.',
    '.orrrrrrrrrrrro.',
    '..orXrrrrXrrro..',
    '..orrXrrXrrrro..',
    '...orrrrrrrro...',
    '....oRRRRRRo....',
    '.....oNNNNo.....',
    '......oooo......',
    '................',
  ],
  sparrow: [
    '................',
    '......oooo......',
    '.....oNNNNo.....',
    '....oNnnnnNo....',
    '...oNnynnynNo...',
    '...oNnennenno...',
    '...oNnnnnnnNo...',
    '..oNNnnnynnNNo..',
    '..oNnnnnnnnnNo..',
    '.oNnnnnnnnnnNoo.',
    '.oNnnnnnnnnnNo..',
    '..oNNNNNNNNNo...',
    '...ooooooooo....',
    '................',
  ],
  vole: [
    '........................',
    '........yy..yy..yy......',
    '.......oyyyoyyyoyyy.....',
    '.......oNNNNNNNNNNNo....',
    '......oNnnnnnnnnnnNNo...',
    '.....oNnnnnnnnnnnnnnNo..',
    '....oNnneNnnnnnnneNnnNo.',
    '....oNnnnnnnnnnnnnnnnNo.',
    '....oNnnnwwnnnnnnwwnnNo.',
    '....oNnnnwwwwnnwwwnnnNo.',
    '.....oNnnnnnnnnnnnnnNo..',
    '......oNnnnnnnnnnnNNo...',
    '...oooooNNNNNNNNNNNoooo.',
    '..oNnnnnnnnnnnnnnnnnnnNo',
    '..oNnnnnnnnnnnnnnnnnnnNo',
    '..oNnnnnnnnnnnnnnnnnnnNo',
    '...oNnnnnnnnnnnnnnnnnNo.',
    '....oNnnnnnnnnnnnnnnNo..',
    '.....oooooooooooooooo...',
    '........................',
  ],
  frisbee: [
    '..oooooo..',
    '.oyyyyyyo.',
    'oyyyyyyyyo',
    'oyo....oyo',
    'oyo....oyo',
    'oyo....oyo',
    'oyo....oyo',
    'oyyyyyyyyo',
    '.oyyyyyyo.',
    '..oooooo..',
  ],
  hedgehog: [
    '................',
    '...y..y..y..y...',
    '..oNNNNNNNNNNo..',
    '.oNnnnnnnnnnnnNo',
    '.oNnnnnnnnnnnnNo',
    '.oNneNnnnnneNnNo',
    '.oNnnnnnnnnnnnNo',
    '..oNnnnnnnnnNo..',
    '...oNnnnnnnNo...',
    '....oNNNNNNo....',
    '.....oooooo.....',
    '................',
  ],
  scarecrow: [
    '....oooooooo....',
    '...ohhhhhhhho...',
    '..ohhHyhhhHhho..',
    '..oHHHHHHHHHHo..',
    '.oobbbbbbbbbboo.',
    '..osssssssssso..',
    '..osessssessso..',
    '...oSssssssSo...',
    '....oSssssSo....',
    '..oooooooooooo..',
    '.oNnNnNnnNnNnNo.',
    '..oooooooooooo..',
    '...oHhhhhhhHo...',
    '...oHhhhhhhHo...',
    '...oHhhhhhhHo...',
    '...oHhhhhhhHo...',
    '...oHhhhhhhHo...',
    '...oNHHHHHHNo...',
    '....oooooooo....',
  ],
  pickup: [
    '..oooo..',
    '.oyyyyo.',
    'oyYwwYyo',
    'oyYwwYyo',
    'oyYwwYyo',
    '.oyyyyo.',
    '..oooo..',
    '........',
  ],
  projectile: [
    '.oooo.',
    'oyyyyo',
    'oywwyo',
    'oywwyo',
    'oyyyyo',
    '.oooo.',
  ],
  bee: [
    '..........',
    '..oo..oo..',
    '.oWWooWWo.',
    '.oyYyyYyo.',
    '.oeYyyYeo.',
    '.oyyyyyyo.',
    '..oYyyYo..',
    '...oooo...',
  ],
  flower_k: [
    '...k....',
    '..kwk...',
    '.kwkwk..',
    '..kwk...',
    '...k....',
    '...g....',
    '..Gg....',
    '...g....',
  ],
  flower_y: [
    '...y....',
    '..ywy...',
    '.ywywy..',
    '..ywy...',
    '...y....',
    '...g....',
    '..Gg....',
    '...g....',
  ],
  flower_w: [
    '...w....',
    '..wWw...',
    '.wWyWw..',
    '..wWw...',
    '...w....',
    '...g....',
    '..Gg....',
    '...g....',
  ],
  grass: [
    '........',
    '..g..g..',
    '.gG.gG..',
    '.gGgGGg.',
    '..gGGg..',
    '...gg...',
  ],
  bush: [
    '................',
    '.....oooooo.....',
    '...ooddddddoo...',
    '..odGGddddGGdo..',
    '.odGddddddddGdo.',
    '.oddddddddddddo.',
    '.odGGddddddGGdo.',
    '..oddddddddddo..',
    '...ooddddddoo...',
    '....oooooooo....',
    '................',
  ],
  hay: [
    '................',
    '..oooooooooooo..',
    '.oyyyyyyyyyyyyo.',
    '.oyYyyYyyYyyYyo.',
    '.oyyyyyyyyyyyyo.',
    '.oyYyyYyyYyyYyo.',
    '.oyyyyyyyyyyyyo.',
    '.oyYyyYyyYyyYyo.',
    '.oyyyyyyyyyyyyo.',
    '..oooooooooooo..',
    '................',
    '................',
  ],
  wheat: [
    '................',
    '......y..y......',
    '.....yYyyYy.....',
    '....yYyyyyYy....',
    '....yYyYyYyY....',
    '.....yYyyYy.....',
    '....yYyyyyYy....',
    '.....yYyyYy.....',
    '......yYyY......',
    '......ygyg......',
    '.......gG.......',
    '.......gG.......',
    '.......gG.......',
    '.......gG.......',
    '.......gG.......',
    '................',
  ],
  rock: [
    '............',
    '...oooooo...',
    '..oXXXXXXo..',
    '.oXxxxxxxXo.',
    '.oXxxxxxxXo.',
    '..oXxxxxXo..',
    '...oXXXXo...',
    '....oooo....',
    '............',
  ],
  // ───── UI 图标（12×12）─────
  icon_sickle: [
    '............',
    '.........oo.',
    '........oyyo',
    '.......oyyyo',
    '......oyyoo.',
    '.....oyyo...',
    '....oyyo....',
    '...oNNo.....',
    '..oNNo......',
    '.oNNo.......',
    '.oNo........',
    '..o.........',
  ],
  icon_slingshot: [
    '............',
    '..oo....oo..',
    '.oNNo..oNNo.',
    '..oNNooNNo..',
    '...oNNNNo...',
    '....oNNo....',
    '....oNNo....',
    '....oNNo....',
    '....oNNo....',
    '.....oo.....',
    '............',
    '............',
  ],
  icon_beehive: [
    '............',
    '....oooo....',
    '...oyyyyo...',
    '..oyYyyYyo..',
    '..oyyyyYyo..',
    '..oyYyyyyo..',
    '..oyyyYyyo..',
    '...oyyyyo...',
    '....oooo....',
    '............',
    '.........oo.',
    '........oeo.',
  ],
  icon_frisbee: [
    '............',
    '...oooooo...',
    '..oyyyyyyo..',
    '.oyyyyyyyyo.',
    '.oyo....oyo.',
    '.oyo....oyo.',
    '.oyo....oyo.',
    '.oyo....oyo.',
    '.oyyyyyyyyo.',
    '..oyyyyyyo..',
    '...oooooo...',
    '............',
  ],
  icon_chili: [
    '............',
    '.........oo.',
    '........oGo.',
    '.......oGGo.',
    '......oRrro.',
    '.....oRrrro.',
    '....oRrrrro.',
    '...oRrrrro..',
    '..oRrrrro...',
    '..oRrrro....',
    '...oRoo.....',
    '....o.......',
  ],
  icon_watering: [
    '............',
    '.......oo...',
    '......oCCo..',
    '.oo...oCCo..',
    'oCCoooooCCo.',
    'oCCCCCCCCCo.',
    'oCCCCCCCCCo.',
    'oCCCCCCCCCo.',
    '.oCCCCCCCo..',
    '..oCCCCCo...',
    '...ooooo....',
    '............',
  ],
  icon_mallet: [
    '......ooo...',
    '.....oyyyo..',
    '..ooyyyyyyo.',
    '.oyyYyyyYyo.',
    '.oyyyYyyyyo.',
    '.oyYyyyYyyo.',
    '..oyyyyyyo..',
    '...ooyyyo...',
    '....oNNo....',
    '....oNNo....',
    '....oNNo....',
    '.....oo.....',
  ],
  icon_scarecrow: [
    '............',
    '..oooooooo..',
    '.ohhhhhhhho.',
    '.oHHHHHHHHo.',
    '..osssssso..',
    '..osesseso..',
    '...oSssSo...',
    'oooooooooooo',
    'oNnNnnNnNnNo',
    'oooooooooooo',
    '...oHhhHo...',
    '...oHhhHo...',
  ],
  icon_hat: [
    '............',
    '....oooo....',
    '...ohhhho...',
    '..ohhhyhho..',
    '..oHHHHHHo..',
    '.oobbbbbboo.',
    '.oHHHHHHHHo.',
    '..oooooooo..',
    '............',
    '............',
    '............',
    '............',
  ],
  icon_honey: [
    '............',
    '...oooooo...',
    '..oNNNNNNo..',
    '..oYYYYYYo..',
    '.ooyyyyyyoo.',
    '.oyYyyyyYyo.',
    '.oyyyyyyyyo.',
    '.oyyyYyyyyo.',
    '..oyyyyyyo..',
    '...oooooo...',
    '............',
    '............',
  ],
  icon_scissors: [
    '............',
    '..oo....oo..',
    '.oXXo..oXXo.',
    '..oXo..oXo..',
    '...oXooXo...',
    '....oXXo....',
    '...oXooXo...',
    '..oXo..oXo..',
    '.oXXo..oXXo.',
    '..oo....oo..',
    '............',
    '............',
  ],
  icon_pumpkin: [
    '............',
    '....oGGo....',
    '...oorroo...',
    '..orrRrrro..',
    '.orrrrrrrro.',
    '.orerrrrero.',
    '.orrrrrrrro.',
    '.orrerrerro.',
    '..orrrrrro..',
    '...oorroo...',
    '............',
    '............',
  ],
  icon_brush: [
    '............',
    '......ooo...',
    '.....oNNNo..',
    '....oNNNo...',
    '...oNNNo....',
    '..oNNNo.....',
    '.ooYNo......',
    'oYYYYo......',
    'oYYYYo......',
    '.oooo.......',
    '............',
    '............',
  ],
  icon_cart: [
    '............',
    '..oooooooo..',
    '.oNNNNNNNNo.',
    '.oNnnnnnnNo.',
    '.oNnnnnnnNo.',
    '.oNNNNNNNNo.',
    '..oo....oo..',
    '.oXXo..oXXo.',
    '.oXXo..oXXo.',
    '..oo....oo..',
    '............',
    '............',
  ],
  icon_bucket: [
    '............',
    '..oooooooo..',
    '.oXXXXXXXo..',
    '.oXxxxxxxo..',
    '..oXxxxxXo..',
    '..oXxxxxXo..',
    '..oXxxxxXo..',
    '..oXxxxxXo..',
    '..oXXXXXXo..',
    '...oooooo...',
    '............',
    '............',
  ],
  icon_telescope: [
    '............',
    '.........oo.',
    '........oCCo',
    '.......oCCCo',
    '......oCCCCo',
    '.....oCCCo..',
    '....oCCCo...',
    '...oNNo.....',
    '..oNNo......',
    '..oNo.......',
    '............',
    '............',
  ],
  icon_coin: [
    '............',
    '...oooooo...',
    '..oyyyyyyo..',
    '.oyyYyyyYyo.',
    '.oyyyyYyyyo.',
    '.oyYyyyyyyo.',
    '.oyyyyYyyyo.',
    '..oyyyyyyo..',
    '...oooooo...',
    '............',
    '............',
    '............',
  ],
  icon_fertilizer: [
    '............',
    '....oooo....',
    '...oNnNo....',
    '..oooooo....',
    '.onnnnnno...',
    '.onnGnno....',
    '.onnGnnno...',
    '.onnnnnno...',
    '.onnnnnno...',
    '..oooooo....',
    '............',
    '............',
  ],
  icon_thorn: [
    '............',
    '.....o.o....',
    '..o..oGo....',
    '.oGo.oGo.o..',
    '.oGoGoGooGo.',
    '..oGoGoGoGo.',
    '...ooGoGo...',
    '....oGoo....',
    '...oGo......',
    '..oGo.......',
    '.oo.........',
    '............',
  ],
  icon_dandelion: [
    '............',
    '.....www....',
    '...w.www.w..',
    '....wwwww...',
    '..w.wwwww.w.',
    '....wwwww...',
    '...w.www.w..',
    '.....www....',
    '......g.....',
    '.....gGg....',
    '......g.....',
    '............',
  ],
  icon_queen: [
    '............',
    '..y.y.y.....',
    '..oyyyyo....',
    '.oWWooWWo...',
    '.oYyyyYyo...',
    '.oeYyyYeo...',
    '.oYyyyyyo...',
    '..ooYyo.....',
    '....oo......',
    '............',
    '............',
    '............',
  ],
  icon_oil: [
    '............',
    '.....o......',
    '....oro.....',
    '...orryo....',
    '...orRro....',
    '...oRrro....',
    '..ooyyyoo...',
    '..oyYyYyo...',
    '..oyyyyyo...',
    '..oNNNNNo...',
    '..ooooooo...',
    '............',
  ],
  icon_sprinkler: [
    '............',
    '...c.c.c....',
    '....oCo.....',
    '...oCCCo....',
    '..oCCCCCo...',
    '...ooooo....',
    '....ooo.....',
    '.....o......',
    '............',
    '............',
    '............',
    '............',
  ],
  icon_raincloud: [
    '............',
    '...oooo.....',
    '..owwwwo....',
    '.owwwwwwo...',
    '.owwwwwwwo..',
    '..ooooooooo.',
    '..c..c..c...',
    '..c..c..c...',
    '............',
    '............',
    '............',
    '............',
  ],

};

const canvasOf = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')!];
};

export function buildAtlas(overrides: Record<string, HTMLImageElement> = {}): Atlas {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const frames: Record<string, Frame> = {};
  let cx = 1;
  let cy = 1;
  let rowH = 0;

  const place = (name: string, w: number, h: number, draw: (x: number, y: number) => void) => {
    if (cx + w + 1 > size) {
      cx = 1;
      cy += rowH + 1;
      rowH = 0;
    }
    const x = cx;
    const y = cy;
    draw(x, y);
    frames[name] = { x, y, w, h };
    cx += w + 1;
    rowH = Math.max(rowH, h);
    if (cy + rowH > size) console.warn('atlas overflow at', name);
  };

  // ASCII 像素精灵
  for (const [name, rows] of Object.entries(SPRITES)) {
    const w = Math.max(...rows.map((r) => r.length));
    const h = rows.length;
    const outline = OUTLINED.has(name) ? OUTLINE_COLOR : null;
    const pad = outline ? 1 : 0;
    place(name, w + pad * 2, h + pad * 2, (ox, oy) => {
      const solid = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return false;
        const ch = rows[y][x];
        return ch !== '.' && ch !== ' ' && !!PALETTE[ch];
      };
      if (outline) {
        for (let y = -1; y <= h; y++) {
          for (let x = -1; x <= w; x++) {
            if (solid(x, y)) continue;
            if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
              ctx.fillStyle = outline;
              ctx.fillRect(ox + 1 + x, oy + 1 + y, 1, 1);
            }
          }
        }
      }
      rows.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch === '.' || ch === ' ') continue;
          const color = PALETTE[ch];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect(ox + pad + rx, oy + pad + ry, 1, 1);
        }
      });
    });
  }

  // 程序化：阴影
  place('shadow', 16, 8, (x, y) => {
    ctx.fillStyle = 'rgba(38,28,48,0.36)';
    ctx.beginPath();
    ctx.ellipse(x + 8, y + 4, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 程序化：白色粒子块
  place('spark', 4, 4, (x, y) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 4, 4);
  });

  // 程序化：近战挥砍弧
  place('slash', 40, 40, (x, y) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x + 6, y + 20, 21, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + 6, y + 20, 14, -0.85, 0.85);
    ctx.stroke();
  });

  // 程序化：小白花/光环点（用于 Boss 预警）
  place('ring', 48, 48, (x, y) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + 24, y + 24, 20, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 程序化：3×5 数字（伤害飘字用）
  const DIGITS: Record<string, string[]> = {
    '0': ['###', '#.#', '#.#', '#.#', '###'],
    '1': ['.#.', '##.', '.#.', '.#.', '###'],
    '2': ['###', '..#', '###', '#..', '###'],
    '3': ['###', '..#', '###', '..#', '###'],
    '4': ['#.#', '#.#', '###', '..#', '..#'],
    '5': ['###', '#..', '###', '..#', '###'],
    '6': ['###', '#..', '###', '#.#', '###'],
    '7': ['###', '..#', '..#', '..#', '..#'],
    '8': ['###', '#.#', '###', '#.#', '###'],
    '9': ['###', '#.#', '###', '..#', '###'],
  };
  for (const [ch, pat] of Object.entries(DIGITS)) {
    place('d' + ch, 3, 5, (x, y) => {
      ctx.fillStyle = '#ffffff';
      pat.forEach((row, ry) => {
        for (let rx = 0; rx < 3; rx++) {
          if (row[rx] === '#') ctx.fillRect(x + rx, y + ry, 1, 1);
        }
      });
    });
  }

  // 程序化：树
  place('tree', 32, 42, (ox, oy) => {
    const blobs = [
      { x: 16, y: 13, r: 11 },
      { x: 9, y: 19, r: 8 },
      { x: 23, y: 19, r: 8 },
      { x: 16, y: 23, r: 9 },
    ];
    const inBlob = (x: number, y: number) =>
      y < 36 && blobs.some((b) => (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y) <= b.r * b.r);
    const inTrunk = (x: number, y: number) => x >= 13 && x <= 19 && y >= 26 && y <= 41;
    const solid = (x: number, y: number) => inBlob(x, y) || inTrunk(x, y);
    ctx.fillStyle = '#2f4a2a';
    for (let y = 0; y < 42; y++) {
      for (let x = 0; x < 32; x++) {
        if (solid(x, y)) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
    for (let y = 0; y < 42; y++) {
      for (let x = 0; x < 32; x++) {
        if (!solid(x, y)) continue;
        let color: string;
        if (inTrunk(x, y) && !inBlob(x, y)) {
          color = x <= 14 ? '#b07d4f' : '#8d5f37';
        } else if (inBlob(x, y)) {
          const t = (x + y * 0.6) / 40;
          color = t < 0.45 ? '#8ed36b' : t < 0.75 ? '#6fb94a' : '#4e9239';
          if ((x * 7 + y * 13) % 23 === 0) color = '#a6e07f';
          if ((x * 5 + y * 11) % 29 === 0) color = '#3f7a2e';
        } else {
          continue;
        }
        ctx.fillStyle = color;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  });

  // 程序化：区域装饰与季节氛围
  const ellipse = (ctx2: CanvasRenderingContext2D, ox: number, oy: number, cx: number, cy: number, rx: number, ry: number, fill: string, stroke?: string) => {
    ctx2.beginPath();
    ctx2.ellipse(ox + cx, oy + cy, rx, ry, 0, 0, Math.PI * 2);
    ctx2.fillStyle = fill;
    ctx2.fill();
    if (stroke) {
      ctx2.lineWidth = 1;
      ctx2.strokeStyle = stroke;
      ctx2.stroke();
    }
  };
  place('pond', 38, 24, (ox, oy) => {
    ellipse(ctx, ox, oy, 19, 12, 18, 9, '#3a2a2e');
    ellipse(ctx, ox, oy, 19, 12, 17, 8, '#5fb8e8');
    ellipse(ctx, ox, oy, 19, 13, 14, 5.5, '#8fd3f4');
    ctx.fillStyle = '#bfe6ff';
    ctx.fillRect(ox + 10, oy + 9, 6, 1);
    ctx.fillRect(ox + 24, oy + 14, 5, 1);
    ellipse(ctx, ox, oy, 12, 12, 2.5, 1.6, '#6fb94a', '#2f4a2a');
    ellipse(ctx, ox, oy, 27, 10, 2.3, 1.5, '#6fb94a', '#2f4a2a');
    ctx.fillStyle = '#f26d9c';
    ctx.fillRect(ox + 12, oy + 10, 1, 1);
  });
  place('lilypad', 10, 7, (ox, oy) => { ellipse(ctx, ox, oy, 5, 3.5, 4, 2.5, '#4e9239', '#2f4a2a'); ellipse(ctx, ox, oy, 5, 3, 3.2, 1.9, '#8fd36b'); });
  place('snowpile', 18, 11, (ox, oy) => { ellipse(ctx, ox, oy, 9, 6, 7.5, 4.2, '#9fc0cb'); ellipse(ctx, ox, oy, 9, 5, 6.5, 3.4, '#fff6dc'); ctx.fillStyle = '#dff4ff'; ctx.fillRect(ox + 6, oy + 3, 4, 1); });
  place('pumpkinpatch', 16, 11, (ox, oy) => {
    ellipse(ctx, ox, oy, 8, 8, 7, 2.4, '#6b4a2f');
    for (const [px, py, r] of [[5, 6, 3], [11, 7, 3.4], [8, 4.5, 2.4]] as [number, number, number][]) {
      ellipse(ctx, ox, oy, px, py, r, r * 0.85, '#3a2a2e');
      ellipse(ctx, ox, oy, px, py, r - 0.7, r * 0.85 - 0.7, '#e4572e');
      ctx.fillStyle = '#ff9a4a';
      ctx.fillRect(ox + Math.floor(px - 1), oy + Math.floor(py - 1), 1, 1);
      ctx.fillStyle = '#4e9239';
      ctx.fillRect(ox + Math.floor(px), oy + Math.floor(py - r - 0.5), 1, 1);
    }
  });
  place('moonflower', 10, 11, (ox, oy) => {
    ctx.fillStyle = '#6fb94a';
    ctx.fillRect(ox + 4, oy + 6, 2, 5);
    ellipse(ctx, ox, oy, 5, 4, 4.2, 3.6, '#3a2a2e');
    ellipse(ctx, ox, oy, 5, 4, 3.3, 2.8, '#cfe0ff');
    ellipse(ctx, ox, oy, 5, 4, 2, 1.6, '#b9a6ff');
    ctx.fillStyle = '#ffe58a';
    ctx.fillRect(ox + 4, oy + 3, 2, 2);
  });
  place('flowerbed', 16, 8, (ox, oy) => {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(ox, oy + 5, 16, 3);
    ctx.fillStyle = '#8d5f37';
    ctx.fillRect(ox + 1, oy + 6, 14, 1);
    for (const [px, c] of [[2, '#f26d9c'], [5, '#ffe58a'], [8, '#fff6dc'], [11, '#f26d9c'], [14, '#ffe58a']] as [number, string][]) {
      ctx.fillStyle = '#4e9239';
      ctx.fillRect(ox + px, oy + 4, 1, 2);
      ctx.fillStyle = c;
      ctx.fillRect(ox + px - 1, oy + 3, 3, 2);
    }
  });
  place('petal', 4, 4, (ox, oy) => { ctx.fillStyle = '#f7a8c4'; ctx.fillRect(ox, oy + 1, 3, 2); ctx.fillRect(ox + 1, oy, 1, 1); ctx.fillStyle = '#fff6dc'; ctx.fillRect(ox + 1, oy + 1, 1, 1); });
  place('leaf', 5, 4, (ox, oy) => { ctx.fillStyle = '#e8a13a'; ctx.fillRect(ox + 1, oy, 3, 3); ctx.fillStyle = '#d9822b'; ctx.fillRect(ox, oy + 1, 2, 2); });
  place('flake', 3, 3, (ox, oy) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(ox, oy + 1, 3, 1); ctx.fillRect(ox + 1, oy, 1, 3); });
  place('firefly', 4, 4, (ox, oy) => { ctx.fillStyle = 'rgba(255,236,150,0.35)'; ctx.fillRect(ox, oy, 4, 4); ctx.fillStyle = '#fff3a8'; ctx.fillRect(ox + 1, oy + 1, 2, 2); });

  // AI 生成资产（覆盖/新增帧）
  const overridden: Record<string, boolean> = {};
  for (const [frameName, img] of Object.entries(overrides)) {
    if (!img || !img.width || !img.height) continue;
    place(frameName, img.width, img.height, (ox, oy) => {
      ctx.drawImage(img as unknown as CanvasImageSource, ox, oy);
    });
    overridden[frameName] = true;
  }

  return { canvas, frames, overridden, width: size, height: size };
}

/** 草地可平铺贴图（64×64，最近邻），支持四季主题 */
export type GrassTheme = 'spring' | 'summer' | 'autumn' | 'winter' | 'moon';

const GRASS_PALETTES: Record<
  GrassTheme,
  { base: string; dark: string; light: string; blade: string; fleck: [string, string] }
> = {
  spring: { base: '#74bf4d', dark: '#69b043', light: '#82cc5a', blade: '#5fa63c', fleck: ['#ffe58a', '#fff6dc'] },
  summer: { base: '#5bb87a', dark: '#4fa96d', light: '#6fcc8e', blade: '#429a62', fleck: ['#a6e6ff', '#fff6dc'] },
  autumn: { base: '#b0b54a', dark: '#a2a63f', light: '#c6c95c', blade: '#8e9432', fleck: ['#ff9a4a', '#e4572e'] },
  winter: { base: '#a9cdbf', dark: '#9cc0b2', light: '#bfe0d3', blade: '#8bb2a3', fleck: ['#ffffff', '#dff4ff'] },
  moon: { base: '#3d6b7a', dark: '#35606f', light: '#4a7d8c', blade: '#2c5463', fleck: ['#cfe8ff', '#f3e3ff'] },
};

export function makeGrassCanvas(theme: GrassTheme = 'spring'): HTMLCanvasElement {
  const pal = GRASS_PALETTES[theme] ?? GRASS_PALETTES.spring;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 64, 64);
  let seed = 20240607;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 140; i++) {
    const x = Math.floor(rnd() * 64);
    const y = Math.floor(rnd() * 64);
    const t = rnd();
    if (t < 0.45) {
      ctx.fillStyle = pal.dark;
      ctx.fillRect(x, y, 1, 1);
    } else if (t < 0.8) {
      ctx.fillStyle = pal.light;
      ctx.fillRect(x, y, 1, 1);
    } else {
      ctx.fillStyle = pal.blade;
      ctx.fillRect(x, y, 2, 1);
      ctx.fillRect(x + 1, (y + 63) % 64, 1, 1);
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(rnd() * 60) + 2;
    const y = Math.floor(rnd() * 60) + 2;
    ctx.fillStyle = pal.fleck[i % 2];
    ctx.fillRect(x, y, 1, 1);
    ctx.fillStyle = pal.fleck[(i + 1) % 2];
    ctx.fillRect(x, y + 1, 1, 1);
  }
  return c;
}
