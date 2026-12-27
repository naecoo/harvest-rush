/**
 * 加载 AI 生成的规范化像素资产（assets/conformed/*.png），并映射到游戏内的帧名。
 * 由 Draw Things (FLUX.2 klein) 出图 → scripts/conform-art.mjs 像素化/量化/描边得到。
 */
const FRAME_MAP: Record<string, string> = {
  char_ahe: 'player',
  enemy_snail: 'snail',
  enemy_aphid: 'aphid',
  enemy_ladybug: 'ladybug',
  enemy_sparrow: 'sparrow',
  enemy_hedgehog: 'hedgehog',
  boss_vole: 'vole',
  boss_crow: 'crow',
  boss_kingsui: 'kingsui',
  boss_kingsui_phase2: 'kingsui_phase2',
  boss_kingsui_phase3: 'kingsui_phase3',
};

/** 把动作帧 id 映射为帧名：enemy_snail_walk1 → snail_walk1；boss_vole_attack → vole_attack */
export function frameNameFor(id: string): string {
  if (FRAME_MAP[id]) return FRAME_MAP[id];
  const m = id.match(/^(?:enemy|boss)_([a-z]+)_(walk1|walk2|attack|hurt)$/);
  if (m) return `${m[1]}_${m[2]}`;
  return id;
}

export async function loadOverrides(): Promise<Record<string, HTMLImageElement>> {
  const modules = import.meta.glob('../../assets/conformed/*.png', {
    eager: true,
    query: '?url',
    import: 'default',
  }) as Record<string, string>;
  const out: Record<string, HTMLImageElement> = {};
  for (const [path, url] of Object.entries(modules)) {
    const file = path.split('/').pop() ?? '';
    if (file.startsWith('_')) continue;
    const id = file.replace(/\.png$/, '');
    const frame = frameNameFor(id);
    try {
      const img = new Image();
      img.src = url;
      if (typeof img.decode === 'function') await img.decode();
      else await new Promise<void>((res, rej) => ((img.onload = () => res()), (img.onerror = () => rej(new Error('load failed')))));
      out[frame] = img;
    } catch (e) {
      console.warn('[overrides] failed to load', id, e);
    }
  }
  return out;
}
