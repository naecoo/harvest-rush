# 音频系统与免费工具链（Audio）

> 与美术一致：**零新增费用、全流程本机生成、素材可商用**。BGM 由本地 ACE-Step 1.5（MIT）生成；音效与环境音由 `scripts/gen-audio.mjs` 纯 Node DSP 合成（自生成 CC0）；运行时由 WebAudio 文件后端播放，文件缺失/未加载时自动回退程序化合成。

## 1. 工具选型

| 用途 | 工具 | 授权 / 费用 | 说明 |
|---|---|---|---|
| **BGM 生成** | **ACE-Step 1.5**（本地 Apple Silicon MLX，`acestep-v15-turbo`） | 代码 MIT / 输出可商用；免费本地 | 本机可直接跑 2B turbo + 0.6/1.7B LM（M3 Pro 13.3GB 可用）；模型自动下载到 `checkpoints/`（约 10GB） |
| 短音效 / 环境音 | `scripts/gen-audio.mjs`（Node DSP：振荡器、滤波噪声、FM、混响、循环折叠） | 自生成，CC0 | 确定性种子，可复现；`public/audio/sfx/*.mp3` 与 `ambience/*.mp3` |
| 兜底 / 8-bit 音效 | jsfxr / Bfxr / cfxr / ChipTone / ZzFX / RetroSFX Lab | CC0/MIT | 可选，用来替换/扩充个别音效 |
| 素材库（备用） | Kenney Audio Packs、Freesound（筛 CC0）、OpenGameArt、Sonniss GDC Bundle、Pixabay/Mixkit | 见各站条款（优先 CC0） | 本项目当前不依赖外部素材 |
| 编辑 / 后期 | **ffmpeg**（`loudnorm` / MP3 编码）、Audacity、SoX | 免费 | `scripts/post-audio.mjs` 用 ffmpeg 做循环折叠 + -16 LUFS + 112kbps |
| 在线 AI（参考） | Suno / Udio / Riffusion / Stable Audio 免费档 | 免费档多为非商用 | 仅试听参考；商用需确认条款 |

## 2. 素材清单

```
public/audio/
├─ manifest.json            # 资产清单 + 变体数量（测试校验用）
├─ bgm/                     # 7 首循环 BGM（每首约 80–92s，112kbps MP3，每首约 1.1–1.2MB）
│  ├─ menu.mp3   field.mp3   summer.mp3   autumn.mp3
│  ├─ winter.mp3 moon.mp3    boss.mp3
├─ ambience/                # 5 区域环境音（24s 无缝循环，80kbps MP3）
│  ├─ spring.mp3 summer.mp3 autumn.mp3 winter.mp3 moon.mp3
└─ sfx/                     # 22 类音效共 44 个文件（多随机变体）
   ├─ mallet_1..3  frisbee_1..2  scarecrow_1..2  heartbeat_1  splash_1..3
   ├─ dash_1..2  explode_1..2  pickup_1..3  slash_1..3  shoot_1..3
   ├─ hit_1..3  crit_1..2  enemyDie_1..3  hurt_1..2  bossDie_1
   ├─ levelUp_1  waveStart_1  buy_1  gameOver_1  win_1
   └─ uiMove_1..2  uiClick_1..2   # UI 焦点移动 / 按钮点击
```

- 对应游戏事件：12 武器（木槌/回旋镖/飞刀/辣椒/豌豆枪/水枪/稻草人/网/太阳花/草叉等）与召唤物使用 `mallet/frisbee/scarecrow/slash/shoot/splash/explode`；战斗 `hit/crit/enemyDie/hurt/bossDie`；流程 `pickup/levelUp/waveStart/buy/gameOver/win`；低血量 `heartbeat`；冲刺 `dash`；UI `uiMove`（焦点移动，45ms 节流）/ `uiClick`（按钮点击，40ms 节流，捕获阶段触发避免重绘吞事件）。
- BGM 情绪映射（`Mood`）：`menu`（主菜单）、`field`（春）、`summer`、`autumn`、`winter`、`moon`（月·花房）、`boss`（Boss 波）。
- 环境音映射（`AmbienceId` = `RegionId`）：春鸟鸣微风、夏虫鸣溪流、秋落叶风、冬寒风风铃、月温室夜虫微光。
- 2 首关键情绪：菜单有独立 BGM；Boss 波切换 `boss` 并在下一普通波切回区域 BGM。

## 3. 生成流程（可复现）

### 3.1 音效 + 环境音（Node DSP，秒级）
```bash
npm run audio:gen          # node scripts/gen-audio.mjs（可加 --only sfx|ambience）
```
- 生成 `public/audio/sfx/*.mp3`（44 个）与 `public/audio/ambience/*.mp3`（5 个，24s，首尾折叠无缝循环）
- 更新 `public/audio/manifest.json`（变体表与 `src/platform/audio.ts` 的 `SFX_VARIANTS`、`tests/audio.test.ts` 对齐）

### 3.2 BGM（ACE-Step 1.5，本机）
```bash
# 1) 安装/启动本地 API（一次）
git clone https://github.com/ACE-Music/ACE-Step-1.5.git /tmp/ACE-Step-1.5
cd /tmp/ACE-Step-1.5 && uv sync
./start_api_server_macos.sh          # 或：ACESTEP_LM_BACKEND=mlx uv run acestep-api --host 127.0.0.1 --port 8001

# 2) 按 assets/audio/bgm.json 的 7 条配方批量生成到 assets/audio/raw/<id>.mp3
npm run audio:ace                    # node scripts/gen-bgm-ace.mjs [--only menu,field] [--force]

# 3) 小节对齐循环折叠 + 响度归一 + 112kbps MP3 → public/audio/bgm/
npm run audio:post                   # node scripts/post-audio.mjs
```
- `assets/audio/bgm.json`：每条配方含 `prompt`（风格/乐器/BPM/情绪，instrumental）、`bpm`、`key`、`duration`、`seed`，可修改后重生成。
- 后期逻辑：按 BPM 计算整数小节长度作为循环长度，末尾 3s 用等功率交叉折叠进开头；`ffmpeg loudnorm I=-16 LUFS`；编码 112kbps MP3。
- 生成原始文件在 `assets/audio/raw/`（gitignore，约 1–2MB/首）；最终文件入库 `public/audio/bgm/`。

