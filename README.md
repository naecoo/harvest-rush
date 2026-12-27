# 丰收大作战 · Harvest Rush

明亮治愈像素风的俯视角波次生存 Roguelike（《土豆兄弟》玩法内核 + 《星露谷物语》式暖色美术），运行在浏览器中，基于自研**原生 WebGL2 渲染层**（零引擎依赖，JS gzip ≈25KB，可移植到小游戏）。

**设计文档**：[`GDD.md`](./GDD.md)　**演进路线**：[`ROADMAP.md`](./ROADMAP.md)　**AI 工作流调研**：[`docs/AI_WORKFLOW_RESEARCH.md`](./docs/AI_WORKFLOW_RESEARCH.md)

---

**在线试玩**：https://naecoo.github.io/harvest-rush/

## 快速开始

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # 产物输出到 dist/
npm run preview  # 预览构建产物
```

## 操作

| 操作 | 按键 |
|---|---|
| 移动 | `W A S D` / 方向键 |
| 冲刺（短暂无敌） | `Space` / `Shift` |
| 攻击 | 自动瞄准最近的敌人，无需按键 |
| 暂停 / 查看属性 | `Esc` / `P`，或点击右上角 `II` |
| 静音 | `M`，或点击右上角 `♪` |
| 鼠标（单手可玩） | **按住左键**朝光标方向持续移动，松开停止；**右键**冲刺（朝光标/当前朝向）；左右键同时按也有效（按住右键时仍可按下左键移动） |
| 手柄（自动检测） | 左摇杆/十字键移动；A/南 确认（菜单）/冲刺（游戏）；X/西 或 RT 冲刺；B/东 返回；Start 暂停 |
| 输入设备切换 | 自动互斥：同一时间只认最后使用的设备（键盘/鼠标/手柄/触屏），切换设备即接管，不会混在一起 |
| 升级三选一 | 鼠标点击 或 `1` / `2` / `3` |
| 商店 | 鼠标点击购买、刷新、进入下一波 |

## 当前 MVP 内容

- **单局 20 波**：波次 22s → 35s（Boss 波 45/50s），**每两波进入一次商店**（2/4/6/8/10/12/14/16/18 波后），第 5 / 15 波精英
- **12 件武器**：镰刀、弹弓、蜂巢（蜜蜂俯冲蜇刺附近敌人）、回旋飞盘、辣椒炸弹、水壶、南瓜锤、稻草人、草叉（直线穿透 2 敌）、豌豆枪（三连速射）、捕虫网（大范围缠绕减速）、太阳花（环形花瓣弹幕），均可升至 Lv.4
- **30 种道具/天赋**：草帽、蜂蜜罐、剪刀、南瓜灯、蜂蜜刷、小推车、铁皮桶、望远镜、幸运硬币、肥料袋、荆棘藤、蒲公英、蜂后、火焰油、洒水器、雨云、堆肥、雨靴、农夫斗笠、铜护符、蜂蜡、蜂蜜酒、火把、雨滴瓶、喷嘴、四叶草、幸运星、稻草护腕、露珠、丰收号角（双属性/机制组合）
  - 已重做数值：**不存在严格上位替代**（如雨滴瓶改为「湿润敌人受到伤害 +15%」、喷嘴改为「命中 20% 概率湿润」、火把/蜂蜜刷/护腕等均为取舍组合；堆肥有移速代价）；**升级三选一按流派去重**，同一流派最多出现一项
  - 新增湿润体系：喷嘴命中概率湿润、雨滴瓶对湿润目标增伤，与洒水器/水壶/捕虫网/火焰油/雨云形成蒸发联动
- **5 种小怪 + 2 个 Boss**：蜗牛、蚜虫、瓢虫、麻雀（瞄准预警后射击）、刺猬（三向散射预警）；**田鼠大王**（蓄力冲刺 + 召唤，三阶段逐渐狂暴）与 **乌鸦领主**（扇形弹幕 + 俯冲 + 召唤麻雀，同样三阶段）；带敌群分离避免完全重叠
- **玩法模式**：普通（20 波）/ 枯萎季（敌人 HP×1.3、速度×1.1、伤害×1.25，收成 +20%，徽章 ×1.25）/ 无尽（通关后继续挑战）/ 短局（8 波含 Boss）/ 每日挑战（固定种子、商店与天赋确定性、记录今日最佳波次）
- **四季区域**：随波次切换 春·菜园 / 夏·溪畔 / 秋·果园 / 冬·温室 草地主题与区域横幅，BGM 同步切换情绪（田园 / 夏 / 秋 / 冬 / Boss）
- **图鉴**：记录已发现的武器 / 道具 / 敌人（共 8 / 16 / 7），主菜单进入查看
- **4 名角色（专属起始武器 + 专属冲刺技）**：
  - **阿禾**（默认）：**镰刀** ·「**回旋收割**」— 冲刺范围斩击，每命中回复 1 生命（至多 3）
  - **老田**（默认）：**南瓜锤** ·「**蛮牛冲撞**」— 冲刺撞击路径上的敌人，造成伤害与大幅击退（+震屏/顿帧）
  - **小蜜**（30 徽章）：**蜂巢** ·「**蜂群突袭**」— 冲刺向最近至多 5 个敌人齐射蜂刺，伤害随蜂群成长
  - **稻草**（80 徽章）：**草叉** ·「**稻草替身**」— 冲刺原地留下持续脉冲的稻草替身，并延长无敌帧
  - 冲刺条与触屏冲刺按钮会显示当前角色技能名；角色卡与操作说明页同步展示；数值仅作轻微风格修正，不再靠数值区分
- **手柄支持（自动检测）**：`Gamepad API` 轮询；左摇杆/十字键移动、A 冲刺/确认、X/RT 冲刺、B 返回、Start 暂停；弹窗内十字键/左摇杆按几何方向移动焦点、A 触发当前按钮、B 返回；连接后菜单显示「手柄已连接」；**当前焦点高亮**：整卡/整行高亮 + 按钮双色描边光晕 + 顶部弹跳 `▼` 指示（键盘 `:focus-visible` 同样生效），重绘后保持焦点
- **操作说明页**：主菜单「操作说明」（或按 `H`）列出键鼠 / 手柄 / 触屏操作与玩法目标，手柄可导航并用 A/B 确认返回
- **打磨与无障碍**：创伤式平滑屏幕震动（正弦叠加 + trauma² + 真实帧 dt 衰减，hit-stop 中仍自然回落）；受击闪屏可在设置关闭（仅保留角色微亮）；弹窗内 `Tab`/`Shift+Tab` 焦点陷阱不逃到 HUD；`role=dialog` / safe-area 内边距；竖屏手机显示「请横屏游玩」提示；结算显示模式与种子
- **全设备闭环**：纯键盘（`WASD`/方向键 in-game 移动 + 弹窗内几何移动焦点、`Enter`/空格确认、`Esc`/`P` 暂停返回、`M` 静音、`1/2/3` 快速选升级）、纯鼠标/触屏（点击 + 按住左/右键移动冲刺）、纯手柄（左摇杆移动/导航、十字键、A 确认、B 返回、X/RT 冲刺、Start 暂停）均可独立完成 菜单→战斗→升级/商店→暂停/设置→图鉴/说明→结算重开 全流程；弹窗单行/单列布局下方向键自动退化（单行按 W/S、单列按 A/D 也能切换），键盘按键优先于鼠标活动态（修复鼠标移动后 WASD 失效）
- **元进度**：每局结束按到达波次获得「园丁徽章」，用于永久解锁角色；存档记录最佳波次、通关次数、徽章、解锁、角色与模式
- **设置面板**：主音量 / 音乐 / 音效三路独立（各 关/低/中/高，音效也可 `M` 键静音记忆档位）、震屏、受击闪屏（无障碍，可关闭全屏红闪）、粒子开关，本地持久化（兼容旧版 `volume/sound/music` 存档迁移）
- **UI 图标**：全部 8 把武器 / 16 件道具的 12×12 像素图标（HUD 武器栏、商店卡、升级卡）
- **操作深度**：冲刺（冷却 2.2s、短暂无敌、蓝色残影）、升级三选一、波间商店（购买 / 刷新）、暂停属性面板（含角色与全部属性）
- **触屏支持**：动态虚拟摇杆（按住任意处拖动）+ 冲刺按钮，自动识别触屏设备
- **反馈**：伤害飘字（暴击金色）、击退、受击闪白、顿帧、屏震、受击红屏、波次横幅、攻击预警线、精英金色光环、Boss 阶段切换爆发 + **中央形态 cut-in 立绘**（金穗二/三阶段专属立绘，其他 Boss 用现有立绘帧）
- **音效 & BGM**：**7 首 BGM**（主菜单 + 春/夏/秋/冬/月 + Boss）由本地 **ACE-Step 1.5**（MIT，Apple Silicon MLX）生成并后期循环对齐；**5 区域环境音**（24s 无缝循环）与 **22 类 44 个音效**（多随机变体/随机音高 + UI 焦点/点击）由 `scripts/gen-audio.mjs` Node DSP 合成；WebAudio 文件后端支持交叉淡入淡出、懒加载、暂停压低、**Boss 阶段叠加层**（二阶段鼓组+低音贝斯 / 三阶段高频弦乐+高八度贝斯+小节镲片，144 BPM 同步汇入音乐总线；阶段跃迁上行滑音+钟声 riser），文件缺失时自动回退程序化合成
- **像素美术**：**121 帧 AI 像素资产**由本地 **Draw Things · FLUX.2 [klein] 4B** 生成 → 脚本去背/缩放/调色板量化/描边后接入（`assets/conformed/`）：角色/敌人/Boss 基础与动作帧（含**角色待机/倒地**各 4 帧、**终 Boss 金穗** walk1/walk2/attack/hurt 4 帧 + **狂怒/神临阶段立绘** 2 张、重生成强化冲刺/蜗牛步行姿态）+ 12 武器图标 + 30 道具图标 + 18 张新增图标 + **5 张区域 AI 地标**（花拱门/水车/稻草人田/雪地温室/月夜玻璃花房）；场景草地、四季+月夜主题、区域装饰、**池塘水波/季节漂落物/月夜光柱**、**全屏后处理（Bloom/区域色调/暗角）**为程序化生成
- **UI 重设计**：浅色纸感面板 + 统一圆角/柔和投影 + 绿色/琥珀双主色；DOM 文本改用系统无衬线字体（修复像素字体缩放导致的中文发糊/眼花）；主菜单角色立绘卡、模式胶囊、焦点可见样式、安全区 insets、HUD 脏检查按需更新、事件驱动弹窗聚焦
- **像素字体（已清理）**：DOM UI 使用系统无衬线字体保证中文清晰；原 Fusion Pixel 子集脚本/生成字体文件与 `subset-font` 依赖已移除，不再在每次 build 重写字体产物（源字体许可说明仍保留于 `assets/fonts/`）；伤害飘字仍用自绘 3×5 位图数字

## 技术要点

- **Vite + TypeScript + 原生 WebGL2**（已移除 Three.js 依赖）
- **480×270 逻辑分辨率**：低分辨率渲染后 CSS 最近邻放大，保持像素锐利
- **单 draw call 精灵批处理**（`src/render/spriteBatch.ts`）：WebGL2 实例化数组 + 单 VBO 交错实例数据 + 自定义 GLSL ES 3.00 Shader，逐实例位置/尺寸/UV/翻转/旋转/着色/闪白，按 Y 排序
- **地面平铺**：独立全屏程序绘制平铺草地（REPEAT 纹理），与精灵批处理分离
- **轻量全屏后处理**：场景先渲染到 480×270 FBO，再经单 pass 着色器做 8-tap Bloom + 区域色调/柔和对比 + 暗角 + 月夜动态光柱；FBO 创建失败时自动回退直出
- **图集程序化生成**（`src/render/atlas.ts`）：ASCII 像素图 + Canvas 程序化特效帧（阴影、挥砍弧、光环、粒子）
- **固定 60Hz 逻辑步长** + 渲染插值跟随相机 + 屏幕震动
- **数据驱动**：武器/道具/敌人/波次集中在 `src/game/content.ts`

### 字体处理

- DOM UI 使用系统无衬线字体（`-apple-system / PingFang SC / Noto Sans SC` 等）保证小字号中文清晰；不再打包像素字体。
- 已移除不再使用的 `scripts/build-font.mjs`、`src/assets/fonts/pixel.woff2`、`prebuild`/`fonts` 脚本和 `subset-font` 依赖；`npm run build` 只做 `tsc && vite build`。
- `assets/fonts/` 中保留 Fusion Pixel 源字体与 OFL 1.1 许可文件作为历史记录；游戏内伤害飘字使用自绘 3×5 位图数字，不依赖字体。

### 目录结构

```
src/
├─ main.ts             入口：渲染器、输入、UI、主循环
├─ style.css           像素风 UI（奶油木牌面板）
├─ core/input.ts       键盘 + 触屏虚拟摇杆/冲刺输入
├─ core/audio.ts       GameAudio 接口、情绪/音量档位类型
├─ core/audioSynth.ts  程序化合成兜底
├─ platform/audio.ts   WebAudio 文件后端（BGM/环境音/音效/三路音量）
├─ render/
│  ├─ atlas.ts         色板与精灵图集（程序化）
│  ├─ spriteBatch.ts   WebGL2 实例化精灵批处理
│  └─ renderer.ts      原生 WebGL2 渲染器、相机跟随、震动/缩放冲击
└─ game/
   ├─ content.ts       数值与内容表（武器/道具/敌人/波次）
   ├─ ui.ts            HUD、菜单、商店、升级、结算界面
   └─ game.ts          状态机、战斗、波次、掉落、商店逻辑
