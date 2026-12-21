# AI 游戏开发工作流调研（2026-12）

> 目的：为《丰收大作战》的「全流程 AI」资产与开发流程选型提供参考。所有信息来自公开网页/文档，标注了来源链接，实施前请复核各服务最新条款与价格。

---

## 一、结论先行

目前行业里比较成熟、可复用的 AI 游戏开发工作流可以概括为三层：

1. **资产流水线（Art / Audio Pipeline）**：不是"一句 prompt 出成品"，而是 **规格（spec）→ 生成（generate）→ 规范化（conform）→ 入库（manifest）→ 引擎内验收（review in engine）** 的脚本化流水线；一致性（consistency）与版权溯源（provenance）是两个核心难题。
2. **像素艺术专用 AI 工具**：**Retro Diffusion** 与 **PixelLab** 已经专门解决"真像素网格、有限调色板、透明底、多方向、动画帧/精灵表、瓦片集"这些通用图像模型做不好的事；Retro Diffusion 还提供 **MCP Server（41 个工具）+ REST API**，可直接被 Claude Code / Codex / Cursor 等 agent 调用。
3. **Agentic 开发循环**：Spec 先于代码；每个迭代以"可 pass/fail 的检查 + 实际打开看过的截图 + 一次 commit"结束；连续性靠文件（spec / progress / manifest）而不是对话记忆；人类时间花在设计、试玩与手感上，代码与资产生成交给 agent。

---

## 二、九步资产流水线（行业参考框架）

来源：*AI Game Art Pipeline Playbook*（Playbook MCP Games，2025）

1. **写美术契约（Art Contract）**：风格圣经 + 技术规格，全部写成**可测试的数字**（尺寸、调色板数量、描边像素、透明度阈值、方向数、帧数）。
2. **清理工具与账号**：确定每个资产类别只用一种主工具；建立**授权登记表**（商用条款、收入/地域限制、输出标记）。
3. **锚点图（Anchor Images）**：先确定每个资产族的基准图（角色正视图、怪物基准、tile 基准），后续所有生成都以它做参考；即使是全 AI 流程，也需要"锚点"来锁定一致性。
4. **一致性控制**：多参考图 prompt（image-to-image / reference）、结构控制（ControlNet/pose）、或专用风格模型；按资产族选用。
5. **从 Recipe 文件生成**：prompt、参数、种子都写在仓库文件里，而不是每次手输；可复现、可回滚。
6. **Conform（规范化）**：用脚本把原始输出变成引擎规格：像素网格对齐、调色板重映射、alpha 阈值、尺寸裁剪、图集打包；不符合规格的自动列出。
7. **引擎内验收**：在实际游戏画面/尺子下评审（对比 contact sheet + 游戏内截图评分）。
8. **溯源与披露**：每个上线资产有 provenance 日志（工具、模型、日期、prompt 哈希、授权）；对应 Steam AI 披露 / EU AI Act 第 50 条等要求。
9. **度量**：一次通过率、清理耗时、单个被采纳资产成本——判断哪些资产类别 AI 真省时间。

**对我们的启发**：我们的 `ROADMAP.md` 已按阶段推进（spec→实现→截图验证→commit→部署），下一步是把「资产 Recipe + Conform 脚本 + manifest + 溯源」补进仓库，变成可重复运行的 pipeline，而不是一次性生成。

---

## 三、像素艺术专用 AI 工具（重点）

### 1. Retro Diffusion（推荐首选）
来源：https://retrodiffusion.ai/llms.txt ，https://retrodiffusion.ai/mcp ，Replicate 博客（2025-11-19）

- **真正的像素网格**：不是"像素风格"插画，而是网格对齐、受控调色板、透明背景、动画帧与精灵表。
- **模型与价格**（按次付费，商用允许）：
  - RD Lite：约 $0.05/张，12px–512px 任意比例，约 6 秒
  - RD Core：约 $0.10/张，15–20 秒，最多 9 张参考图，最适合 img2img 与清晰小精灵
  - RD Pro：约 $0.18/张，最高细节
  - Retro Craft：$0.03 无缝 16–32px 地形/物品图标，$0.50 绑定骨骼的 3D 小怪
  - 充值 $5 起，余额不过期；也有 $10/$25/$60 月订阅
