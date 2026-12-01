# 蜀作 · 髹 —— 设计与实现说明书（DESIGN BRIEF）

> 角色分工：**Claude = 美术总监 / 内容负责人 / 验收**；**Codex = 实现**。
> 本文件是唯一的需求来源。视觉、交互、文字有任何不确定，**不要自行发挥**——把问题写进 `docs/CODEX-NOTES.md` 的「待确认」一节，用最保守的实现先占位，继续做其它部分。
> 文字内容全部来自 `dist/assets/js/data/content.js`，**不得改写、不得新增史实**。界面上的按钮文字、提示语等短文案可按本文件给出的写法实现。

---

## 0. 目标一句话

把原来的「六门手艺」网站改成**只讲漆器**的网站：讲清漆的历史、材料、技法，并让学生在电脑上用**写实的 3D 交互**，从选胎开始，完整走一遍**犀皮漆的 11 道工序**（与线下工作室流程板一致），最后带着「工艺单」去线下工作室实操。

交互手感参考 https://allsorts.andrew.rip/ ：写实 PBR 物体、柔和阴影、景深、可直接抓取/抛掷的物理、极简的底部胶囊工具条、暖白纸色背景。**我们借它的手感与克制，不借它的内容。**

---

## 1. 硬性约束

1. **纯静态站点，无构建步骤。** GitHub Pages 从 `gh-pages` 分支根目录发布 `dist/` 的内容。ES Modules + `<script type="importmap">`。
2. **不请求任何外部网络资源**（访问者在中国大陆）。three.js、cannon-es、字体、模型、照片全部在 `dist/assets/` 内。
   - three.js 0.187.0：`dist/assets/vendor/three/build/three.module.js`（它会导入同目录的 `three.core.js`），addons 在 `dist/assets/vendor/three/addons/`。
   - cannon-es 0.20.0：`dist/assets/vendor/cannon/cannon-es.js`。
   - importmap：`{"three": "./assets/vendor/three/build/three.module.js", "three/addons/": "./assets/vendor/three/addons/", "cannon-es": "./assets/vendor/cannon/cannon-es.js"}`
3. 所有路径用相对路径（站点部署在 `/shu-craft-lab/` 子路径下）。
4. **电脑端优先**（1280–1920 宽），手机端可用即可（单列布局，工作室支持触控：单指用工具、双指旋转缩放）。
5. 本机没有全局 Node。用 Codex 应用自带的 Node 运行脚本：
   `& "C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\cua_node\bin\node.exe" scripts/check.mjs`
6. 删除旧站全部文件（`dist/figures/`、`practice*.js`、`cabinet*.js`、`core.js`、`figure-bridge.js`、`lacquer-model.js`、`app.js`、`content.js`（旧）、`site.css`、`showroom.css`、`cabinet.css`、`objects/`、`COLORFIGURES-LICENSE.txt`、旧 `mark.svg`），以及不再适用的旧脚本。旧版本已打 git 标签 `v2-six-crafts`，可随时找回。
7. 在 `lacquer-redesign` 分支上工作，**每完成一个阶段提交一次**（提交信息用英文、写清楚做了什么）。**不要 push。**
8. `scripts/serve.mjs` 补全 MIME：`.jpg .jpeg .woff2 .glb .hdr .mjs`。`scripts/check.mjs` 改为检查新结构：所有 JS 能被解析（`node --check` 不适用于 ESM 浏览器代码时，用 `new Function` 之外的方式——推荐 `import('node:vm')` 的 `SourceTextModule` 或简单地用 acorn 不可用时退化为「读取文件 + 校验 import 路径都存在」）、HTML/JS/CSS 中引用的本地资源全部存在且大小写一致。

---

## 2. 视觉语言（美术总监定稿，严格执行）

### 2.1 气质
「博物馆图录 × 漆器的光」。大面积留白、暖纸色、极少的线；写实的漆面反光是唯一的"装饰"。**克制，安静，贵。**

**禁止：** emoji；彩虹渐变/霓虹；玻璃拟态卡片堆叠；每个元素都加阴影和大圆角；默认蓝色链接；SaaS 风格的图标网格；卡通手绘线条（旧版 Colorfigures 风格全部弃用）；加载转圈小菊花；文字居中堆满屏。

### 2.2 色彩 token（CSS 变量，全站只用这些）
```
--paper:      #F1ECE3;   /* 宣纸白：主背景 */
--paper-2:    #E8E1D5;   /* 次级背景、分区 */
--ink:        #17130F;   /* 漆黑：正文与深色区背景 */
--ink-2:      #3A332C;   /* 次级文字 */
--mute:       #7A7066;   /* 注释、标签 */
--line:       rgba(23,19,15,.14);
--zhu:        #A8302A;   /* 朱：唯一的强调色（主按钮、当前状态、印章） */
--zhu-deep:   #7E211C;
--gold:       #B8893A;   /* 金：极少量点缀（引文标记、完成状态的细线） */
--glass:      rgba(23,19,15,.78);  /* 底部胶囊条背景 + backdrop-filter: blur(18px) saturate(1.2) */
```
深色区（成器、展柜「我的漆器」）背景用 `--ink`，文字用 `--paper`。

### 2.3 字体
- **标题/数字/引文：** `Noto Serif SC`（本地 woff2 子集，见 §9），字重 900 用于大标题，600 用于小标题与引文。
- **正文：** 系统无衬线：`"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif`，字重 400/500。
- 字号（桌面）：超大标题 `clamp(64px, 8vw, 136px)`；页面标题 56px；小标题 28px；正文 16px/1.85；注释 13px；标签 12px（字距 .12em）。
- **竖排**：首页主标题、`《髹饰录》`引文、成都五技的名称使用 `writing-mode: vertical-rl`，营造传统排版感。
- 数字（年代、工序序号）用衬线体 + `font-variant-numeric: tabular-nums`。

### 2.4 印章与标识
- Logo：朱色方形印章（28×28，圆角 3px），白色衬线字「蜀作」两字竖排；旁边「蜀作 · 髹」文字 + 小字「成都漆艺 · 犀皮漆数字工坊」。用 SVG 实现，放 `dist/assets/img/seal.svg`，同时做 favicon。
- 完成某道工序、存入展柜等"确认"时刻，用一个小印章"盖下"的动效（scale 1.4→1 + 轻微旋转 −4°→0，260ms），不要用对勾弹窗。

### 2.5 布局与动效
- 全站背景加极淡的纸纹噪点（CSS 内联 SVG `feTurbulence`，opacity .05），不影响 3D 画布。
- 版心 1240px，左右留白 ≥ 6vw；栅格 12 列，间距 24px。
- 动效曲线统一 `cubic-bezier(.2,.7,.2,1)`；页面/视图切换 700ms 淡入 + 12px 上移；3D 相机飞行 1100ms。尊重 `prefers-reduced-motion`。
- 底部全局导航：居中的胶囊条（allsorts 式），背景 `--glass`，文字 `--paper`；当前项为 `--paper` 底 `--ink` 字的小胶囊。项目取自 `SITE.nav` 的 `label`。距底 20px，高 48px。工作室内导航收起为一个「‹ 离开工坊」小按钮，避免与工具条打架。
- 左上角固定品牌（印章 + 名称），右上角一个「?」打开当前视图的操作说明（浮层，深色胶囊风格，像 allsorts 的 Guide）。

