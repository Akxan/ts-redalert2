# 素材与配方

本仓库的模型、图标、声音、音乐、字体和载入图都由 [scripts](../scripts) 里的程序生成，成品放在 [public/res](../public/res)。没有下载的素材，也没有原版游戏的内容。各工具的完整说明写在它自己的 README 或文件开头，这里只给出入口。

## 一览

| 素材 | 程序 | 成品 | 需要 |
| --- | --- | --- | --- |
| 3D 模型 | [scripts/models](../scripts/models/README.md) | `public/res/models/*.pack`、`packs.json` | 只需 Node；拍照检查需要 Chrome |
| 自制录音 | [scripts/sound](../scripts/sound/README.md) | `public/res/sound`，清单在 `src/engine/vfx/sound` | Python（numpy、scipy、Pillow），ffmpeg |
| 音乐 | `scripts/music` | `public/res/music` | Python（numpy、scipy、matplotlib），clang，ffmpeg，Apple 处理器 |
| 侧边栏图标 | `scripts/icons` | `public/res/icons` | Node；打包需要 Chrome 和 Playwright |
| 载入画面 | [scripts/loading](../scripts/loading/README.md) | `public/res/loading` | Node |
| 像素字体 | `scripts/font` | `public/res/fonts` | Python（fontTools） |
| 菜单里的世界地图 | `scripts/menu` | `src/gui/shell/world/data` | Python（numpy、scipy、Pillow、geopandas、shapely）和 Natural Earth 的公有领域数据 |
| 自制地图 | `scripts/maps` | `public/cdn/maps`（不在仓库里） | `generator` 还需要仓库外的绘图工具；`index.mjs` 只需 Node |
| 三种语言的文字 | `scripts/strings`（只检查） | `public/res/locale` | Node，见[界面与文字](interface.md) |

`.gitignore` 忽略了整个 `scripts/`，虽然里面的文件已在仓库中。新增脚本要用 `git add -f`。

## 3D 模型

```bash
node scripts/models/build.mjs allied --each --model GAPOWR              # 重做一个模型
node scripts/models/build.mjs --each --jobs 2                           # 全部，约 50 分钟
node scripts/models/preview.mjs --fresh --pack allied --model GAPOWR --check   # 检查错误，不需要浏览器，约半分钟
node scripts/models/shoot.mjs --fresh --model HTNK --zoom 2,4 --out x.png      # 用游戏自己的画面拍照（需要 Chrome 和显卡）
```

- 源文件是 `scripts/models/packs/<来源>.mjs`，用代码画出形状。名字以 `_` 开头的只在点名时才做。
- 成品是 `<名字>.pack`，`packs.json` 是清单。游戏按清单下载，见[启动](startup.md)。
- 规则在 [REAL.md](../scripts/models/REAL.md)（比例、三级细节、面数、活动零件），建筑看 [BUILDINGS.md](../scripts/models/BUILDINGS.md)，车辆看 [VEHICLES.md](../scripts/models/VEHICLES.md)。
- 改了 `lib/palette.mjs` 后运行 `node scripts/models/build.mjs --palette`，更新 `src/engine/view3d/model/MasterPalette.ts`。

**增加一个模型**：在一个来源里加一个以原版图像名（大写）命名的函数 → `--check` → `shoot.mjs` 从远处和近处各看一次 → `build.mjs` 写入成品 → 若需要新的动作，在 `src/engine/view3d/things` 对应的 `*Skin.ts` 里处理 → 在 `FigureSamples.ts` 登记新的外观。

质量要求：按实物比例；远近都清楚；不用贴纸代替形状；炮塔、车轮、旋翼、雷达等会动的都要能动；朝向正确。

## 图标

```bash
node scripts/icons/build.mjs --only gi --look      # 只画一个，看 scripts/icons/painted/gi.png
node scripts/icons/build.mjs                       # 全部，并打包
node scripts/icons/build.mjs --only gi,mtnk        # 重画两个并重新打包
```

画好的单张图标留在 `scripts/icons/painted`，不在仓库里。所以刚克隆的仓库要先运行一次全部，才能用 `--only` 打包。清单写在 `src/gui/screen/game/component/hud/icons/iconAtlas.json`。

## 音乐

```bash
python3 scripts/music/render.py menu               # 可一次写多首
```

曲目在 `scripts/music/pieces`。第一次需要几分钟，中间文件约占 3 GB 磁盘。之后用 `check.py` 检查成品。

## 声音

见[声音](sound.md)和 [scripts/sound/README.md](../scripts/sound/README.md)。检查成品：`python3 scripts/sound/check_packed.py`。

## 字体

```bash
python3 scripts/font/build_font.py <文件夹>         # 文件夹必须已存在
```

两种像素字体：显示用的 5×7，正文用的 13 像素。字形画在同目录的文本文件里。界面文字用到新的字母或符号时，要先在这里补上。

## 载入画面

```bash
node scripts/loading/build.mjs france               # 重画一张，10 到 20 秒
```

## 地图清单

```bash
node scripts/maps/index.mjs [文件夹] [--original]
```

每次增减地图后运行，写出 `index.json`；大厅只提供清单里的地图。`--original` 表示这些地图需要原版游戏的图像。

## 不能放进仓库的东西

- 原版游戏的任何文件、截图和录音。
- 来路不明的下载素材、系统朗读的人声。
- `public/cdn`：替代素材和自制地图只留在本机，不在仓库里，服务器和上传脚本也不会发送其中的 `.mix`。
