# 架构

本文说明代码分成哪几层、各层谁可以依赖谁，以及一局对战从点击菜单到结算页的全过程。

## 一句话

对局规则（`src/game`）是一个确定性的模拟：同样的开局和同样的命令，在每台电脑上得到完全相同的结果。画面、声音、界面都只读取它，从不改写它。

## 分层

```mermaid
flowchart TD
  GUI["src/gui<br>菜单、对局界面、选项"] --> ENGINE
  GUI --> NET
  GUI --> GAME
  subgraph ENGINE["src/engine 画面和声音"]
    R["renderable、gfx<br>经典 2D 画面、公用绘图"]
    V3["view3d<br>3D 画面"]
    VFX["vfx<br>特效"]
    S["sound<br>声音"]
    V3 <--> VFX
    VFX --> R
    V3 --> R
  end
  ENGINE -->|只读| GAME["src/game<br>对局模拟"]
  NET["src/network<br>回合、录像、局域网、联机"] --> GAME
  SERVER["server<br>联机服务器"] --> ONLINE["src/network/online<br>公用的消息和常量"]
  NET --- ONLINE
  GAME --> DATA["src/data<br>文件格式、地图、文字表"]
  ENGINE --> DATA
```

| 规则 | 说明 |
| --- | --- |
| `src/game` 不引用 `gui`、`network`、`engine/vfx`、`engine/view3d` | 目前没有这样的引用，请保持。它只从 `src/engine` 取少量枚举，例如 `type/ObjectType`、`type/TiberiumType` |
| 画面、声音、特效不改对局 | 写回一个字段，联机和录像就会不同步，见[对局模拟](simulation.md) |
| `server` 只引用 `src/network/online` | 服务器不载入引擎，不模拟对局 |
| `src/engine` 不引用 `src/gui` | 只剩一处例外：`src/engine/gameRes/GameRes.ts` 打开导入页 |
| `src/tools` 和 `src/test` 可以引用一切 | 其他代码不引用 `src/test`；对 `src/tools` 只有少数入口：`DevToolsApi`、测试场、观众互动对战 |

## 目录

| 目录 | 内容 |
| --- | --- |
| [src/data](../src/data) | MIX、SHP、VXL、HVA、TMP、CSF、INI、地图的读取；虚拟文件系统在 `vfs/` |
| [src/game](../src/game) | 模拟：`gameobject`（单位和建筑）、`order` 和 `action`（命令）、`rules`（INI 规则）、`trait`、`weather`、`breach`、`conduction`、`bot`、`ai` |
| [src/engine](../src/engine) | `renderable`（经典画面）、`gfx`（公用绘图）、`view3d`、`vfx`、`sound`、`gameRes`（导入游戏文件） |
| [src/network](../src/network) | `gamestate`（回合、录像）、`lan`（局域网）、`online`（经过服务器） |
| [src/gui](../src/gui) | `screen/mainMenu`、`screen/game`、`screen/options`、`shell`（全屏菜单外壳） |
| [src/performance](../src/performance) | 画质分级、设备识别、自动调节 |
| [src/language](../src/language) | 选择语言、早期文字、数字格式 |
| [src/tools](../src/tools) | 测试场、性能测试、观众互动对战 |
| [src/test](../src/test) | 测试，见[测试](testing.md) |
| [server](../server) | 联机服务器和房间码服务台 |
| [build](../build) | Vite 插件：版本号、压缩副本、房间码服务台、文件清单 |
| [public](../public) | 网页文件；`public/res` 是自制素材和文字表 |
| [scripts](../scripts) | 生成素材和检查文字的程序，见[素材与配方](assets.md) |

## 从打开网页到主菜单

1. [index.html](../index.html) 载入 [src/main.tsx](../src/main.tsx)，再到 `App.tsx` 和 [src/Application.ts](../src/Application.ts)。
2. `Application` 读取 [public/config.ini](../public/config.ini)、语言和文字，然后寻找游戏文件：浏览器里已有就直接打开，没有就显示导入页（[GameResImporter.ts](../src/engine/gameRes/GameResImporter.ts)）。
3. [src/Gui.ts](../src/Gui.ts) 建立界面，`MainMenuController` 显示主菜单。
4. 对局代码是单独的一部分（[src/gui/matchCode.ts](../src/gui/matchCode.ts)），主菜单出现后才在后台下载。细节和下载量见[启动](startup.md)。

## 一局对战的一生

```mermaid
sequenceDiagram
  participant M as 菜单或房间
  participant G as GameScreen
  participant L as GameLoader
  participant T as 回合管理
  participant A as GameAnimationLoop
  M->>G: 地图、玩家、选项
  G->>L: 载入规则、地图、图像
  L->>L: GameFactory.create 建立对局
  G->>G: WorldView 建立画面、特效、声音，并预热显卡
  G->>T: 开始回合
  loop 每一帧
    A->>T: 执行到期的 tick
    A->>A: 绘制
  end
  T->>G: 对局结束
  G->>M: 结算页，再回到来处
```

| 步骤 | 文件 |
| --- | --- |
| 选图和设置 | `src/gui/screen/mainMenu` 下的 `lobby`、`lan`、`online` |
| 进入对局 | [GameScreen.ts](../src/gui/screen/game/GameScreen.ts) |
| 载入 | [GameLoader.ts](../src/gui/screen/game/GameLoader.ts)，[GameFactory.ts](../src/game/GameFactory.ts) |
| 回合 | 单人 `SoloPlayTurnManager`、录像 `ReplayTurnManager`（[gamestate](../src/network/gamestate)），局域网 `LanLockstepTurnManager`（[lan](../src/network/lan)），服务器联机 `NetworkTurnManager`（[online](../src/network/online)） |
| 画面 | [WorldView.ts](../src/gui/screen/game/WorldView.ts)：建立特效（`createBattlefieldVfx`）和 3D 画面（`Battlefield3D`） |
| 预热 | [src/engine/gfx/rehearsal](../src/engine/gfx/rehearsal)：开战前先画一遍会用到的着色器，避免第一次开火时卡顿 |
| 主循环 | [GameAnimationLoop.ts](../src/engine/GameAnimationLoop.ts)：先算 tick，再画一帧 |
| 录像 | `ReplayRecorder` 记录每个回合的命令；重放时重新模拟一遍 |
| 结算 | [src/gui/screen/mainMenu/score](../src/gui/screen/mainMenu/score) |

## 玩家的一次点击

1. `src/gui/screen/game/worldInteraction` 判断点中了什么、能下什么命令。
2. 命令变成一个 `Action`（[src/game/action](../src/game/action)），放进队列。
3. 回合管理器把它发给所有电脑，约定在同一个回合执行。
4. `Game.update()` 在这个回合执行它，单位状态改变，同时发出事件。
5. 画面从状态算出位置和姿态；特效和声音听事件。

所以按下鼠标和单位动起来之间，联机时有一小段固定的延迟，见[联机](online.md)。

## 三个要点

- **出错时退回**：3D 画面建立失败会换回经典画面；某个特效模块出错只会关闭这一个模块。
- **比例**：1 格 = 256 个世界单位 = 5 米，模型、声音距离、特效都按这个比例。
- **没有全局通信总线**：模拟发事件（`src/game/event`），特效之间用信号（`src/engine/vfx/core/VfxSignals.ts`），其余通过构造参数传递。