---

## 3. 信息架构（hash 路由）

| 路由 | 视图 | 3D |
|---|---|---|
| `#home` | 漆器堆（首页） | 全屏物理漆器堆 |
| `#history` | 漆史 | 左侧粘性 3D 展台 |
| `#material` | 胎与漆 | 「漆不挑胎」3D 预览 |
| `#technique` | 髹饰 | 无（照片 + SVG 剖面图） |
| `#studio` | 动手髹漆 | 全屏工作台 |
| `#cabinet` | 展柜 | 「我的漆器」3D 查看 |
| `#visit` | 去工作室 | 无 |

**单一 WebGLRenderer**（一个 canvas），各视图注册自己的 scene/camera；需要局部 3D 的视图把 canvas 定位到对应容器（或用 scissor/viewport）。切换视图时释放不再需要的几何与纹理。

---

## 4. 3D 渲染总则

- `WebGLRenderer({antialias:true, preserveDrawingBuffer:false})`，`outputColorSpace = SRGBColorSpace`，`toneMapping = ACESFilmicToneMapping`，`toneMappingExposure = 1.0`，pixelRatio `min(devicePixelRatio, 1.75)`。
- 环境反射：`RoomEnvironment` 经 `PMREMGenerator` 生成 `scene.environment`（不显示为背景）。这是漆面"写实"的关键。
- 灯光：一盏暖色主光 `DirectionalLight(#FFF4E6, 2.2)` 从左上 45° 打下，`castShadow`，`PCFSoftShadowMap`，shadow mapSize 2048，radius 6；一盏冷色弱补光 `#DDE6FF 0.35` 从右后。
- 地面：纸色背景用一张大的弧形「无缝背景纸」（cyclorama）网格，材质 `MeshStandardMaterial(color #EEE8DD, roughness 1)` 接受阴影；或透明 `ShadowMaterial(opacity .18)` 的地面 + CSS 背景。阴影必须柔和、贴地。
- 漆面材质统一 `MeshPhysicalMaterial`：
  - 抛光后：`clearcoat 1, clearcoatRoughness .04, roughness .18, metalness 0`
  - 荫干未抛光：`clearcoat .5, clearcoatRoughness .35, roughness .38`
  - 磨显后未抛光（哑光）：`clearcoat .1, roughness .72`
  - 金箔：`metalness 1, roughness .28`（被罩漆后再加 clearcoat）
  - 螺钿：`iridescence 1, iridescenceIOR 1.3, iridescenceThicknessRange [180, 520]`，底色 `#E9E6DE`
  - 这些参数由 §6 的逐像素贴图控制（见 6.4），而不是整件统一。
- 景深：首页与「成器」使用 `BokehPass`（focus 对准物体，aperture 很小，maxblur ≤ .006），其余视图不用。若平均帧率 < 40fps 自动关闭。

---

## 5. 模型清单

### 5.1 回转体（Codex 用 `LatheGeometry` 生成）
每个轮廓点为 `(r, y)`，单位 cm；先用 `SplineCurve`（Catmull-Rom）平滑后均匀采样 **180 点**，`LatheGeometry(points, 128)`。UV：u 绕轴 0→1，v 沿轮廓弧长 0→1（按弧长重新参数化，不要按点序号）。场景里 1 单位 = 1 cm，再整体缩放到合适大小。

**葫芦 `gourd`**（葫芦胎，全外表可髹）
```
(0,0) (2.2,0.15) (4.0,0.8) (5.2,2.0) (5.9,3.6) (6.0,5.0) (5.6,6.6) (4.6,8.0) (3.2,9.0)
(2.4,9.7) (2.3,10.3) (2.7,11.2) (3.3,12.3) (3.5,13.4) (3.2,14.6) (2.4,15.6) (1.4,16.3)
(0.8,16.7) (0.62,17.2)
```
顶部加一个不可髹的乌木塞：圆柱 r=0.62 h=1.3（颜色 #2A1D16，roughness .5）+ 黄铜环（r=0.7, h=0.22, metalness 1, color #B08A4A）。

**木珠 `bead`**（木胎）：半径 1.0 的圆弧，从 (0.16,−0.987) 到 (0.16,0.987)；穿孔内壁为不可髹的深色圆柱 r=0.15。

**茶杯 `cup`**（瓷胎；外壁与杯底可髹，杯内为白瓷）
- 可髹外轮廓：`(0,0.25) (1.9,0.25) (1.95,0) (2.35,0) (2.45,0.45) (2.75,0.7) (3.4,1.5) (3.95,2.7) (4.15,4.0) (4.05,5.2) (3.8,6.1) (3.7,6.4)`
- 白瓷内轮廓（不可髹，`MeshPhysicalMaterial color #F4F1EA clearcoat 1 roughness .15`）：`(3.7,6.4) (3.55,6.5) (3.45,6.35) (3.6,5.2) (3.75,4.0) (3.55,2.7) (3.0,1.6) (2.0,1.0) (0,0.85)`

**漆碗 `bowl`**（木胎；内外都可髹，一条连续轮廓）
```
(0,0.3) (2.3,0.3) (2.4,0) (2.9,0) (3.0,0.5) (3.6,1.1) (4.8,2.2) (5.7,3.6) (6.1,5.0)
(6.2,5.6) (6.0,5.72) (5.8,5.5) (5.6,4.6) (4.9,3.2) (3.6,1.9) (1.8,1.3) (0,1.15)
```

**花瓶 `vase`**（夹纻胎）
```
(0,0.3) (2.4,0.3) (2.5,0) (2.9,0) (3.0,0.35) (3.8,1.6) (4.5,3.4) (4.8,5.6) (4.5,7.8)
(3.6,9.6) (2.4,11.0) (1.6,12.0) (1.35,13.0) (1.5,14.0) (1.9,14.6) (2.0,14.9) (1.8,15.0)
(1.6,14.8) (1.2,13.8)
```

**发簪 `hairpin`**：簪头 = 葫芦轮廓整体缩放到高 3.2cm（可髹）；簪杆 = 竹，圆柱 r=0.22 长 15、末端 1.5cm 渐尖，两处竹节环（r=0.26 h=0.15），颜色 #CDB78A，不可髹。

**漆板 `tile`**：圆角盒 10×10×1（圆角 0.25）。只有顶面可髹（平面 UV）；侧面与底面为荫干后的墨黑漆。

**历史用回转体：** `hemuduBowl`（参考漆碗，碗壁更厚、圈足更矮，朱漆带磨损斑驳——用噪声让局部露出深褐木色）；`pingtuoBox`（圆盒带盖，直径 12 高 6，黑漆地上平脱金银花鸟剪影——用 canvas 绘制纹样贴图，金银处 metalness 1）；`carvedDish`（直径 16 的浅盘，朱红，盘心用 canvas 生成的缠枝花纹做 normal/bump，制造"雕"的起伏）；`xipiGourd`（葫芦 + 犀皮成品贴图，见 §6.6）；`tuotaiVase`（花瓶，墨黑镜面漆）；`chengduBox`（圆盒带盖，墨黑地描金卷草纹）；`gourd`（朱漆素髹葫芦 + 乌木塞 + 彩绳可省略）。