- **动画**：API/MCP 支持由 start frame 生成行走/待机/跳跃/攻击/自定义动作，**8 方向旋转**，输出 GIF 或 sprite sheet。
- **Tileset / 场景**：Wang/blob tileset、无缝 tile 变体、场景物件。
- **编辑工具**：inpaint（精确像素还原）、去背、调色板转换、颜色缩减、像素修正、K-centroid 降采样。
- **Pixel Art Fixer**（免费网页工具，也可 API $0.002/次）：把任何通用模型产出的"伪像素图"检测网格并吸附成真像素。
- **MCP Server**：托管远程 Streamable HTTP MCP，41 个 typed tools，OAuth 或 Bearer API key，可直接接入 Claude Code / Codex / Cursor / VS Code，有免费成本预估与像素 QA。
- **Replicate**：`retro-diffusion/rd-fast`、`rd-plus` 等模型也可在 Replicate 调用（同一 token 也能跑音频）。
- **官网**：https://retrodiffusion.ai/

### 2. PixelLab
来源：https://www.pixellab.ai/

- 角色动画（一键动画、**骨骼动画**、文字驱动动画）、**4/8 方向旋转**、等距支持、inpainting、风格一致性生成、场景/贴图/Tileset、UI 元素（按钮、血条）。
- Aseprite 插件集成；以月订阅为主。
- 适合"住在 Aseprite 里、想要骨骼动画与方向切换"的工作流。

### 3. 其他相关
- **SpriteCook**（https://www.spritecook.ai/docs）：Character Prompt → revise → animate → export；sprite sheet / tileset 生成。
- **Buril**（https://buril.ai/docs/ai-features/ai-2d-pixel/）：把 PixelLab（via `pixellab-mcp`）、SpriteCook、Aseprite（via `pixel-mcp`）串成一个 2D 像素流水线。
- **开源路线**（Apatero 2025 指南）：Stable Diffusion 1.5（对 sprite 很友好、比 SDXL 轻）+ 像素 LoRA + ComfyUI 批量生成；免费但需要 GPU 与调参。
- **通用模型**：Gemini 2.5 Flash Image / OpenAI gpt-image-1 适合概念图、UI 插画、立绘；像素资产建议走 Retro Diffusion 或生成后过 Pixel Art Fixer。

---

## 四、像素角色进引擎的案例流水线

来源：takahiro-saeki《AI生成したピクセルキャラクターをGodotへ取り込むパイプライン》（Nocturne Vania 项目）

- **先写"订单"（CharacterIdea）**：id、名称、描述、尺寸、所需方向与动画；而不是每次在生成界面重新输入 prompt。
- **批量队列**：订单进队列 → 生成角色 → 自动续单生成后续动画。
- **保存 jobId 与历史**：`history: { kind: character|animation, characterId, jobId, prompt... }`，浏览器关闭也能追踪外部 job。
- **独立的评审生命周期**：`review → adopted → implemented → rejected`；采用时记录 `assetPath`。
- **manifest 审计**：`generated-assets.json` 记录来源与保存路径；脚本对照真实文件，警告不存在的路径与未追踪资产。
- **命名映射层**：外部动画名（`walking`）与游戏状态名（`run`）解耦，游戏代码只看自己的状态名。
- **核心教训**：不要把"生成、采用、放置、实现"合成一个完成状态；每个阶段有 id 与状态，才能知道卡在哪。

**对我们的映射**：我们已有 `src/render/atlas.ts` 帧表 + `game.ts` 动画渲染，可加 `assets/raw/`（原图）→ `assets/conformed/`（像素化/切帧后）→ `assets/generated-assets.json`（manifest）→ `src/render/atlas.ts` 读取 PNG+JSON；状态字段 `review/adopted/implemented`；游戏内动画状态名单独维护。

