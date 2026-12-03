# 蜀作 · 髹

一个把线上体验接到线下漆艺工作室的静态教学网站。从首页的漆器堆进入工坊，选胎、配色，按十二道工序完成一件作品。前 11 道来自实物流程板。抛光后进入第 12 道戗金，可从卷云、回纹、缠枝中选稿，也可以自由刻。用针刀刻线，再用丝绵把金粉揉进刻痕。成器后可以保存作品图、打印 A4 工艺单，或把作品放进自己的展柜。

漆史展台随阅读进度更换器物。「胎与漆」可以在同一只瓶上比较八种胎体。「髹饰」展示犀皮与剔犀的剖面，并用三格图说明戗金的刻、擦金胶与上金。「去工作室」可点选实物流程板上的 11 个编号，查看对应工序的实际用时。

「文物修复」收录纪录片《大漆灵粹行》和三处古建的修复影像。可以在示意匾面上依次除尘、补灰、补漆、补金，再用紫外灯查看修补痕迹和五步档案。「缘德隆」介绍工作室的课程、文创作品、进校园活动与展示点地址。「荣誉墙」可按分组近看，点影片会进入放映厅。「去工作室」的流程板下还可筛选、放大查看 30 张工作室实物照片。

## 栏目与操作

| 底部栏目 | 页面与直达地址 |
| --- | --- |
| 漆器堆 | 首页 `#home` |
| 识漆 | 漆史 `#learn/history`、胎与漆 `#learn/material`、髹饰 `#learn/technique` |
| 动手 | 髹漆工坊 `#make/studio`、我的展柜 `#make/cabinet` |
| 工作室 | 缘德隆 `#workshop/about`、文物修复 `#workshop/restore`、荣誉墙 `#workshop/honors`、去工作室 `#workshop/visit` |

点击底部栏目会回到本标签页上次阅读的位置，首次进入从该栏目第一页开始。用页眉的栏目条切页，手机可横向滑动。页尾「下一篇」按表中顺序继续阅读，「去工作室」的下一篇回到首页。原有单层地址会自动转到对应页面。右上角「?」可查看当前页面的操作说明。

进入髹漆工坊后，「‹ 离开工坊」回到来处，直接打开工坊时回首页。成器后点击「存入展柜」，再点状态行中的「去展柜看看 →」即可查看刚完成的作品。

在「我的展柜」点器物，或在名签上按回车，将作品拿到眼前。拖动可左右转动或俯仰，滚轮或双指缩放，双击回正。键盘方向键旋转，`+`、`-` 缩放。静置三秒后器物缓缓自转。点「放回展架」、按 `Esc` 或点空白处可放回，点另一件名签可换件。展签列出胎、四道配色、螺钿、戗金纹样和工序，可保存成品图、打印工艺单，或在三秒内再次点按确认移出。手机展签在器物下方，可在抽屉内滚动。启用系统的减少动效偏好时，器物直接就位，关闭自转与景深。

戗金时按 `1` 或 `2` 切换针刀和丝绵，`T` 开关转台，`Z` 撤销上一笔，达标后按 `Enter` 成器。换稿会保留刻痕和已上的金，并清空撤销记录。展柜、成品图与工艺单都会显示所选纹样的名称。

「重置本道」可以清掉这一道的笔触，从进入时的漆面重新做。「← 上一道」也会清掉本道的改动，但会退回上一道，接着先前的结果补做。有改动时，须在三秒内再点一次确认，按 `Esc` 可取消。第 1 道的「← 重新配色」可在同一件胎上另选配方。成器后点「← 回到上一道」可继续戗金，保留原有金线和稿线。修改后再存入展柜，会更新原作品。

## 本地运行

在仓库根目录打开 PowerShell，使用 Codex 应用自带的 Node。

```powershell
$nodeExe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\cua_node\bin\node.exe'
& $nodeExe scripts/serve.mjs
```