### 5.2 非回转体（Claude 用 Blender 制作，GLB，放 `dist/assets/models/`）
- `yuanbao.glb` —— 元宝，可髹载体。单一网格、UV 不重叠、texel 密度均匀、一个材质。原点在底面中心，单位 cm（宽约 8）。
- `earcup.glb` —— 汉代耳杯（历史）。两个材质：`outer`（黑漆）与 `inner`（朱漆）。
- `bow.glb` —— 跨湖桥漆弓（历史），一个材质 `lacquer`（深褐近黑，带磨损）。
- `fragment.glb` —— 金沙漆器残片（历史），两个材质 `paint`（朱）、`core`（深褐断面）。

Codex 需实现通用的 GLB 载体支持（`GLTFLoader`），文件不存在时用占位几何并在 NOTES 里记录，不要报错白屏。Claude 会在阶段一进行中交付这些文件。

---

## 6. 核心：漆面引擎 `LacquerSurface`（`assets/js/core/surface.js` + `xipi.js`）

这是整个网站的灵魂。目标：学生在 3D 器物上刷、刮、贴、磨、推，**看到的变化与真实工艺同理**，尤其是「打磨显纹」时，花纹按真实的层叠原理一圈圈长出来。

### 6.1 纹理空间与 3D 笔刷（无接缝方案）
- 每个可髹网格有一张工作纹理：回转体 1024×512，GLB 1024×1024。
- 载入时在 CPU 上把每个三角形按 UV 光栅化，得到每个 texel 的 **世界坐标 P、法线 N、面积权重 A**（texel 覆盖的真实面积，用于覆盖率统计）。未被任何三角形覆盖的 texel 标记为无效。为防止 mip/双线性在 UV 边界处出现缝，把有效区域向外 **膨胀 2 px**（dilate）。
- 建立 texel 的 **3D 空间哈希**（格子边长 = 最大笔刷半径）。
- 笔刷落点：射线拾取得到命中点 Hp 与命中法线 Hn。受影响的 texel = 空间哈希中与 Hp 距离 < r 且 `dot(N, Hn) > 0.25`（避免穿透薄壁画到背面）。衰减 `f = smoothstep(r, r*0.35, d)`。
- 这样笔刷大小在任何曲面、任何接缝处都均匀，回转体的 u=0/1 接缝也不会断。
- 每帧把被改动的 texel 重新合成（§6.4），写入 `DataTexture`（`Uint8Array` RGBA），设置 `needsUpdate`。

### 6.2 逐 texel 状态（`Float32Array`，0–1）
```
sand1   粗磨覆盖
seal    固胎（生漆渗入）
putty   批灰
grain   灰面刮痕起伏（批灰时生成，sand2 消除）
sand2   细磨覆盖
base    底漆覆盖
H       起花高度（贴螺钿/漆点），0–1
shell   螺钿遮罩（0/1，带 hueShift 0–1 另存一张）
c0 c1 c2 三道色漆覆盖
wet     当前湿漆光泽（刷完未荫干时为 1）
R       打磨显纹深度，0–1
P       抛光度，0–1
```

### 6.3 各工具如何写入状态
- **砂纸（粗/水砂）**：`sand += flow * f`；在命中点生成粉尘粒子（`Points`，颜色取被磨下的材料色，向下飘落 0.8s 淡出，每帧最多 40 个）。水砂纸在 3D 中加极少量水光（wet 0.3 很快衰减）。
- **漆刷**：`c += flow * f * bristle`，其中 `bristle = 0.72 + 0.28 * noise1D(沿笔触法向的坐标 * 40)`，模拟刷毛条纹；刷过的区域 `wet = 1`。湿漆极亮（见 6.4），荫干后变为半光。
- **刮刀（批灰）**：笔触是沿运动方向拉长的椭圆（长轴 = 2.2r，短轴 = 0.6r）；`putty += f`；同时写入 `grain = 0.5 + 0.5 * noise(P*6)`（刮痕起伏）。
- **镊子（贴螺钿 · 起花）**：点击放置一簇：1 个漆点凸起（`H += a * bump(d/rb)`，rb = 0.6–1.4 × 笔刷半径，a = 0.6–1.0，形状用噪声扰动使其不正圆）+ 若配方 `shell:true`，再在其周围随机放 2–4 片螺钿（5–7 边不规则多边形，边长 1.5–3mm，随机旋转；`shell = 1`，`H += 0.15`）。拖动时按间距连续放置。计数 = 漆点数。另外，载入时给 `H` 叠加 `0.22 * fbm(P*0.8)` 作为天然起伏底。
- **抛光布**：`P += k * 笔触长度 * f`（画圈越多越亮）；画面上命中点附近出现一道随动的高光拖尾（可用一个跟随的小面光或 sprite）。
- 每次按下到抬起为一笔；支持 **撤销上一笔**（笔触开始时快照受影响的 texel）。

### 6.4 合成（`composeTexel`，纯函数，放 `xipi.js`，首页与配色预览也复用）
输出：`albedo (sRGB)`、`roughness`、`metalness`、`clearcoat`、`clearcoatRoughness`、`iridescence`、`height`（给 bumpMap）。

```
// 胎
col = body(texel)                 // 程序化：木纹 / 葫芦皮 / 瓷 / 夹纻麻布纹，见 6.5
rough = bodyRough; cc = 0; metal = 0; irid = 0; h = 0
col = mix(col, lighten(col, .06), sand1*.6);   rough = mix(rough, rough*.85, sand1)
col = mix(col, col * vec3(.42,.30,.21), seal*.85); rough = mix(rough, .5, seal); cc = .25*seal
PUTTY = #6B625A（±6% 噪声）
col = mix(col, PUTTY, putty); rough = mix(rough, .92, putty); h += putty*grain*.35*(1-sand2)
col = mix(col, PUTTY*1.12, putty*sand2*.8)
col = mix(col, BASE, base); rough = mix(rough,.45,base); cc = mix(cc,.5,base)
if shell: col = mix(col, pearl(hueShift), shell); irid = shell

// 色漆（未打磨时）：从下到上覆盖
for k in 0..2: col = mix(col, LAYER[k], c_k)

// 打磨显纹（犀皮的原理）—— 只在 R>0 的 texel 生效
t = 0.22                                  // 每道色漆厚度（相对 H 的单位）
n = 实际刷过的层数（c_k > .5 计为 1）
top  = H + n*t                            // 起伏的漆面
Zc   = (1 + 3t) - R * (1 + 3t) * 0.95     // 平的"磨削平面"，R 越大越低
z    = min(top, Zc)                       // 磨后的表面高度
// z 落在哪一层，就显哪一层的颜色；层与层之间用 smoothstep(宽 .012) 过渡，
// 交界处加一条极细的暗线（颜色 *0.82，宽 .006），这是真实犀皮的特征
if z >= H + 2t → LAYER[2]
elif z >= H + t → LAYER[1]
elif z >= H     → LAYER[0]
elif z >= H - .12 → BASE（若 shell 且 z >= H - .05，显螺钿）
else → 磨穿：PUTTY（计入 burn）
h_after = mix(h_before, 0, R 生效程度)   // 磨过的地方变平
```
LAYER 为金箔时：该 texel `metal = 1, rough = .28`，颜色 `#C9A24E`，并在 6.3 的刷涂中加入细碎的箔片纹理（noise 阈值），看起来像真金箔而不是金色油漆。

