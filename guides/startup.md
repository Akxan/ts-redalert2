# 启动与下载量

玩家等的是菜单，不是战斗。所以先显示菜单，对局需要的东西在玩家选地图或等朋友时，在后台下载。

| 时机 | 内容 | 传输量（brotli） |
| --- | --- | --- |
| 打开网页 | `index.html`、样式、程序的 `libraries` 和 `menu` 两部分，同时下载 `config.ini`、`general.csf`、文字表、`ra2cd.mix` | 约 0.95 MB |
| 菜单出现后 | 程序的 `match` 部分 | 约 1.7 MB |
| 对局程序到达后 | `public/res/models` 的模型包，每局都要用的在前；开始对局时立刻让路，对局自己去取需要的 | 全部约 115 MB，一局只用到其中一部分 |
| 用到时 | 自制录音、音乐、图标、载入画面 | 全部约 85 MB |
| 用到时 | 测试场、7z、ffmpeg | |

表里的数字是 2026 年 12 月 25 日构建的结果，会随内容变化。

程序到达之前显示一条移动的进度条，它只需要样式表（[pixel-theme.css](../public/css/pixel-theme.css) 里的 `#root:empty`）。再次访问时，文件名带散列的文件来自浏览器缓存，其他文件只问一声“有没有变化”，合计约 4 KB。

## 组成

| 文件 | 作用 |
| --- | --- |
| [build/programParts.ts](../build/programParts.ts) | 把所有模块分成 `libraries`、`menu`、`match` 三个文件 |
| [build/earlyFiles.ts](../build/earlyFiles.ts) | 让浏览器在下载程序的同时，下载程序马上要用的文件 |
| [build/packFiles.ts](../build/packFiles.ts) | 列出大文件和它们的摘要；模型用自己的清单 `packs.json` |
| [build/compressedCopies.ts](../build/compressedCopies.ts) | 准备 brotli 和 gzip 副本 |
| [src/gui/matchCode.ts](../src/gui/matchCode.ts) | 说明哪些模块属于对局部分 |
| [PackDownload.ts](../src/engine/gameRes/PackDownload.ts) | 在后台下载大文件，记住进度，对局时让出线路 |

玩家的游戏文件每次从浏览器存储读取；只有名字、大小或日期改变时才重新计算校验值（`LocalPrefs` 里的 `CheckedMixes`）。

## 保持快速

- **通往菜单的路上不用 `import()`。** 每一次都要多一个往返。菜单需要的东西直接静态引用。
- **只有对局或录像才用的界面**从 `src/gui/matchCode.ts` 导出，并加到 `Gui.addMatchScreens`。在菜单里直接引用它，会把它和它的全部依赖搬进菜单部分。
- **`expectScreens`** 告诉 `RootController` 哪些界面还在路上；玩家先点到时会看到提示，下载失败时可以重新加载。
- **对局用的大文件**放进 [vite.config.ts](../vite.config.ts) 里 `packFiles` 指定的文件夹，只用地址请求，不加 `?v=`。模型包的地址带内容标记，清单和对局里一致。
- **每个访客一开始就要的文件**可以加进 `earlyFiles`，地址必须和程序使用的完全一样。
- **新的可压缩文件类型**要加进 [server/compression.ts](../server/compression.ts)。

改动后看 `npm run build` 的输出：大的程序文件应当只有 `libraries`、`menu`、`match`，而且 `menu` 不应突然变大。

## 以前的测量

构建好的网页，10 Mbit/s、50 毫秒延迟的人工线路，HTTP/2，Chrome，Apple M3 Pro，新旧各六次，单位毫秒，中间值：

| | 分包之前 | 分包之后 |
| --- | --- | --- |
| 第一次访问，到询问游戏文件 | 1552 | 1264 |
| 老玩家、缓存为空，到主菜单 | 7296 | 2588 |
| 再次访问，到主菜单 | 4754 | 2537 |
| 点击开始，到战斗的第一帧 | 2598 | 2700 |

这些数字早于 3D 画面和大部分模型，现在进入对局需要更多时间；没有重新测量。剩下的时间主要用来读取 280 MB 的 `ra2.mix`、打开声音设备和菜单动画。