## 4. 运行时架构

```
src/core/audio.ts        GameAudio 接口 + Mood/AmbienceId/SfxName + 音量档位映射
src/core/audioSynth.ts   程序化合成兜底（synthSfx：文件未就绪/失败时保证有声音）
src/platform/audio.ts    WebAudioBackend（createAudioBackend 单例工厂）
```

**WebAudioBackend 行为**
- **总线**：`master → destination`；`musicBus → musicDuck → master`（`musicDuck` 暂停时压到 0.4）；`sfxBus → master`；环境音经 `0.5` 增益汇入 `musicBus`（共享音乐音量档）。
- **三路音量**：`master` / `music` / `sfx` 各自 0~3 档（关 / 低 / 中 / 高），映射 `VOLUME_GAIN = [0, 0.32, 0.62, 0.95]`；音量变化用 `setTargetAtTime` 平滑。
- **BGM**：`startMusic(mood)` 同情绪不重启；切歌用 token 防竞态 + 旧曲 0.5s 淡出、新曲 0.7s 淡入；循环用 `AudioBufferSourceNode.loop`；`stopMusic()` 同时停止 BGM 与环境音。
- **环境音**：`setAmbience(region|null)`，与 BGM 独立交叉淡入淡出（0.6s 淡出 / 0.9s 淡入至 0.5）。
- **音效**：解锁后预加载全部 SFX 到 `decodeCache/AudioBuffer`；播放时随机变体 + `playbackRate 0.96~1.04`；每事件节流（`SFX_THROTTLE`）；并发上限 `MAX_VOICES = 24`；切换至程序化 `synthSfx` 兜底。
- **解锁**：首次 `pointerdown/keydown` 调用 `unlock()`；菜单在构造期记录 `wantedMood='menu'`，解锁后自动播放菜单 BGM；`startRun` 会再次 `unlock()`。
- **暂停**：`setPaused(true/false)` 压低音乐/环境音（`musicDuck` 0.4 / 1.0），不影响 UI 音效；`finish()` 调 `stopMusic()`。
- **Boss 阶段叠加层**：`setBossPhase(0..3)`；Boss BGM（144 BPM，52 小节=86.67s）播放时以 `bgmEpoch` 对齐 16 分音符调度器（40ms 定时，提前 0.18s 排程，卡顿 >0.25s 自动重对齐），经 `out(0.75) → musicBus` 汇入音乐总线（受音乐音量/暂停压低控制）：阶段 2 起鼓组（每拍底鼓、2/4 拍军鼓、八分踩镲，增益渐入 0.55）+ **低音贝斯线**（D 小调 `D2 D2 F2 D2 C2 C2 F2 G2` 四分音符，三角波+低八度正弦，增益 0.36），阶段 3 再叠加**高频弦乐**（D 小调十六分分解和弦 `D5 F5 A5 C6 D6 C6 A5 F5`，双振荡器微失谐 + 3.6kHz 低通，增益 0.5）、贝斯高八度点缀 + 每小节高频镲片 + 十六分高八度弦乐泛音；`setBossPhase` 阶段跃迁时额外播放**上滑锯齿 + 高音钟声 riser**（0.46s+钟声 0.6s，直接入 musicBus）；`stopMusic()`/切歌淡出并清理定时器与节点。
- **UI 音效**：`Ui` 在捕获阶段监听按钮点击 → `uiClick`；`focusin` 到按钮且（手柄连接 `body.gamepad-on` 或 `:focus-visible`）→ `uiMove`；避免重绘吞掉点击事件。
- **小游戏扩展**：实现同一 `GameAudio` 接口（如 `InnerAudioContext` / `wx.createWebAudioContext`）替换 `createAudioBackend()` 即可；文件命名与 `SFX_VARIANTS` 可复用。

## 5. 设置与兼容

- 设置项（`SettingsState`）：`master / music / sfx`（0~3 档循环切换：关→低→中→高→关）+ `shake` + `particles`。
- 旧存档兼容（`parseSettings`）：旧 `{volume:0..2, sound:boolean, music:boolean}` → `master=volume+1`、`sfx=sound?2:0`、`music=music?2:0`；损坏 JSON 回退默认。
- HUD 右侧 ♪ 按钮（M 键）：一键静音/恢复音效通道（`toggleSound` 记住最近一次非零档位）。
- 设置面板五行为：主音量、音乐、音效、震屏、粒子。

## 6. 体积与授权

- 音频体积：SFX 44 个约 0.3MB；环境音 5 个约 1.2MB；BGM 7 首约 8MB；`public/audio/` 合计约 9.5MB（BGM 懒加载，首次进入对应情绪时 fetch + decode；`public/audio/` 不进 JS bundle）。在 GDD 首包 ≤15MB 预算内。
- 授权：BGM 由 ACE-Step 1.5 生成（模型/代码 MIT，输出可商用）；环境音与 SFX 为本仓库脚本自生成，CC0；无第三方录音/音乐采样。`tests/audio.test.ts` 校验清单、文件存在与非空。