**光泽（按阶段）：**
- 湿漆（wet）：`cc = 1, ccRough = .05, rough = .12`
- 荫干后（未磨）：`cc = .55, ccRough = .3, rough = .36`
- 磨过（R>0 处）：`cc = .08, rough = .74`（哑光，与周围未磨处形成对比——学生能看出磨到哪了）
- 抛光：`rough = mix(.74, .14, P)`, `cc = mix(.08, 1, P)`, `ccRough = mix(.6, .035, P)`

**纹理打包：** `colorTex`（RGBA8, sRGB）；`ormTex`（R=clearcoat, G=roughness, B=metalness → 同时作为 `clearcoatMap`、`roughnessMap`、`metalnessMap`）；`extraTex`（R=iridescence → `iridescenceMap`，G=clearcoatRoughness → `clearcoatRoughnessMap`）；`heightTex`（R → `bumpMap`，bumpScale 随阶段调）。材质基础值设为 1，让贴图完全控制。

### 6.5 程序化胎体（`bodyTextures.js`）
用 fbm/ridged noise 在 texel 的 **3D 坐标 P** 上生成（避免接缝）：
- `wood` 木胎：浅黄褐 #C9A57A，沿 Y 的年轮条纹 + 细木纤维，roughness .82。
- `gourd` 葫芦：淡黄 #D8C08A 带细小褐色麻点与纵向淡纹，roughness .6。
- `porcelain` 瓷：#F2EEE6，几乎无纹，roughness .2（打磨后变 .5，"打毛"）。
- `jiazhu` 夹纻：麻布经纬纹（两组正交细条纹）+ 黄褐 #B8976A，roughness .85。
- 胎与漆页面另需：`bamboo` 竹（篾编十字纹）、`metal` 铜（#9C6B3F metalness 1 roughness .35）、`paper` 纸（纤维絮状）、`leather` 皮（深褐，皮革粒面）。

### 6.6 成品贴图生成器（首页、历史、配色预览共用）
`makeFinishedTexture({carrier, recipe, seed, revealDepth=.55, size})`：在不交互的情况下自动跑完所有状态（全覆盖、按 blue-noise 撒 30–60 个起花点、全局 R=revealDepth、P=1），输出贴图。放进 Web Worker，避免卡主线程。

---

## 7. 视图详细说明

### 7.1 首页 `#home` —— 漆器堆（allsorts 式）
- 全屏 canvas，背景 `--paper`（场景透明 + CSS 背景，或场景背景同色）。
- 画面右侧偏中有一团 **22 件**漂浮聚拢的成品漆器：木珠×8、葫芦×3、元宝×3、茶杯×2、发簪×2、小漆板×2、花瓶×2。随机缩放 0.85–1.15，贴图来自 §6.6（随机配方 + 随机种子）。
- 物理（cannon-es）：无重力；每个刚体受指向中心点的弹簧力 `F = k (C - x)`（k 适中，聚成一团而不是压成一坨），线/角阻尼 .45，刚体之间碰撞。碰撞体用近似：珠=球；葫芦=两球复合；茶杯/花瓶=圆柱；元宝=盒+球复合；漆板=扁盒；发簪=球+细长盒。
- 交互：
  - 点空白处 → 从相机方向抛入一件新漆器（随机种类），带初速度；
  - 按住拖动某件 → 跟随指针移动（约束），松开时保留甩出的速度；
  - 甩出视口外 → 淡出移除；
  - 鼠标悬停某件 → 右下角浮出它的名字与配方，如「木珠 · 樱粉螺钿」（小号文字，不要卡片）。
- 底部胶囊条上方第二条小胶囊（只在首页出现）：`再来一堆`｜`散开`｜`聚拢`｜`落下`（开启重力，落到地面并投影；再次点击恢复漂浮）｜`宣纸 / 漆黑`（背景切换）。
- 左侧文字层：竖排大标题 `SITE.heroTitle`（两列竖排，Noto Serif SC 900，字号约 112px，`--ink`），下方横排导语 `SITE.heroLead`（最大宽 360px），主按钮 `SITE.heroCta →`（朱底白字，高 52px，圆角 26px）→ 进入 `#studio`。底部提示 `SITE.heroHint`（`--mute`，13px）。
- 首次加载：漆器从画面上方依次落入聚拢（错峰 40ms），而不是突然出现。

### 7.2 漆史 `#history`
- 两栏：左侧 42% 为**粘性 3D 展台**（高 100vh，sticky），右侧 58% 为滚动的年代条目。
- 每个条目：巨大的衬线年代（如「约八千年前」，56px，`--ink`）、地点标签（12px 字距宽，`--mute`）、标题（28px 衬线 600）、正文、`note` 用小号斜体灰字。
- 当条目滚到视口中央：左侧展台的模型切换（旧模型下沉淡出 400ms，新模型从下方升起，在一个浅色石质圆台上缓慢自转）。模型来自 §5。
- 明代条目的 `quote` 以**竖排**大字（40px 衬线）显示在条目右侧，旁边一个朱色小印「髹饰录」。
- 顶部有一条细的横向时间轴（10 个点），当前点为朱色，点击跳转。

### 7.3 胎与漆 `#material`
1. **漆，是一棵树的汁液**：左文右图。右侧用 SVG/CSS 画一段树干，有三道斜割口，白色漆液缓慢渗出并在 6s 内由乳白→褐→黑（循环）。`facts` 做成三行细线分隔的小表。
2. **漆不是晒干的**：一个「荫房」仪表组件（温度、湿度、天数，指针缓慢摆动），与工作室里荫干动画共用组件。
3. **漆会"咬人"**：一段文字 + 朱色细线框，不要警告图标。
4. **漆不挑胎**：上方 `bodiesIntro`；下方 3D：同一只花瓶造型，用 8 种胎体材质（§6.5）。左侧 8 个胎体名称竖排可点选；右侧大预览自转。**一个横向滑杆「髹漆」**：拖动时，朱漆从瓶底向上覆盖（材质里用高度阈值混合胎体与抛光朱漆，交界处有一条略厚的漆边），让学生直观看到"同一种漆，任何胎"。每种胎配一句 `bodies[].text`。

### 7.4 髹饰 `#technique`
- 每个技法一整屏宽的段落，**左文右图**交替（奇偶翻转）：技法名称（衬线 900，72px）+ 别名（小字）+ 正文 + 引文（若有，竖排）+ `note`（若有）。
- 照片拼贴：2–3 张不同尺寸的照片错落（不要等大网格），细 1px 边框 `--line`，悬停微放大 1.03；点击打开灯箱（大图 + 标题 + 说明 + 左右切换 + Esc 关闭 + 键盘方向键）。照片用 `assets/photos/thumb/` 缩略图，灯箱加载原图。`loading="lazy"`。
- 犀皮漆段落额外放：**「犀皮 vs 剔犀」剖面对比图**（SVG，两个并排的截面示意）：左边犀皮——起伏的层被一个水平面磨平，显出同心色环（上方附一个俯视小图显示色环）；右边剔犀——平行的层被 V 形刀口切开，显出条纹。用配方 `board` 的颜色。下方按钮「去亲手做 →」到 `#studio`。
- 页尾：**成都漆艺五种手法**：5 张竖长卡片，名称竖排（衬线 600，32px），说明横排小字；卡片之间只有细线分隔。下方一行 `CHENGDU.inheritors`。