---

## 五、Agentic 游戏开发循环（编码侧）

来源：
- AlterLab GameForge `game-vibe-code` skill：https://github.com/alterlab-ieu/alterlab_gameforge/blob/main/skills/workflows/game-vibe-code/SKILL.md
- Donchitos/Claude-Code-Game-Studios：https://github.com/Donchitos/Claude-Code-Game-Studios/blob/main/docs/WORKFLOW-GUIDE.md
- amramos/game-ai-sdlc：https://github.com/amramos/game-ai-sdlc
- MrPhil《Agentic Game Development》/《How I Use Claude Like a Junior Dev》：https://www.mrphilgames.com/newsletter/agentic-game-development

要点：
1. **Spec before code**：先有一页纸规格（hook sentence、核心动词、可 pass/fail 的完成标准），再让 agent 动手。
2. **一个迭代只做一个功能**，每次以一个**返回 pass/fail 的检查**结束；"看起来完成了"不算完成；证据包括命令输出 + **真的打开看过的截图** + state JSON。
3. **每次绿灯就 commit**；回归就回滚，不要用补丁盖住。
4. **第一个小时就要可玩**，且构建永远保持可玩。
5. **连续性写在文件里**：`vibe-spec.md`、`CLAUDE.md`、`progress.md`、迭代日志；避免"vibe debt"（没有结构理由、会话无法安全修改的代码）。
6. **规则靠代码与 CI 执行**（hooks、CI、测试），不要靠记忆。
7. **7 阶段门禁**（Concept → Systems Design → Technical Setup → Pre-Production → Production → Polish → Release）与多角色 agent/skill/slash command 体系（Claude Code Game Studios）。
8. **客户端不放密钥/可信数据**；每个依赖与资产记录来源与授权。
9. **人的时间花在设计、试玩、手感**；代码交给 agent。

**对照我们现状**：GDD → 分阶段 Sprint → tsc/build → Playwright/agent-browser 截图验证 → git commit → GitHub Pages 部署，已经与这套流程高度一致；可补的是 `progress.md` / ADR / manifest / 自动化测试。

---

## 六、AI 音频工作流

来源：
- 《Building an AI Audio Pipeline for Indie Games》（DEV 2026-12-19）：https://dev.to/czmilo/building-an-ai-audio-pipeline-for-indie-games-npc-dialogue-ambient-sound-and-combat-effects-o7o
- 《AI sound effects and music for games》（BrowserGaming 2026-12-05）：https://browsergaming.com/guides/ai-sound-effects-music-for-games/
- 《Game Music and Sound With AI: A Practical 2026 Guide》：https://oryn.dev/blog/ai-game-music-and-sound
- `@genai-gametools/audio-mcp`：https://github.com/alexmeckes/audiomcp
- 中文实践：PlumePHP《独立开发者 AI 工具链实战》：https://plumephp.com/indie-game-ai-tools-workflow-2025/

流程要点：
1. **先列音频清单**：按场景/事件列 BGM、环境音、UI 音、战斗音效（长度、是否循环、响度目标）。
2. **BGM**：Suno（**商用权仅限付费 Pro/Premier 计划且计划额度内**；2026-10 起有 Suno MCP beta）、Stable Audio 2/3、MusicGen（Replicate/本地）；prompt 写明风格、乐器、BPM、调性、是否纯器乐、时长。
3. **SFX**：ElevenLabs Sound Effects、Stable Audio、AudioGen、Sonilo；或代码/合成器（jsfxr）补短音。
4. **后处理不可省**：
   - 裁剪音效前导静音（100–300ms 的静音会让按键反馈变迟钝），在零交叉点裁剪
   - 按总线用 `ffmpeg loudnorm` 标准化（人声/SFX/环境/音乐分档）
   - **无缝循环**：生成音乐常带 intro/outro，直接循环会听到断点；用 stem、交叉淡化 loop 尾、或用代码做双轨交叉淡入淡出
   - 多 cue 切片（slice）与 Audio Sprite