```

## AI 美术流水线（本地 Draw Things，零费用）

原图由本机 **Draw Things**（Free，macOS）生成，再由仓库脚本自动像素化为游戏规格资产。

**一次性准备（在 Draw Things App 里操作）**
1. 模型列表下载一个模型（推荐 Apache-2.0 可商用）：**FLUX.2 klein 4B 6-bit** 或 **Z-Image Turbo**（SDXL Turbo 商用需确认 Stability 会员条款）
2. 设置（⌘,）→ **API Server** → 启用 HTTP API（默认端口 `7860`）

**命令**
```bash
npm run art:gen -- --probe           # 检查 Draw Things API 与当前模型
npm run art:gen -- --all             # 按 assets/recipes/art.json 批量出图 → assets/raw/（121 条配方；推荐 --only 分批）
npm run art:gen -- --only char_ahe   # 只出某一张（--force 覆盖已有）
npm run art:conform -- --all         # 去背 → 最近邻缩放 → 调色板量化 → 描边 → assets/conformed/
```

- 当前生成记录：`assets/generated-assets.json`（121 项，含 `assets/recipes/art.json` 配方与 `assets/raw/` 原图；模型 `flux_2_klein_4b_q8p.ckpt`，Apache-2.0）
- 动作帧：`node scripts/gen-art.mjs --force --only <id>_walk1,...` 走 `/sdapi/v1/img2img`（`init` 基准图 + `strength` 0.92–0.96 + steps 8）；`conform-art.mjs` 对同 `group` 的基准帧与动作帧使用**共享缩放比例 + 底部对齐**，避免动作切换时忽大忽小
- 播放逻辑（`src/game/game.ts` 的 `playerFrame(kind, phase)`）：`hurt`（受击 0.28s）> `attack`（武器出手 0.18–0.3s）> `walk`（`walk1`/`walk2` 按 `moveTime*6.5` 交替）> `idle`；AI 角色不再叠加程序化的上下起伏/倾斜/压缩（仅旧程序化精灵保底），阴影按精灵高度对齐脚底
- 游戏内覆盖：`src/render/overrides.ts` 通过 `import.meta.glob('../../assets/conformed/*.png')` 加载并把 `char_ahe→player`、`enemy_*→同名`、`boss_crow→crow`、`icon_*→同名` 注入 `atlas` 帧表；未生成/缺失时自动回退程序化精灵
- 角色外观：阿禾使用 `player`，老田/小蜜/稻草分别使用 `char_laotian` / `char_xiaomi` / `char_daocao`

- 配方：`assets/recipes/art.json`（121 项：4 角色及其动作/待机/倒地/冲刺、5 小怪、3 Boss 及动作与金穗阶段立绘、区域地标、武器/道具图标；统一风格 prompt + 负面词 + 目标像素尺寸）
- 规范化：`scripts/conform-art.mjs`（纯 Node 零依赖：`scripts/png.mjs` + `scripts/palette.mjs`），输出 `assets/conformed/<id>.png`、联系表 `_contact.png`、清单 `assets/generated-assets.json`
- 生成原图 `assets/raw/` 不提交 git；确认后的 `conformed` 与 manifest 入库

## 工程质量

- `npm test`：Node 内置测试运行器（`node --test tests/*.test.ts`，无需额外依赖），**53 项断言**：护甲/暴击/蒸发结算、Boss 阶段阈值、经验/波数/模式/区域/每日种子、加权随机可复现、玩家/敌人动作帧解析（含待机/倒地帧）、手柄映射、PNG 编解码/调色板、存储回退、存档/设置解析与旧版兼容、商店池/三选一/徽章奖励、设备分级、错误环形缓冲、几何焦点导航、性能采样与历史聚合、角色专属冲刺技（4 角色机制/命中范围/回血/替身/蜂刺）、道具无严格上位替代校验、三选一流派去重、湿润增伤/蒸发乘区、创伤式震动衰减/叠加/reset、内容与美术资源完整性校验（含新增角色/Boss立绘/地标资产）
- `npm run e2e`：`scripts/e2e.mjs`（playwright-core + 本机/CI Chrome，零浏览器下载）真实键盘+鼠标闭环：菜单焦点→开局→移动/冲刺→暂停/恢复→设置 Tab 焦点陷阱+闪屏开关→HUD 静音→帮助/图鉴→844×390/390×844 视口；截图存 `test-results/`
- CI（GitHub Actions）：`npm test` → `npm run build` → `npm run e2e` → 部署 Pages
- 解耦：`src/platform/storage.ts` 存储抽象（localStorage → 内存回退）、`src/platform/device.ts` 设备分级（低端机/`prefers-reduced-motion` 默认关闭粒子）、`src/game/rng.ts` / `rules.ts` / `playerAnim.ts` / `enemyAnim.ts` / `meta.ts`（存档+设置解析、旧版 `selected` 兼容、损坏回退）/ `economy.ts`（商店池、刷新价、三选一、徽章公式）/ `types.ts`（类型集中）、`src/core/diagnostics.ts`（未捕获错误环形缓冲 + 致命提示条）、`src/core/focusNav.ts`（弹窗几何焦点导航）、`src/core/metrics.ts`（每 5 秒写 `hr-perf-last` 平均 FPS/最差帧，并把最近 30 个窗口聚合到 `hr-perf-history`：平均 FPS/最差帧/低帧窗口数；仅本地不上传）、`src/core/shake.ts`（创伤式震动）
- 系统分层：`gameRender.ts`（`RenderWorld` + `renderGame` 渲染/HUD）、`decor.ts`（公共与 5 区域装饰生成）、`weapons.ts`（`WeaponContext`：12 武器 / 蜜蜂 / 稻草人）、`enemyAI.ts`（`EnemyAIContext`：全部小怪与 3 个 Boss AI）、`combatSystems.ts`（`CombatContext`：弹道/辣椒爆炸/拾取/粒子与火焰区）、`gameFlow.ts`（`FlowHost`：step 编排、波次开始/结束、商店购买/刷新/三选一、升级流程）；`game.ts` 从 2710 行降到约 1057 行（`viewModels.ts` 抽出属性/图鉴纯视图模型），只保留状态容器与薄包装；`platform/audio.ts` 提供 `GameAudio` 文件后端（BGM 交叉淡入淡出/环境音/音效变体/三路音量/暂停压低/程序化兜底，小游戏可替换实现）
- 音频素材：`public/audio/`（`bgm/` 7 首、`ambience/` 5 首、`sfx/` 44 个 + `manifest.json`）；生成与授权见 [`docs/AUDIO.md`](./docs/AUDIO.md)（ACE-Step 1.5 MIT 本地 BGM + Node DSP 自生成 CC0 音效/环境音；`npm run audio:gen|audio:ace|audio:post`）
- 内容：**5 区域（春/夏/秋/冬/月夜花房）**、**12 武器 / 30 道具**、**8 敌人（含 3 个 Boss：田鼠大王 / 乌鸦领主 / 丰收之神·金穗）**；区域专属装饰（花圃/池塘与睡莲/南瓜地/雪堆/月见花）与季节漂落物（花瓣/绿叶/落叶/雪花/萤火）

## 后续规划

详见 [`ROADMAP.md`](./ROADMAP.md) 与 [`docs/AUDIO.md`](./docs/AUDIO.md)：正式音频已接入（本地 ACE-Step BGM + 合成环境音/音效），后续为小游戏（微信 / 抖音）适配与增长等。