### 7.5 动手髹漆 `#studio` —— 工作台（最重要）
**流程：** 选胎 → 配色 → 第 1–11 道（`STEPS`）→ 成器。

**画面结构（桌面 1440×900）：**
- 全屏 canvas，背景暖纸色无缝背景纸 + 柔和接地阴影。器物立在一个直径约为器物 1.4 倍的**胡桃木转台**上（深褐木纹，roughness .55）。
- **左上：工序标题区**：`06 / 11`（衬线数字，14px，`--mute`）→ 工序名（衬线 900，52px）→ `text`（16px，最大宽 380px）→ 可展开的「为什么？」（`why`）→ 一枚小标签「工作室里：{real}」。
- **左侧竖向工序轨**：11 个节点竖排（名称竖排小字），已完成 = 朱色实心点，当前 = 朱色圆环，未到 = 空心灰点。可以「← 上一道」与「重置本道」（§7.5.2），也可整体「重新开始」。
- **右侧剖面卡（剖面示意）**：宽 220，深色半透明底（`--glass`），一个 SVG 截面：从下到上依次画出已完成的层——胎（木纹色）、生漆渗入（加深）、灰（灰色颗粒）、底漆、起花凸点与螺钿（白色小片）、三道色漆（沿起伏走）；「打磨显纹」时画出一条水平的磨削线并随平均 R 下移，线以上部分变淡。这张图要**精致**：细线、真实比例、色彩取自配方。
- **底部中央工具条（allsorts 式胶囊，深色玻璃）**：`[当前工具图标+名称] [笔触大小 滑杆] [转台 ⟳ 开关] [撤销] [示范一下]` + 右端圆形进度环（目标完成度）+ 朱色主按钮「下一道 →」（目标未达成时禁用并显示还差多少）。
- 指针：在器物上时显示**工具形状的自定义光标**（SVG：砂纸块、漆刷、刮刀、镊子、抛光布），同时在命中点表面贴一个随法线朝向的**笔触圆环**（细线圆，`--paper` 色 60% 不透明），让学生知道刷到哪里。

**操作：** 左键在器物上拖 = 使用工具；左键在空白处拖或右键拖 = 旋转视角；滚轮 = 缩放（有上下限）；`空格` 按住 = 临时旋转模式；`T` = 转台开关；`Z` = 撤销；`Enter` = 下一道（可用时）。转台开启时器物绕 Y 轴 0.6 rad/s 旋转——学生按住刷子不动就能刷出一整圈，像真实的旋床。

**选胎：** 8 个载体（`CARRIERS`）在一条浅木长台上一字排开（素胎材质），缓慢自转；悬停抬起 6px 并在下方显示 `name · body` 与 `text`；点击后相机飞向它，其余淡出。

**配色：** 左侧 6 个配方卡（`RECIPES`）——每张卡是一块由 §6.6 生成的犀皮色板小方块 + 名称 + 来源（如「来自：工作室流程板」）；第一个默认选中。右侧「自己配」：4 个槽位（底漆、第一道、第二道、第三道）+ `LACQUER_COLORS` 色片 + 「贴螺钿」开关；任何改动都实时刷新右侧大色板预览（同一生成器，固定种子）。下方主按钮「就用这套 →」。

**荫干：** 带 `cure:true` 的工序完成后点「下一道」，先播放 2.4s 的**荫房**过场：画面转为暖湿的薄雾（几层缓慢漂移的半透明噪声平面）、右侧出现荫房仪表（约 25℃ · 湿度约七八成）与天数（`第 1 天 → 第 2 天…`），器物的湿光逐渐收为半光（wet 1→0）。点击可跳过。

**工序目标与反馈：** `coverage` 按面积权重统计；`count` 统计漆点数；`reveal` 统计「至少显出第二层颜色」的面积占比，同时统计 `burn`（磨穿面积），超过 2% 时左上出现朱色小字「小心，快磨穿了」，超过 `maxBurn` 时提示「磨穿了——可以撤销上一笔」；`polish` 为平均 P。达成时：进度环变满 + 印章盖下动效 + 「下一道」可用。

**示范一下：** 自动用合理的笔触在 3–4 秒内完成该步骤（转台自动转动，笔触沿螺旋线覆盖），给老师课堂演示用。

**成器：** 背景在 900ms 内由纸色过渡到 `--ink`，聚光收紧，器物在转台上缓慢旋转，开启景深。左上：「成器」+ 输入框「给它起个名字」+ 日期；`FINISH.text`。底部：`存入展柜`（印章动效）｜`保存成品图`（导出 2048 宽 PNG：深色背景 + 作品 + 左下角名称、配方、日期、印章）｜`打印工艺单`｜`再做一件`。

**工艺单（打印页，A4 竖版，`@media print`）：** 页眉印章 + 「蜀作 · 髹 · 犀皮漆工艺单」；学生姓名（空线）、作品名、日期；作品图；载体与胎；配色（4 个色块 + 螺钿）；11 道工序表（序号、名称、要点、工作室所需时间 `real`、空白勾选框）；安全须知（`VISIT.safety`）。黑白打印也清楚。

### 7.5.1 第 12 道：戗金（阶段四新增）
抛光之后加一道 **戗金**（`STEPS[11]`，`extra: true`：流程板上没有，是犀皮漆做成后再加的装饰）。真实做法：在推光漆面上**过稿**（白粉印出纹样稿线）→ 用**针刀**沿线刻出细痕 → 刻痕里擦金胶漆，将干未干时用**丝绵**把金粉/金箔揉进去 → 擦净余金与稿线，只留金线。网站里压缩成一道工序、两件工具。文字全部取自 `content.js` 的 `STEPS[11]` 与 `QIANGJIN`；纹样几何取自 `data/motifs.js`（Claude 维护，勿改）。

**工具与切换**
- `step.tools = ['needle', 'gild']`。工具条左端原来的「工具图标+名称」在这一步变成两段式切换：`[针刀] [丝绵 · 金粉]`（`aria-pressed`），键盘 `1` / `2` 切换。默认针刀。笔触滑杆文字在针刀下改为「线宽」。
- 新光标 `img/cursors/needle.svg`（细长钢针刀 + 木柄，斜放）与 `gild.svg`（一团丝绵，底部沾金），32×32，沿用现有光标的线宽、描边色和填色风格。
- **最后一道的主按钮文字为「成器 →」**（其余仍是「下一道 →」）。

