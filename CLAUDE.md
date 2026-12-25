# CLAUDE.md

网页版《红色警戒 2》引擎：TypeScript、three.js 0.183（WebGL 2）、React 19、Vite 8，GPL-3.0。
目标：3D 8-bit 风格的画面，自然的物理和天气，真实的声音，在普通和老旧电脑上也流畅。

## 和项目主人合作
- 用中文交流（回复、进度、命令说明都用中文）。代码注释、提交信息用英文，一句话说清"为什么"。
- 每完成一步就提交并推送到分支 `upgrade`；没做完的放 `wip/<主题>`。不改 `main`，不强推。
- 没有验证过的东西不说"做好了"：说明测了什么、没测什么。
- 会改变对局规则的改动先问。画面、声音、性能、错误修复可以直接做。
- 仓库是公开的：不提交原版游戏文件、密钥、个人邮箱、本机路径、家庭网络地址，也不提交系统朗读声音。

## 常用命令
```bash
npm ci
npm run dev                                   # 开发服务器
npm run build                                 # 网页版，输出 dist/
npm run release                               # 网页 + 联机服务器，输出 release/（服务器默认端口 8080）
bun test ./src/test/vfx/Crowns.test.ts        # 单个测试，路径以 ./ 开头
bun test ./src/test/sim                       # 一个目录
npm run test:rendering                        # 绘制和着色器的检查，用 Node 运行，不需要浏览器
node scripts/strings/audit.mjs                # 列出玩家会看到的所有文字
node scripts/models/build.mjs allied --each --model GAPOWR   # 重做一个模型包
```
- 全部测试请逐个文件分开跑（每个文件一个进程）：放在同一个进程里，少数测试会互相影响。
- 类型检查有几百条历史遗留错误，只看改动有没有带来新的错误。
- 一部分测试需要 `public/res/models/packs.json` 里有真实模型清单，或 `public/cdn` 里有游戏素材；缺少时会显示 skip，不等于通过。

## 目录
| 位置 | 内容 |
|---|---|
| `src/game` | 对局模拟：规则、单位、命令、电脑玩家（`bot`）、地形破坏（`breach`）、水导电（`conduction`） |
| `src/network`, `server` | 锁步联机、局域网房间、联机服务器 |
| `src/engine/view3d` | 3D 画面：`pipeline`（渲染顺序）、`ground`、`model`、`plants`、`light`、`things` |
| `src/engine/vfx` | 特效模块，在 `createBattlefieldVfx.ts` 里按更新顺序登记 |
| `src/engine/renderable`, `gfx` | 经典 2D 画面和公用绘图 |
| `src/engine/sound` | 播放、音量、原版声音 |
| `src/gui` | 菜单、对局界面、选项 |
| `src/performance` | 画质分级、设备识别、自动调节 |
| `src/test` | 测试，目录和被测部分对应 |
| `public/res` | 模型包、声音、音乐、字体、三种语言的文字 |
| `scripts` | 生成模型、图标、声音、音乐、字体、地图和检查文字的程序 |
| `guides`, `deploy` | 说明文档和部署文件 |

## 必须遵守
**模拟（`src/game`）**
- 这是锁步联机：同样的命令在每台电脑上必须得到同样的结果。随机数只用 `game.generateRandomInt`；不用 `Math.random`、`Date`，不依赖画面、语言、画质或 `Set`/`Map` 的偶然顺序。
- 基础速度每秒 15 个 tick（`GameSpeed.BASE_TICKS_PER_SECOND`），大厅速度在此之上加倍。
- 优化后要比较哈希（`game.getHash()`），结果必须和之前一样。

**画面和特效**
- 画面只读取模拟，绝不写回去；使用自己的随机数（`VfxRandom`）。更新里的异常可能中断对局，缺数据时要能继续。
- 比例：1 格 = 256 单位 = 5 米。
- 每个着色器最多 16 张贴图，合并后要重新数（地面着色器已接近上限）。单元测试不编译 GLSL：改了着色器一定要看实际画面。
- 贴图传给显卡后，内存里的数据会被释放。之后还要颜色时用 `findColor` 或 `readPaint`，不要读 `picture.image.data`。
- 迷雾下面的东西不画、不出声，也不能泄露信息。
- 雪、水、泥、锈迹都是慢慢出现、慢慢消失；转动镜头时，地面上的东西不能跟着滑动。
- 每个特效都遵守五档画质的上限；没有变化时不耗时，每帧不新建对象。
- 3D 和经典 2D 两种画面都要能用，中途可以切换。

**界面和文字**
- 所有文字放在 `public/res/locale/{zh-CN,en-US,es-ES}.json`，三种语言同时加；键名写完整，不要拼接。
- 对话框能用 Esc 关闭；1280×760 到 4K 都要清楚。

**声音**
- 原版录音优先，自制声音只补空缺。画面可以是 8-bit，声音必须真实。不下载来路不明的素材。

## 提交前
1. 跑和改动有关的测试；改了画面就亲眼看截图。
2. 检查暂存内容里没有私人信息和原版游戏文件。
3. 改了玩家能看到的东西，同时更新 `guides/` 里的说明。