5. **AI 音频 MCP**：`audio-mcp` 提供统一 MCP 入口，生成 + 记录文件 + 常用后处理，适合 agent 流程。
6. **案例证据**：浏览器小游戏里已出现 Suno（如 Turbo Tails）、Stable Audio 3 Medium 与 Sonilo v1.1（Siege）、ElevenLabs 等真实署名；学术研究（C&C '26）指出从业者主要把生成式音频用于早期概念与快速原型/临时占位，最终是否采用取决于质量与授权。

---

## 七、给《丰收大作战》的落地建议（全 AI 方案）

### 推荐工具组合
| 资产类 | 主工具 | 备选 | 估计成本 |
|---|---|---|---|
| 角色/怪物/图标/图集/动画 | **Retro Diffusion**（RD Core / RD Lite，API 或 MCP；动画/8 方向/瓦片） | PixelLab（骨骼动画、Aseprite）、SD1.5+ComfyUI | 60–100 张 ≈ $5–15；动画帧另算 |
| 场景 tile / 四季主题 | Retro Diffusion Tileset/无缝 tile；或程序化调色板（现状） | SpriteCook、Tiled 校验 | $1–5 |
| UI 插画/Logo/结算图 | Gemini 2.5 Flash Image / gpt-image-1 → Pixel Art Fixer | 通用图像模型 + 脚本量化 | $1–5 |
| BGM（7 首） | Suno Pro（$10/月，商用需付费计划）或 Stable Audio（Replicate/fal） | MusicGen 本地 | $10–30 |
| SFX（~30 个） | ElevenLabs SFX / Stable Audio / jsfxr（代码合成兜底） | — | $2–10 |
| 字体 | Fusion Pixel（已完成，OFL） | — | 免费 |
| 后处理脚本 | 本地 Node/Python + ffmpeg + 项目自带 conform 脚本 | — | 免费 |

### 仓库改造（待实现）
```
assets/
├─ raw/                 # AI 原始输出（按资产族分目录）
├─ conformed/           # 像素化/切帧/去背后的资产
├─ audio/               # BGM/音效 + audio-manifest.json
├─ recipes/             # 每个资产族的生成配方（模型、prompt、参数、参考图、种子）
├─ generated-assets.json# manifest：id / source / model / promptHash / license / status
└─ CREDITS.md           # 授权与生成记录（审核用）
scripts/
├─ gen-art.mjs          # 调 Retro Diffusion API（或 MCP）批量生成 → raw/
├─ conform-art.mjs      # 像素网格对齐/调色板量化/去背/描边/切帧/拼图集 → conformed/
├─ gen-audio.mjs        # 调 Suno/Stable Audio/ElevenLabs → audio/ + ffmpeg 后处理
├─ conform-audio.mjs    # trim / loudnorm / loop crossfade / audio sprite
└─ contact-sheet.mjs    # 生成对比图供评审
```
代码侧：
- `atlas` 支持加载 `assets/conformed/atlas.png + atlas.json`（与程序化特效帧合并）
- 多帧动画播放器（帧标签：idle/walk/attack/hit/death；状态名映射）
- `AudioManager`：预加载 BGM/SFX、淡入淡出、音效池、循环双轨交叉淡化，保留程序化音源作兜底

### 执行顺序
1. 先做 `recipes/` + `conform-art.mjs` + `manifest` + 评审 contact sheet（不依赖 API Key 就能搭好骨架，用现有程序化图做测试输入）
2. 申请 Retro Diffusion 免费额度（无需绑卡，$0.50 额度）→ 生成角色/怪物锚点图 → 评审 → 批量生成动作帧
3. 接入 atlas 加载器与多帧动画；游戏内截图验收
4. 音频：Suno Pro / Stable Audio 生成 7 首 BGM + ElevenLabs 生成 ~30 个 SFX → ffmpeg 处理 → AudioManager 接入
5. 记录授权与 provenance，更新 `ROADMAP.md` 与 README