**纹样稿（过稿）**
- 进入这一步时，在工序标题区 `step-copy` 下方出现「纹样稿」一组 4 张小卡（`QIANGJIN.motifs`）：卷云 / 回纹 / 缠枝 / 自由刻，默认卷云。每张卡是一段 3 个单元的带饰小预览：背景为配方面漆色（`recipe.layers[2]`），线为金色 `#D9B35A`（自由刻卡只显示一道斜的刻线）。卡下一行小字为当前纹样的 `text`，再下一行 `QIANGJIN.guideHint`。随时可换稿，换稿不影响已刻的线。
- 稿线是漆面上的**白粉线**：`surface.setGuide(id)` 计算每个 texel 到纹样线的距离 `guideDist`（米制，cm），以及粉线浓度 `guide`（0–1，作为普通状态通道，可被撤销记录）。粉线半宽 `chalkW = maxRadius * .028`；`guide = (1 - smooth(.5, 1, d / chalkW)) * (.75 + .25 * noise(P * 40))`，看起来是有颗粒的白粉。`free` 时全为 0。
- **带饰映射（把单元贴到器身上）**——所有载体 y 轴朝上：
  - **回转模式**（除漆板外）：`cx, cz` 取包围盒中心。只用「朝外」的 texel：径向单位向量与法线的点积 > .35。按 y 分 64 格，统计每格面积加权平均半径与朝外面积；`score = 平均半径 × min(1, 朝外面积 / 各格朝外面积中位数)`，±2 格平滑后取最大格中心为 `y0`，该格平均半径为 `R0`。带高 `hb = min(.24 × 包围盒高, 2πR0 / (MOTIF_ASPECT × 4))`；单元数 `n = max(4, round(2πR0 / (MOTIF_ASPECT × hb)))`，单元宽 `L = 2πR0 / n`。若带超出朝外 texel 的 y 范围（上下各留 8% 余量），把 `y0` 往里推。texel 的带坐标：`s = atan2(z - cz, x - cx) × R0`，`t = y - y0`；单元内 `u = ((s mod L) / L) × MOTIF_ASPECT`，`v = t / hb`。距离一律在**物理尺度**里量：单元坐标换算为 `(u × L / MOTIF_ASPECT, v × hb)`，并同时计算左右相邻单元，环绕处无缝。
  - **平面模式**（漆板）：只用顶面 texel（`N.y > .5`）。带沿 x 横穿板中心：`s = x - cx`，`t = -(z - cz)`（+v 朝远端）；`hb = .3 × 板深`，可用宽 `W = .86 × 板宽`，`n = max(2, round(W / (MOTIF_ASPECT × hb)))`，`L = W / n`；`|s| > W/2` 处截断不环绕（边线也在两端截止）。
  - 只对 `|t| < .62 hb` 的 texel 计算距离，其余 `guideDist = Infinity`。线段按单元内粗网格分桶加速：**元宝（最大图集）上 `setGuide` ≤ 120ms**。
- 成器时（`finish()` 开始处）调用 `surface.setGuide(null)` 并 `flush(Infinity)`：稿线随余金一起擦净。

**针刀（刻线）**
- 线半宽 `w = maxRadius × lerp(.02, .07, brush)`；`StudioStage.radius` 在 `tool === 'needle'` 时返回它，所以表面圆环正好是针尖大小。
- 每次 dab 画一段**胶囊**：若与上一点连续（距离 < `maxRadius × .5` 且法线点积 > .6）则从上一点连到当前点，否则只画一个点。texel 到线段的距离要先去掉沿当前法线的分量（在切平面里量），避免曲面上弦线中段断开。
- 刻痕剖面 `profile = clamp(1.6 × (1 - d / w))`；`Q = max(Q, profile)`（重复刻不会更深）；`Qm = Q > .05 ? 1 : 0`。不产生湿光。每次 dab 从命中处的漆色迸 1 粒碎屑（沿用 `Dust`）。
- 转台开着时按住不动，能车出一整圈线——和真的一样，保留。

**丝绵（上金）**
- 半径用普通笔触半径。只改 `Qm = 1` 的 texel：`G = clamp(G + f × (.12 + .5 × travel / radius))`（f 为笔刷衰减），需要来回揉。同时把笔刷范围内的 `guide` 乘以 `(1 - .6 f)`：粉线被一起擦掉。每次 dab 迸 2 粒金粉 `#D9B35A`。

**合成（`xipi.js` `composeTexel` 末尾，在算出 `out` 的全部通道之后再覆盖）**——`Q / G / guide` 通道可能不存在（首页 `finishWorker` 的状态里没有），一律按 0 处理：
- 粉线（仅 `q < .05` 处）：`albedo = mix(albedo, [234,228,216], .55 × guide)`；`roughness = mix(roughness, .9, .6 × guide)`；`clearcoat *= 1 - .5 × guide`。
- 刻痕：`cut = smooth(.15, .45, q)`；`lum = .3r + .59g + .11b`；刻痕色每通道 `lum × .7 + 24`（深色漆上是一道发灰的亮线，浅色漆上是一道发暗的线）；`albedo = mix(albedo, 刻痕色, cut)`；`roughness = mix(·, .62, cut)`；`clearcoat = mix(·, 0, cut)`；`clearcoatRoughness = mix(·, .5, cut)`；`metalness` 与 `iridescence` 乘 `1 - cut`。
- 金：`gold = cut × g`；金色 `[214,174,92] × (.9 + .16 × grain)`（`grain = detail / 255`）；`albedo = mix(·, 金色, gold)`；`metalness = mix(·, 1, gold)`；`roughness = mix(·, .3 + .12 × grain, gold)`；`clearcoat = mix(·, .1, gold)`；`clearcoatRoughness = mix(·, .3, gold)`；`iridescence *= 1 - gold`。
- 高度：`height -= .14 × q × (1 - .6 × g)`（金填进刻痕后几乎齐平），再 `clamp`。

**目标与反馈**（`goal.type = 'qiangjin'`）
- `incised = Σ A·Qm / 总面积`；`fill = Σ A·G / max(Σ A·Qm, ε)`（≤ 1）。完成 = `incised ≥ goal.min` 且 `fill ≥ goal.fill`。
- 进度环与读数跟随当前工具：针刀 → `incised / min`，标签 `QIANGJIN.metrics.needle`；丝绵 → 刻线已够时为 `fill / goal.fill`，标签 `QIANGJIN.metrics.gild`。剩余提示依次用 `QIANGJIN.remaining.needle(差额%)` → `switch`（线够了但还没上金，且当前是针刀）→ `gild(差额%)`。达成后印章照常盖下。
- 撤销：这一步的笔画记录 `['Q','Qm','G','guide']`。`setGuide` 不可撤销，调用时清空撤销记录。

**示范一下**
- 若当前是自由刻，先切到卷云（同步更新小卡）。若 `incised < min`：`t ∈ [0, .62]` 沿稿线刻（半宽 `maxRadius × .042`），texel 按 `s` 排序，让刻线随转台绕器身前进；剩余时间按同样顺序给全部刻痕上金（`G = 1`，同时擦掉粉线）。若刻线已够，整段时间只上金。`surface.demo(t)` 返回的命中信息带上 `tool`（`needle` / `gild`），`showDemoHit` 按它出碎屑或金粉。

**剖面卡**：这一步在漆层顶面刻出 3 个小 V 口（x = 46, 92, 138；半宽 3，深 5），刀口内深色；`fill` 越高，V 口下部 70% 越被金色 `#D4AE5C` 填满。

