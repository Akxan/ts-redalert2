# 可破坏地形

大厅选项“可破坏地形”（`breakableTerrain`）打开时，炮火可以打碎悬崖和巨石。原版没有这条规则。旧录像里没有这个选项，所以保持原样。

## 玩家看到什么

1. 炮弹打在悬崖上，先出现裂纹（共 4 级）。
2. 裂纹满了，一段崖壁塌成碎石坡，步兵和车辆还不能通过。
3. 继续轰炸，碎石被压成坡道，步兵和车辆都能走。
4. 巨石和岩石地也能打碎。崖上的单位会跟着落下并受伤；建筑会受损。

桥由大厅里原有的另一个选项控制（`destroyableBridges`）：先开裂，再整段垮塌，桥上的单位一起落下。武器对桥的伤害是原版的两倍（`Warhead.ts` 的 `BRIDGE_DAMAGE`）。

强制攻击用 Ctrl + 点击，指着悬崖时光标会提示能不能打。

## 需要多少火力

数值在 [rockPower.ts](../src/game/breach/rockPower.ts) 和 [rocks.ts](../src/game/breach/rocks.ts)：

| 对象 | 需要 |
| --- | --- |
| 悬崖的一段 | 1000，约等于四辆中型坦克射击 25 秒 |
| 坡道每往前一步 | 500 |
| 巨石 / 最大的巨石 | 300 / 450 |
| 岩石地面 | 600 |
| 岩石小摆设 | 100 |

| 武器 | 效果 |
| --- | --- |
| 子弹 | 只能造成裂纹，最多到 75 % |
| 单发伤害超过 150 | 超出部分按两倍计算 |
| 用来炸毁整座建筑的炸药 | 最多按 600 计算 |
| 自爆卡车 | 3000，至少波及 5 格 |
| 核弹 | 6000 |

掉落伤害：车辆 10 起，每多落一级加 15，最多 50；建筑 10。至少高出两级的边缘才算悬崖。

## 代码

| 文件（[src/game/breach](../src/game/breach)） | 作用 |
| --- | --- |
| `BreachTrait.ts` | 入口：接收爆炸，记录每段岩石受了多少伤，按时塌落 |
| `findCut.ts`、`Cut.ts` | 找出要塌的一段，以及它通向哪里 |
| `GroundPlan.ts`、`Excavation.ts` | 算出新的地面高度和坡道 |
| `ramps.ts`、`RampPictures.ts` | 坡道的形状和图像 |
| `site.ts` | 哪些地方不能塌：离出生点、桥太近 |
| `moveGround.ts` | 真正改变地图：高度、通行、对象位置 |
| `rockFall.ts` | 上面的单位和建筑怎样落下 |
| `rocks.ts` | 巨石、岩石地和小摆设 |

改变地图之后，寻路、通行区域、小地图和电脑玩家都用新的地形。

画面由事件 `TerrainBreachEvent` 和 `RockDamageEvent`（[src/game/event](../src/game/event)）触发，在 [src/engine/vfx/breach](../src/engine/vfx/breach)：裂纹、碎块、尘土和塌落的过程。单位在塌落期间随地面移动由 [GroundRide.ts](../src/engine/vfx/core/GroundRide.ts) 负责。规则在塌落开始时就已生效，画面随后追上，所以动画长短不影响结果。

## 联机和录像

- 爆炸先记下，在 tick 末尾依次处理；同一个 tick 最多计算 4 次地形，其余排到后面，避免卡顿。
- 地面写进地图哈希（联机第一回合前的 `map` 检查）和 `BreachTrait` 的哈希。

## 测试

`src/test/sim/Breach*.test.ts` 和 `BridgeFall.test.ts`。工具在 `breachKit.ts`、`breachFixture.ts` 和 `landscape.ts`，可以用文字画出小地图。

```bash
bun test ./src/test/sim/BreachTrait.test.ts
bun test ./src/test/sim/BreachWays.test.ts
```
