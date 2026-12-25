# 界面与文字

界面分成两部分：全屏菜单（React）和对局界面（主要在画布上绘制，部分用 React）。所有玩家能看到的文字都在三种语言的表里。

## 菜单

| 位置 | 内容 |
| --- | --- |
| [src/gui/shell](../src/gui/shell) | 菜单外壳 `MenuShell.ts`、主页 `HomeMenu.tsx`、键盘和手柄操作、比例 |
| [src/gui/shell/parts](../src/gui/shell/parts) | 统一的按钮、滑块、选择框、列表、对话框、提示等。新页面只用这些部件 |
| `src/gui/shell/world` | 菜单后面的动态世界地图 |
| [src/gui/screen/mainMenu](../src/gui/screen/mainMenu) | 遭遇战 `lobby`、联机 `online`、局域网 `lan`、结算 `score`、模组 `modSel`、关于 `about`、观众互动 `live` 等 |
| [src/gui/screen/options](../src/gui/screen/options) | 选项：常规、图形、声音、键盘、存储 |
| `public/css` | 样式表：`shell.css`、`theatre.css`、`pixel-theme.css`、`pixel-hud.css`、`loading-screen.css` 等 |

开发服务器上的 `/#/tests/parts` 把全部部件放在一页里，改样式时先看它。

规矩：

- 每个对话框都能用 Esc 关闭，每一页都有返回。
- 从 1280 × 760 到 4K 都要清楚，不能有被截断的文字；西班牙文通常最长。
- 文字用像素字体；新的字母或符号先加到 `scripts/font`，见[素材与配方](assets.md)。
- 选项立刻生效，不需要确认；对局中不能改的要说明原因。

结算页 `score` 比较每名玩家的分数、建造、摧毁和损失，看完录像也有同一张表。后三项都是单位加建筑，数字来自模拟里的 `Player`，页面只读取。

## 对局界面

[src/gui/screen/game](../src/gui/screen/game)：

| 位置 | 内容 |
| --- | --- |
| `component/hud` | 侧边栏、雷达、命令栏、单位名册、计时、消息、警报 |
| `worldInteraction` | 鼠标、键盘、框选、光标、命令 |
| `worldInteraction/keyboard` | 按键和命令的对应 |
| `gameMenu` | 对局中的菜单 |
| `loadingScreen` | 载入画面 |
| `ControlLessons.ts` | 左下角的操作提示；学会的提示不再显示 |

### 连续生产

| 操作 | 作用 |
| --- | --- |
| Alt + 左键点击单位图标，触屏长按 | 打开或关闭这种单位的连续生产 |
| 右键 | 和平时一样：先暂停，再取消；取消时连续生产也结束 |
| 普通左键 | 手动订单，排在自动生产的前面；Shift 一次五个 |

- 图标左下角的圆形箭头是标记：绿色表示正在生产，黄色表示现在造不了、正在等待。鼠标提示里写着怎样停止。
- 队列里只多放一个：正在造的加下一个。几种单位在同一条队列里轮流。关闭后，正在造的那个会完成。
- 缺钱、缺电、缺少前提建筑、数量到上限、机场停满时安静等待，能造时继续。所有能造它的工厂都没了，60 秒（对局时间）后自动关闭。
- 建筑和只能有一个的英雄没有连续生产。语音只在开始时报一次，之后“单位就绪”最多每分钟一次。
- 代码在 [RepeatProduction.ts](../src/gui/screen/game/production/RepeatProduction.ts)：它属于玩家自己的页面，只读取队列，并发送和点击图标相同的命令（`UpdateQueueAction`），所以规则、录像和联机都不受影响。命令还在路上时不会再发第二个。开关可以用 `CombatantUi.repeats.read()` 和 `write(value)` 读写。

僵尸模式里，侧边栏的计时处显示当前波数、剩余僵尸和下一波的倒计时。每波开始前会有一句话说明僵尸从哪一面来，小地图和屏幕边缘同时有标记，按标记上写着的键可以跳过去。这类消息最多同时显示两行，会自己消失。只剩几个僵尸时，小地图会标出它们的位置。

默认按键来自游戏文件里的 `keyboard.ini`；本项目新增的命令和它们的按键在 [KeyBinds.ts](../src/gui/screen/game/worldInteraction/keyboard/KeyBinds.ts)。玩家改过的按键存在浏览器里。

## 三种语言

- 语言：简体中文 `zh-CN`、英文 `en-US`、西班牙文 `es-ES`（[languages.ts](../src/language/languages.ts)）。
- 选择顺序：地址里的 `?lang=zh` / `en` / `es` → 保存过的选择 → 浏览器语言 → 英文。
- 更换语言会重新载入页面，所以对局中不能更换。
- 数字、日期和列表的写法在 [formats.ts](../src/language/formats.ts)。
- 文字表：`public/res/locale/zh-CN.json`、`en-US.json`、`es-ES.json`，每份 2000 多个键，三份的键完全相同。某种语言缺少时使用英文。

### 键的写法

| 前缀 | 用途 |
| --- | --- |
| `TS:` | 本项目新增的文字 |
| `STT:` | 鼠标提示 |
| `GUI:` | 原版界面的键 |
| `NAME:` | 单位和建筑的名称 |

占位符 `%s`、`%d`、`%.1f` 或 `{名字}`，三种语言必须一致。键名不分大小写。

### 增加文字

1. 在三份 JSON 里用同一个键各写一条。
2. 代码里写**完整**的键，例如 `strings.get('TS:LanJoin')`。不要拼接键名，检查程序找不到拼接的键。
3. 检查：

```bash
node scripts/strings/audit.mjs --out used-keys.json                  # 列出代码用到的键，指出缺少的
node scripts/strings/check.mjs --list used-keys.json --lang es       # 占位符、长度、混入的中文
bun test ./src/test/lang                                             # 键是否一致
```

用词要自然、简短，不直译。单位名称以原版的中文名为准。

### 增加一种语言

在 `languages.ts` 里登记，准备同名的 JSON 文件，在 `formats.ts` 里检查数字格式，为字体补上缺少的字母，再让 `check.mjs` 认识它。`src/language/earlyTexts.ts` 里有文字表到达之前就要显示的几句话。

## 设置怎样保存

选项保存在浏览器的 `localStorage`，由 [LocalPrefs.ts](../src/LocalPrefs.ts) 管理。图形选项 [GraphicsOptions](../src/gui/screen/options/GraphicsOptions.ts) 按位置保存成一行：新选项只能加在末尾，不能改变旧的顺序。