**其余页面**
- 工序轨：`aria-label` 与标题区编号改用 `STEPS.length`（`12 / 12`）；`extra` 的工序在轨上与前 11 道之间隔一小段虚线，表示它在流程板之外。
- 成器：作品记录增加 `motif`（纹样 id）；存入展柜时一并保存；工艺单摘要多一行「戗金纹样：卷云」（取 `QIANGJIN.motifs` 名称，自由刻照写）。工序表自然多出第 12 行。
- 去工作室：流程板热点只用 `STEPS.filter(s => !s.extra)`（仍是 11 个点、坐标不变）；板旁说明改用 `VISIT.boardNote`。对照表自然多出「戗金」一行。
- 髹饰：`TECHNIQUES` 里新增的戗金条目 `diagram: 'qiangjin'`，照片拼贴位置换成一张三格剖面图「刻 → 擦金胶 → 上金」：朱漆面层（`#A9322B`）在黑漆地（`#16120F`）上，同一道 V 形刻痕：①空刀口；②刀口里一层薄薄的琥珀色金胶漆（`#6B3A1E`）；③刀口被金（`#D4AE5C`）填平，面上余金已擦净。每格上方附一条俯视小条（一段弯曲的线：①发灰的刻痕色、②琥珀、③金）。沿用「犀皮与剔犀」图的线宽、`diagram-*` 类与配色习惯，格下小字标题。图下放「去亲手做 →」链接到 `#studio`。
- `SITE.heroLead`、`FINISH.text`、`VISIT.lead` 已改为十二道；README 与 CODEX-NOTES 里的「十一道」相应更新（流程板来源的表述保持「11 道」）。
- 新字（戗、鎗、沈、缠、绵等）需要重建字体子集：`build-fonts.mjs` 走本机离线路径。

### 7.5.2 上一道与重置本道（阶段五新增）
文字全部取自 `content.js` 的 `STEP_NAV`。

**含义**
- **重置本道**：把当前工序恢复到「刚进入这一道时」的样子（这一道里刻的、刷的、磨的全部撤掉），留在这一道。
- **← 上一道**：先把当前这一道恢复到进入时的样子，再回到上一道，**上一道做完的结果保留**，可以继续补做，也可以再点「重置本道」从头做。第 1 道上这个按钮写作 `prevFirst`（「← 重新配色」），回到配色页（同一载体，丢弃漆面）。成器页的操作区多一个 `prevFinish`（「← 回到上一道」），回到第 12 道戗金，金线与稿线原样还在。
- 回到上一道后再按「下一道 →」照常前进；带荫干的工序照常播放荫房过场。

**检查点（`LacquerSurface`）**
- `checkpoint()`：进入每一道（及进入成器）时拍一份。只保存**这一道会改动的通道**——与 `beginStroke` 的撤销通道同一套规则，再加上 `wet`、`waterTime`；成器的检查点只存 `guide`。把这套规则提成一个函数，`beginStroke` 与 `checkpoint` 共用。**全为 0 的通道不复制，记为 null**（大多数工序进入时自己的通道都是 0，所以整趟流程只有极少几份真正的拷贝；元宝也不能超过几十 MB）。另存：`sums` 的拷贝、`count`、`revealed`、`burned`、`seed`、`guideId`、`serial`。
- `restore(cp)`：结束笔画；逐个通道、逐个有效 texel 比较，**只有值变了的 texel** 才写回并 `mark`；然后整体还原 `sums` 与上述标量，清空撤销与示范状态；若 `guideId` 变了，只重算 `guideDist`（不动 `guide` 通道）；最后 `flush(Infinity)`。元宝上一次还原 ≤ 150ms。
- 「是否有改动」= `surface.serial !== cp.serial`，或戗金里换过稿（换稿也算改动）。

**流程（`studio.js`）**
- `checkpoints[i]` 在**向前**进入第 i 道时新拍（覆盖旧的，并丢弃 i 之后的）；回退进入时不拍，沿用原来那份。成器同理用 `checkpoints[STEPS.length]`。
- 重置本道：`restore(checkpoints[i])`，再以「继续」方式刷新这一道的界面（保留转台、笔触与当前工具；戗金保留当前所选纹样并重新过稿）。
- 上一道：`restore(checkpoints[i])` → 丢弃 `checkpoints[i]` → 以「继续」方式进入第 i-1 道。戗金以「继续」方式进入时，**不得**调用 `setGuide` 重新过稿：纹样小卡按 `surface.guideId` 显示选中，粉线保持还原后的样子。
- 成器页回到上一道：`restore(checkpoints[STEPS.length])`，`StudioStage.unfinish()` 撤掉成器场景（移除并释放聚光、关闭景深、背景回到纸色、key 2.0、环境 .5、`phase` 回到 `work`，转台按学生原来的开关），再以「继续」方式进入第 12 道。
- `workId` 改为在 `startWork` 时生成一次；回退修改后再成器、再「存入展柜」，覆盖展柜里同一件，而不是多出一件。

**界面**
- 工具条：「撤销」之后放「重置本道」；主按钮「下一道 →」左边放次要按钮「← 上一道」（描边胶囊，不抢主按钮）。两者 `title` 用 `prevTitle` / `resetTitle`。示范中、荫干中都禁用；没有改动时「重置本道」禁用。
- **二次确认**：这一道有改动时，第一次点击不执行，按钮文字换成 `confirm`、底色转朱色 3 秒；3 秒内再点才执行，超时或按 `Esc` 恢复。没有改动时「← 上一道」直接执行。
- 手机（≤760px）工具条放不下时：「重置本道」缩成「重置」，「← 上一道」缩成「←」，完整文字放在 `aria-label`。
- 不加新的快捷键。

### 7.6 展柜 `#cabinet`
- 顶部两个标签：「我的漆器」｜「工作室实物」。
- **我的漆器**：深色背景（`--ink`），三层胡桃木展架（3D），作品按保存顺序摆放；点击某件 → 拉近、可拖动旋转，旁边显示名称、配方、日期，以及「保存成品图」「打印工艺单」「移出展柜」。空状态：一行字「展柜还空着」+ 按钮「去做第一件 →」。
  - 存储：`localStorage`（键 `shuzuo.cabinet.v1`），每件保存 `{id, name, date, carrier, recipe, colorJpeg(512 宽 dataURL, q.85), ormPng(256 宽), extraPng(256 宽)}`，单件 ≤ 150KB；写入失败（超额）时提示「展柜满了」。
- **工作室实物**：瀑布流照片墙（`PHOTOS`），顶部筛选（全部 / 犀皮漆 / 剔红 / 描金 / 洒金 / 蛋壳镶嵌 / 瓷胎 / 肌理 / 葫芦 / 色板 / 流程），每张下方小字标题 + 说明；灯箱同 7.4。