如果 Node 已在 PATH 中，可运行 `node scripts/serve.mjs`。默认从根路径打开首页，或直达[髹漆工坊](http://localhost:4173/#make/studio)与[文物修复](http://localhost:4173/#workshop/restore)。已有 4173 服务时直接使用。单独验证 GitHub Pages 子路径时，启动参数为 `--base-path /shu-craft-lab/`。站点直接加载 ES 模块，使用支持 WebGL 2 的浏览器即可体验 3D 视图。字体、照片、模型、three.js 和 cannon-es 均随站提供。

展柜保存在当前浏览器、当前来源的 `localStorage` 中，键名为 `shuzuo.cabinet.v1`。更换设备或站点地址时，可以带走导出的 PNG 和打印的工艺单。

## 部署到 GitHub Pages

1. 在 `gh-pages` 分支根目录同步 `dist/` **里面的全部内容**，包括隐藏文件 `.nojekyll`。发布根目录应直接包含 `index.html`、`assets/` 和 `.nojekyll`。
2. 提交并推送该发布分支。在仓库的 **Settings → Pages** 中选择 **Deploy from a branch**，分支为 `gh-pages`，目录为 `/ (root)`。
3. 发布完成后从仓库子路径 `/shu-craft-lab/` 打开首页，再刷新一个带 hash 的内页。后续发布沿用相同目录结构。

## 目录

| 路径 | 内容 |
| --- | --- |
| `dist/index.html` | 静态入口、importmap、品牌与全站导航 |
| `dist/assets/js/views/` | 四个栏目下十个页面的交互与生命周期 |
| `dist/assets/js/core/` | 共享渲染器、物理、载体、漆面计算和贴图 Worker |
| `dist/assets/js/ui/` | 工具条、荫房仪表、灯箱、展柜存储、图片导出、工艺单，以及文物修复的播放器、修匾画布与荣誉展墙 |
| `dist/assets/js/data/content.js` | 年代、史料说明、胎材、技法、配方、工序与照片目录 |
| `dist/assets/js/data/motifs.js` | 三种戗金带饰的折线单元与边线 |
| `dist/assets/css/`、`img/`、`fonts/` | 屏幕与打印样式、印章和光标、本地字体 |
| `dist/assets/models/`、`photos/`、`vendor/` | GLB 模型、工作室原图与缩略图、浏览器依赖（均在 `dist/assets/` 下） |
| `dist/assets/restore/`、`dist/assets/video/` | 文物修复照片及 `thumb/` 缩略图、纪录片 MP4、海报和进度预览雪碧图 |
| `scripts/` | 本地服务器、交付检查、字体子集工具 |
| `tools/blender/make_models.py` | 四件非回转器物的模型和预览生成脚本 |
| `docs/` | 设计简报与阶段交付记录 |

## 内容与实物

`dist/assets/js/data/content.js` 与纹样单元由美术与内容负责人维护。漆史和技法资料取自中国非物质文化遗产网、人民日报、新华网及央视新闻的相关报道，逐项出处和原文链接见内容文件的 `SOURCES` 及「去工作室」页。照片摄于线下漆艺工作室，前 11 道工序取自现场流程板，戗金是犀皮漆完成后加做的装饰。

## 重建字体

增改文字后，在仓库根目录运行以下命令。生成器读取内容、入口、路由以及各视图和界面组件的文字，加入 ASCII 与中文标点，生成 Noto Serif SC 的 600、900 两个字重，并更新 `dist/assets/css/fonts.css`。

```powershell
& $nodeExe scripts/build-fonts.mjs --offline
```

加上 `--offline` 会直接用本机的 Noto Serif SC 可变字体制作两个字重。省略此参数时优先使用 Google Fonts CSS2，网络不可用时转为本机制作。此 Windows 工作站会自动查找字体、Python 和 HarfBuzz。其它环境可用 `NOTO_SERIF_SC`、`FONT_PYTHON`、`HARFBUZZ_SUBSET_LIB` 分别指定字体文件、Python 3 可执行文件及支持固定可变字轴的 HarfBuzz 子集库。字体授权见 [OFL.txt](dist/assets/fonts/OFL.txt)。

## 重建 Blender 模型

装有 Blender 的工作机可从仓库根目录执行以下命令，将元宝、耳杯、漆弓和残片导出到模型目录，预览图写入 `qa/model-previews/`。

```powershell
blender --background --factory-startup --python tools/blender/make_models.py -- dist/assets/models qa/model-previews
```

如果 Blender 未加入 PATH，将 `blender` 替换为其可执行文件的完整路径。这条命令会重新生成四个 GLB；日常预览直接使用仓库中的成品即可。

## 验证

```powershell
& $nodeExe scripts/check.mjs
```

检查覆盖十个页面路由、七个旧地址的目标、站内链接、栏目记忆与回退、模块依赖、GLB 材质槽、胎体、照片、字体、配方、十二道工序和流程板的 11 个热点，并逐项核对 `RESTORE` 引用的原图、缩略图、影片、海报和预览图。漆面回归包括跨 UV 缝笔触、色环、抛光、粉线、刻痕、金属反光，以及首页成品贴图的逐字节比对。

预览服务运行时，可用 `& $nodeExe scripts/bench-qiangjin.mjs` 在本机 Chrome 测八种载体，也可在命令末尾加 `yuanbao` 单测元宝。一次 1024 × 1024 元宝测试中，首次过卷云稿为 13.8 ms，常规刻线和快拖的单帧合成最高分别为 0.3 ms、0.6 ms。采样条件和验收记录见 [CODEX-NOTES.md](docs/CODEX-NOTES.md)。
