# 蜀作 · 髹

一个把线上体验接到线下漆艺工作室的静态教学网站。从首页的漆器堆进入工坊，选胎、配色，按实物流程板走完犀皮漆的十一道工序。成器后可以保存作品图、打印 A4 工艺单，或把作品放进自己的展柜。

漆史展台随阅读进度更换器物。「胎与漆」可以在同一只瓶上比较八种胎体。「髹饰」把剖面示意和工作室照片放在一起，展示磨显与雕刻的区别。「去工作室」可对照照片上的编号查看每道工序的实际用时。

## 本地运行

在仓库根目录打开 PowerShell，使用 Codex 应用自带的 Node。

```powershell
$nodeExe = 'C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\cua_node\bin\node.exe'
& $nodeExe scripts/serve.mjs --base-path /shu-craft-lab/
```

如果 Node 已在 PATH 中，同一条启动命令为 `node scripts/serve.mjs --base-path /shu-craft-lab/`。打开[本地工坊](http://127.0.0.1:4173/shu-craft-lab/)。服务监听 4173 端口，同一台机器上的预览可共用它。站点直接加载 ES 模块，使用支持 WebGL 2 的浏览器即可体验 3D 视图。字体、照片、模型、three.js 和 cannon-es 均随站提供。

七个页面可分别直达 `#home`、`#history`、`#material`、`#technique`、`#studio`、`#cabinet`、`#visit`。展柜保存在当前浏览器、当前来源的 `localStorage` 中，键名为 `shuzuo.cabinet.v1`。更换设备或站点地址时，可以带走导出的 PNG 和打印的工艺单。

## 部署到 GitHub Pages

1. 在 `gh-pages` 分支根目录同步 `dist/` **里面的全部内容**，包括隐藏文件 `.nojekyll`。发布根目录应直接包含 `index.html`、`assets/` 和 `.nojekyll`。
2. 提交并推送该发布分支。在仓库的 **Settings → Pages** 中选择 **Deploy from a branch**，分支为 `gh-pages`，目录为 `/ (root)`。
3. 发布完成后从仓库子路径 `/shu-craft-lab/` 打开首页，再刷新一个带 hash 的内页。后续发布沿用相同目录结构。

## 目录

| 路径 | 内容 |
| --- | --- |
| `dist/index.html` | 静态入口、importmap、品牌与全站导航 |
| `dist/assets/js/views/` | 七个视图的交互与生命周期 |
| `dist/assets/js/core/` | 共享渲染器、物理、载体、漆面计算和贴图 Worker |
| `dist/assets/js/ui/` | 工具条、荫房仪表、灯箱、展柜存储、图片导出与工艺单 |
| `dist/assets/js/data/content.js` | 年代、史料说明、胎材、技法、配方、工序与照片目录 |
| `dist/assets/css/`、`img/`、`fonts/` | 屏幕与打印样式、印章和光标、本地字体 |
| `dist/assets/models/`、`photos/`、`vendor/` | GLB 模型、工作室原图与缩略图、浏览器依赖（均在 `dist/assets/` 下） |
| `scripts/` | 本地服务器、交付检查、字体子集工具 |
| `tools/blender/make_models.py` | 四件非回转器物的模型和预览生成脚本 |
| `docs/` | 设计简报与阶段交付记录 |

## 内容与实物

`dist/assets/js/data/content.js` 由美术与内容负责人维护。漆史和技法资料取自中国非物质文化遗产网、人民日报、新华网及央视新闻的相关报道，逐项出处和原文链接见该文件的 `SOURCES` 及「去工作室」页。照片摄于线下漆艺工作室，犀皮漆的十一道工序取自现场流程板。

## 重建字体

增改文字后，在仓库根目录运行以下命令。生成器读取内容、入口、路由以及各视图和界面组件的文字，加入 ASCII 与中文标点，生成 Noto Serif SC 的 600、900 两个字重，并更新 `dist/assets/css/fonts.css`。

```powershell
& $nodeExe scripts/build-fonts.mjs
```

脚本优先向 Google Fonts CSS2 请求子集。网络不可用时，可从本机的 Noto Serif SC 可变字体制作同样的两个字重。此 Windows 工作站会自动查找字体、Python 和 HarfBuzz；其它环境可用 `NOTO_SERIF_SC`、`FONT_PYTHON`、`HARFBUZZ_SUBSET_LIB` 分别指定字体文件、Python 3 可执行文件及支持固定可变字轴的 HarfBuzz 子集库。字体授权见 [OFL.txt](dist/assets/fonts/OFL.txt)。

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

检查覆盖七个路由的模块依赖与入口、资源路径大小写、GLB 材质槽、胎体、原图与缩略图、字体文件、配方与工序，还会运行跨 UV 缝笔触、色环层序和抛光数值回归。桌面和手机视口的交互验证记录见 [CODEX-NOTES.md](docs/CODEX-NOTES.md)。