### 7.7 去工作室 `#visit`
- 大标题 `VISIT.title` + `lead`。
- **流程板对照**：大图 `process-board.jpg`，上面叠加 11 个可悬停的编号热点（朱色小圆，悬停显示工序名与 `real`），坐标为图片宽高百分比：
```
1 打磨      (67.5%, 24.5%)   6 贴螺钿   (50.4%, 24.5%)
2 固胎      (67.5%, 34.1%)   7 刷白漆   (50.6%, 34.1%)
3 批灰      (67.5%, 43.7%)   8 刷粉漆   (50.6%, 44.0%)
4 打磨      (67.5%, 54.3%)   9 刷浅粉   (50.8%, 54.3%)
5 底漆      (67.5%, 65.1%)  10 打磨     (50.6%, 65.1%)
11 抛光成品展示（左列，x 34%，y 24.4%–65.4% 共 7 件）
```
  旁边说明：流程板从右往左竖读——这正是网站里 11 道工序的来源。
- **线上 vs 线下** 三行对照表（`VISIT.compare`），细线表格。
- **带上什么**、**安全须知**两栏清单（细线，序号用衬线数字）。
- 页尾：资料来源 `SOURCES`（小字链接，新窗口打开），以及「照片摄于线下漆艺工作室」。

---

## 8. 代码结构
```
dist/
  index.html                 // importmap、各视图容器、全局导航
  assets/
    css/ base.css  views.css  studio.css  print.css  fonts.css
    img/ seal.svg  cursors/*.svg
    fonts/ *.woff2           // §9 生成
    models/ *.glb            // Claude 交付
    photos/ *.jpg  thumb/*.jpg   // 已就绪，勿改动
    js/
      main.js                // 启动、路由、导航、"?"说明浮层
      data/content.js        // 内容（勿改）
      core/ renderer.js carriers.js bodyTextures.js surface.js xipi.js finishWorker.js physics.js
      ui/ dock.js crossSection.js curing.js lightbox.js printSheet.js seal.js
      views/ home.js history.js material.js technique.js studio.js cabinet.js visit.js
    vendor/ three/  cannon/  // 已就绪，勿改动
scripts/ serve.mjs check.mjs build-fonts.mjs
docs/ DESIGN-BRIEF.md CODEX-NOTES.md
```

## 9. 字体子集（`scripts/build-fonts.mjs`）
读取 `content.js`、`index.html` 及所有视图 JS 中的中文字符（去重，加上常用标点与数字字母），请求
`https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600;900&text=<urlencoded>`（UA 设为现代 Chrome），下载返回的 woff2 到 `dist/assets/fonts/`，生成 `fonts.css`（`font-display: swap`）。这是开发机一次性操作，线上不请求 Google。内容改动后重跑。

## 10. 性能预算
- 首页可交互 < 3s（宽带）；工作台合成每帧 < 6ms（只重算受影响 texel）。
- 首页物理 22–30 个刚体保持 60fps；超出 36 个时移除最早的。
- 照片懒加载；切换视图时 `dispose()` 不再使用的几何体与纹理。

---

## 11. 分阶段与验收

### 阶段一：地基 + 工作台（本阶段最重要）
1. 清理旧站，搭建新目录结构、importmap、`main.js` 路由与全局导航外壳、印章 logo、`base.css` 设计 token。其它视图先放一个排版正确的标题占位。
2. `renderer.js`（§4）、`carriers.js`（§5.1 全部回转体 + GLB 载体支持）、`bodyTextures.js`（§6.5 前四种）。
3. `surface.js` + `xipi.js`（§6 全部）。
4. `studio.js` 完整流程（§7.5）：选胎、配色、11 道工序、荫干过场、剖面卡、工具条、示范、成器、导出 PNG、打印工艺单（存入展柜可先写入 localStorage，展柜页阶段二做）。
5. `serve.mjs` MIME、`check.mjs` 新检查、`.claude/launch.json` 不要动（Claude 已配置）。
6. 在 `docs/CODEX-NOTES.md` 写：完成了什么、没完成什么、待确认问题、已知问题。提交。

**验收（Claude 在浏览器逐条检查）：**
- 8 个载体都能选；回转体轮廓与 §5.1 一致，表面无接缝、无黑斑、无法线翻转。
- 刷漆有刷毛条纹与湿光；荫干后光泽收敛；砂纸有粉尘；批灰有刮痕且细磨后消失。
- **打磨显纹时，凸起处出现由内到外的同心色环，顺序与配方一致，螺钿在环心闪出虹彩；磨过处哑光，抛光后镜面反射环境。** 这一条达不到就不算完成。
- 剖面卡与实际状态一致；所有工序目标、提示、撤销、示范可用；`Enter`/`T`/`Z`/空格可用。
- 控制台无报错；1440×900 下工作台 ≥ 50fps。

### 阶段二：其余视图
首页漆器堆（§7.1）、漆史（§7.2）、胎与漆（§7.3）、髹饰（§7.4）、展柜（§7.6）、去工作室（§7.7）、字体子集（§9）。提交。

### 阶段三：打磨与交付
按 Claude 的验收意见修改；手机布局；`README.md` 重写（中文：项目介绍、本地运行、部署到 gh-pages、目录结构、内容来源）；`check.mjs` 全绿。提交。

### 阶段四：第 12 道 · 戗金（§7.5.1）
**验收（Claude 在浏览器逐条检查）：**
- 抛光之后进入「戗金」，轨上显示 12 道且第 12 道与前面隔开；纹样稿 4 张小卡可切换，稿线是器身上一圈有颗粒的白粉带饰，环绕处无缝；8 个载体都落在器身最宽、最好看的位置（漆板是横穿板面的一条带）。
- 针刀刻出的线连续、等宽、边缘干净，快速拖动也不断；转台开着按住不动能车出整圈线；刻痕在推光漆面上读作一道哑光的细槽（凹槽有明暗）。
- 丝绵只把金揉进刻痕，漆面上不留金；上金后是有金属反光的金线，几乎与漆面齐平；粉线被擦掉。成器后稿线全部消失。
- 示范一下：沿稿线刻一圈再上金，3–4 秒内完成并达成目标。撤销、`1`/`2`、`Enter`、`T`、`Z` 可用；最后一道主按钮为「成器 →」。
- 存入展柜、成品图、工艺单都带着金线与纹样名；去工作室仍是 11 个热点；髹饰页有戗金三格图。
- 首页漆器堆、前 11 道的外观与数值检查不变；`check.mjs` 全绿；控制台无报错；元宝上 `setGuide` ≤ 120ms，刻线时每帧合成 < 6ms。

### 阶段五：上一道与重置本道（§7.5.2）
**验收（Claude 在浏览器逐条检查）：**
- 任一道重置后，漆面、剖面卡、进度环、漆点数、显纹度与磨穿量都回到进入这一道时的数值；撤销记录清空。
- 从第 9 道连退到第 6 道：每退一步，当前这道的漆被撤掉、上一道的结果还在；再一路前进，荫房过场照常；最后成器的样子与没回退过的流程一致。
- 第 1 道「← 重新配色」回到配色页，能换配方重新开始；成器页「← 回到上一道」回到戗金，金线、纹样选中状态都还在，场景回到工作台光照；修改后再成器、存入展柜只覆盖同一件。
- 有改动时两个按钮都要点两次；示范与荫干期间禁用；手机布局不溢出。
- `check.mjs` 增加检查点往返测试（拍点 → 改动若干通道 → 还原后所有通道与 `sums` 逐值相等，全 0 通道不占拷贝）并全绿；元宝还原 ≤ 150ms；控制台无报错。
