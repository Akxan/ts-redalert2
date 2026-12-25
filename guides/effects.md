# 特效

[src/engine/vfx](../src/engine/vfx) 里的每一种特效都是一个独立模块：命中、残骸、天气、血迹、灰尘、声音等。模块只读取对局，互相之间用信号通信。某个模块出错时，只有这一个模块被关闭，对局照常进行。

经典 2D 画面自带的少数效果（拖尾、火花、受损冒烟）仍在 [src/engine/renderable/fx](../src/engine/renderable/fx)。

## 模块

在 [createBattlefieldVfx.ts](../src/engine/vfx/createBattlefieldVfx.ts) 里登记，**登记顺序就是更新顺序**。

| 目录 | 作用 |
| --- | --- |
| `air/AirModule` | 汇总风：阵风、旋翼、爆炸、发动机、火焰，其他模块通过 `ctx.air` 询问某一处的风 |
| `terrain` | 弹坑、履带印、水坑、泥、积雪、血迹，都写在地面上 |
| `breach` | 悬崖和岩石开裂、崩塌 |
| `weather` | 雨、雾、雪、沙、风、闪电，见[天气](weather.md) |
| `patina` | 建筑上的锈、雪、雨水痕迹、污垢 |
| `combat` | 开火、装填、命中、爆炸、核弹 |
| `wreck` | 受损和被毁的车辆、舰船、飞机、建筑、树木 |
| `fire` | 燃烧的树和草 |
| `iron` | 铁幕 |
| `gore` | 士兵中弹和死亡，可在选项里关闭 |
| `sea` | 水面的血、油和漂浮物 |
| `traffic` | 扬尘、履带、溅水、尾迹、脚印、尾气、旋翼吹起的风 |
| `air/wet/WetAirModule` | 风吹过雨幕和湿地面 |
| `ore` | 矿石和宝石 |
| `energy`，`energy/conduction` | 光束、电弧、超级武器；沿水面传播的电流 |
| `radiation` | 辐射 |
| `chrono` | 超时空传送 |
| `storm` | 闪电风暴（超级武器） |
| `motion` | 后坐、点头、颠簸 |
| `hits` | 每次命中留下的痕迹，按材质、角度和力度区分 |
| `exposure` | 天气落在单位身上的样子 |
| `drop` | 伞兵 |
| `grip` | 抓住船的巨型乌贼 |
| `life` | 建筑和自然界的日常活动 |
| `garrison` | 驻守在房子里的士兵 |
| `outdoors` | 天气对房屋、树木、电线和零散物件的影响 |
| `regrowth`，`flora` | 草地恢复；树叶和花草 |
| `snow` | 被推开和吹走的雪 |
| `war` | 远处战线的气氛 |
| `air/dust/DustModule`，`air/HazeModule` | 随风移动的尘土；热空气扭曲画面 |
| `sound/VfxSoundModule` | 以上一切的声音，见[声音](sound.md) |
| `screen` | 震动、冲击波、闪光、8 位像素滤镜 |

公用工具在 `core`：粒子 `ParticlePool`、会弹跳的物体 `BodyPool`、贴花 `DecalPool`、贴图 `SpriteBank`、地面 `GroundModel`、随机数 `VfxRandom`、调色板 `VfxPalette`、碎块 `pieces`。

## 模块的接口

定义在 [VfxContext.ts](../src/engine/vfx/core/VfxContext.ts) 的 `VfxModule`：

| 成员 | 何时调用 |
| --- | --- |
| `name` | 出错信息里显示的名字 |
| `init(ctx)` | 建立时。准备图像、粒子种类，订阅信号。在测试页面也会运行 |
| `connect(world)` | 真正的对局开始时。订阅对局事件 |
| `rehearse()` | 载入画面后面。把平时按需建立的网格先建好并隐藏，让显卡提前认识 |
| `update({ dt, time, realDt })` | 每帧。`dt` 按对局速度计算，暂停时为 0 |
| `onQualityChange(profile)` | 画质改变 |
| `onContextRestored()` | 显卡恢复后，重新画自己的图 |
| `dispose()` | 对局结束 |

`VfxWorld` 只能看不能改。订阅事件用 `world.on(EventType.…, …)`，其他回调包在 `world.guard(…)` 里：这样出错时只关闭这个模块，不会中断对局。迷雾里的位置先问 `world.isRevealed(x, z)`。

## 信号

[VfxSignals.ts](../src/engine/vfx/core/VfxSignals.ts) 里有 35 种信号，让模块不必互相认识。常用的：

| 信号 | 含义 |
| --- | --- |
| `blast` | 爆炸，`power`：0.3 手榴弹，1 坦克，3 建筑，12 核弹 |
| `strike`、`shot` | 炮弹打中装甲、墙或身体；子弹打中地面 |
| `ruin`、`downfall`、`founder` | 车辆或飞机开始毁坏；房屋、桥、树倒下；船沉没 |
| `clatter` | 一块碎片落地，带速度、材质和名称 |
| `splash`、`ripple`、`gust` | 溅水、水波、一阵风 |
| `lightning`、`energy`、`surge` | 闪电、能量武器、电流经过一处（灯会闪） |
| `rock`、`rockShot`、`tremor` | 岩石落下、岩石中弹、地面震动 |
| `wound`、`body`、`fright` | 流血的伤口；身体和装备发出的声响；又亮又响但不造成破坏，会惊飞鸟群 |

例：一处爆炸只发出 `blast`，灰尘、风、声音、积雪、树叶、惊飞的鸟各自响应。

## 增加一个特效

较小的完整例子是 [GripModule.ts](../src/engine/vfx/grip/GripModule.ts)（抓船的乌贼）。

1. 建立目录 `src/engine/vfx/<名字>`，写一个实现 `VfxModule` 的类。
2. 在 `init` 里用 `ctx.sprites`、`ctx.particles`、`ctx.kit` 准备要用的东西；对其他模块的事情做出反应就订阅 `ctx.signals`。
3. 在 `connect` 里订阅对局事件，没有需要时不做任何工作。
4. 数量一律用 `ctx.amount(n)`，它会按画质和当时的负荷缩减。
5. 在 `createBattlefieldVfx.ts` 里登记。放在它读取的模块之后，放在 `VfxSoundModule` 和 `ScreenModule` 之前。
6. 需要声音时，在 `src/engine/vfx/sound` 里处理，不要在模块里直接播放。
7. 写测试：`src/test/vfx` 里的 `*Fixture.ts` 提供没有浏览器的环境，例如 [fixture.ts](../src/test/vfx/fixture.ts)。
8. 看实际画面：3D 和经典两种、五档画质、暂停、迷雾边缘。

## 规则

- 不写模拟，不用模拟的随机数，用 `ctx.random`。
- 只在有事发生时花时间；每帧不新建对象。
- 遵守画质上限（粒子、碎块、贴花的数量见[性能](performance.md)）。
- 留在地上的东西写进地形页，不能随镜头滑动；积累和消失都要慢。
- 迷雾下面不显示、不发声。
- 数据缺失时跳过，不抛错误。
- 新着色器要能预热，贴图不超过 16 张，见[3D 画面](view3d.md)。

## 不开对局也能看

地址 `/#/tests` 打开测试场的目录，分三组：`/#/tests/asset`（体素、精灵、声音）、`/#/tests/mechanic`（建筑、车辆、步兵、飞机）、`/#/tests/scene`（世界、移动、沙盘、性能等）。它们需要游戏文件。

不需要游戏文件的检查：`npm run test:rendering`，以及开发服务器上的 `/src/test/rendering/browser.html`（比较合并绘制和单独绘制的像素）。