---

## 八、风险与注意事项
- **风格漂移**：不同批次生成不一致——用锚点图 + 多参考图 + 固定种子 + 统一调色板（我们的暖色田园 48 色）。
- **伪像素**：通用图像模型容易出"假像素"——用 Retro Diffusion 原生像素模型，或生成后过 Pixel Art Fixer / 自研量化脚本。
- **AI 音乐循环**：生成曲目是歌曲结构，不适合直接循环——需要交叉淡化/裁剪/双轨循环；SFX 需裁前导静音。
- **授权与合规**：确认各服务商用条款（Suno 仅付费计划有商用权）、保留生成记录；国内小游戏版号/审核需提供素材版权说明与人工创作证据链（记录我们的锚点选择、脚本规范化、二次编辑等人类/agent 贡献）。
- **成本控制**：按"被采纳资产成本"记账；Retro Diffusion 按张计费（$0.03–0.18），免费额度先验证风格再批量。
- **不要把生成/采用/实现混成一个状态**：用 manifest 生命周期与 QA 自动化，避免"看起来完成"。

---

## 九、主要来源清单
1. AI Game Art Pipeline Playbook — https://games.playbookmcp.com/books/ai-game-art-pipeline-playbook/
2. Retro Diffusion（llms.txt / API / MCP）— https://retrodiffusion.ai/llms.txt ，https://retrodiffusion.ai/mcp
3. Retro Diffusion on Replicate — https://replicate.com/blog/retro-diffusions-pixel-art-models-are-now-on-replicate
4. PixelLab — https://www.pixellab.ai/
5. SpriteCook Docs — https://www.spritecook.ai/docs
6. Buril AI 2D & pixel art — https://buril.ai/docs/ai-features/ai-2d-pixel/
7. Apatero《Open Source AI Sprite Generation Guide 2025》— https://apatero.com/blog/open-source-sprite-generation-ai-complete-guide-2025
8. takahiro-saeki《AI生成ピクセルキャラクターをGodotへ取り込むパイプライン》— https://github.com/takahiro-saeki/articles/blob/main/articles/ai-pixel-character-godot-pipeline.md
9. AlterLab GameForge `game-vibe-code` — https://github.com/alterlab-ieu/alterlab_gameforge/blob/main/skills/workflows/game-vibe-code/SKILL.md
10. Claude Code Game Studios Workflow Guide — https://github.com/Donchitos/Claude-Code-Game-Studios/blob/main/docs/WORKFLOW-GUIDE.md
11. amramos/game-ai-sdlc — https://github.com/amramos/game-ai-sdlc
12. MrPhil《Agentic Game Development》— https://www.mrphilgames.com/newsletter/agentic-game-development
13. DEV《Building an AI Audio Pipeline for Indie Games》— https://dev.to/czmilo/building-an-ai-audio-pipeline-for-indie-games-npc-dialogue-ambient-sound-and-combat-effects-o7o
14. BrowserGaming《AI sound effects and music for games》— https://browsergaming.com/guides/ai-sound-effects-music-for-games/
15. Oryn《Game Music and Sound With AI: A Practical 2026 Guide》— https://oryn.dev/blog/ai-game-music-and-sound
16. `@genai-gametools/audio-mcp` — https://github.com/alexmeckes/audiomcp
17. PlumePHP《独立开发者 AI 工具链实战》— https://plumephp.com/indie-game-ai-tools-workflow-2025/
18. Survey on Generative AI-driven 2D Game Graphic Asset Production (2025) — https://doi.org/10.29056/jncist.2025.11.10
19. Generative AI in Game Sound Design (C&C '26) — https://dl.acm.org/doi/10.1145/3803784.3816821

*注：价格为检索时公开页面信息，均需以服务商最新条款为准；引用内容为公开资料摘要，实施前请逐项核对授权。*
