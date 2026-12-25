# 僵尸模式

所有玩家在同一阵营，一起守住基地，抵御一波波僵尸。可以一个人玩，可以带电脑队友，也可以在家庭网络或自己的服务器上和朋友合作。

## 怎样开始

- **一个人或带电脑队友**：主页 → “僵尸模式”。在玩家栏里加入电脑，它们都是队友。
- **和朋友一起**：开一个房间，房主打开“僵尸模式”，把房间码告诉朋友。只有房主能改选项。见[联机](online.md)。

| 选项 | 可选 | 默认 |
| --- | --- | --- |
| 僵尸强度 | 简单、普通、困难 | 普通 |
| 坚守波数 | 5、10、15、25、无尽 | 15 |
| 准备时间 | 1 分钟、标准、5 分钟、8 分钟 | 标准 |
| 尸变 | 开、关 | 开 |

守住选定的波数就获胜；“无尽”一直打到失守。自己的建筑和部队全部失去才算失败；失败的玩家可以继续看队友打，队友守住了就一起获胜。

## 一波是怎样进行的

- 开始前至少 20 秒，会说明僵尸从哪一面来，小地图和屏幕边缘有标记。越往后，同时进攻的方向越多，最多四面。
- 僵尸从地下爬出来，离建筑至少 24 格（地图太小时会近一些）。**还在往外爬的僵尸不能跳、不能冲锋、不能吼**，这是反应的时间。
- 只剩 3 个僵尸时，这一波就算击退，每位玩家得到 $500 加上每波 $150，然后有至少 45 秒休整。最后一波要全部消灭。
- 每多一个队友（电脑也算），僵尸多 75%。大雾、暴雪、风暴和夜晚最多再多 25%。
- 地图上从一开始就有几个站着不动的僵尸，靠近或在附近开火会惊醒它们。

## 僵尸的种类

| 名称 | 从第几波起 | 特点 | 对付的办法 |
| --- | --- | --- | --- |
| 行尸 | 1 | 走得慢；倒下后有 15%～35% 的机会再站起来 | 火烧、爆炸、碾压：这样死的不会再起来 |
| 僵尸士兵 | 2 | 头盔和防弹衣挡住前 5 次命中的大部分伤害 | 用射速快的武器先打掉护具 |
| 尸犬 | 2 | 最快，成群扑人；被它咬死的人很快尸变 | 围墙、机枪碉堡 |
| 疾行者 | 3 | 跑得快，能跳过围墙和部队 | 防线后面也要留人 |
| 喷酸者 | 4 | 远处喷酸液；站在酸液里的车辆，装甲暂时减半 | 离开酸液，用射程更远的武器 |
| 毒爆者 | 5 | 冲进人群自爆，留下只伤人的毒气 | 趁它还远时打掉，部队散开 |
| 蛮尸 | 6 | 血多，会冲锋，能掀翻轻型车辆；压不死 | 重型坦克、防御建筑集中火力 |
| 尸王 | 每 5 波 | 吼声让周围的僵尸变快，还会从地下召来更多 | 先清掉它身边的，再集中火力 |

第一次遇到一种僵尸时，屏幕上会有一句提示。

**尸变**：被僵尸咬死、或死在毒气里的士兵，几秒后会变成僵尸站起来；被毁车辆里最多有两名乘员也会这样。简单难度下只有一半的人会尸变。

## 代码

对局规则在 [src/game/horde](../src/game/horde)，和其他规则一样必须在每台电脑上得到相同的结果（见[对局模拟](simulation.md)）。

| 文件 | 负责 |
| --- | --- |
| [zombieOpts.ts](../src/game/horde/zombieOpts.ts) | 选项、默认值，检查网络和录像里来的值 |
| [HordeTrait.ts](../src/game/horde/HordeTrait.ts) | 波次的开始和结束、奖励、尸变、胜负 |
| [waves.ts](../src/game/horde/waves.ts)、[kinds.ts](../src/game/horde/kinds.ts) | 每波的强度和组成 |
| [zombieRules.ts](../src/game/horde/zombieRules.ts) | 生命、速度、武器，写法和原版规则文件相同 |
| [Abilities.ts](../src/game/horde/Abilities.ts)、[Hazards.ts](../src/game/horde/Hazards.ts) | 各种能力，酸液和毒气 |
| [HordeMind.ts](../src/game/horde/HordeMind.ts)、[FlowField.ts](../src/game/horde/FlowField.ts) | 去哪里、怎样绕过或拆掉围墙 |
| [SpawnPlaces.ts](../src/game/horde/SpawnPlaces.ts) | 从哪里爬出来 |

- 所有僵尸共用一张寻路图，每 90 tick 更新一次，不为每个僵尸单独寻路。同时在地面上的最多 260 个，其余的在地下等着。
- 画面和声音只听信号（[hordeSignals.ts](../src/game/horde/hordeSignals.ts)），绝不改动对局：画面在 [src/engine/vfx/horde](../src/engine/vfx/horde)，声音在 [src/engine/vfx/sound/horde](../src/engine/vfx/sound/horde)。
- 经典 2D 画面里没有僵尸的图像，用原版平民、士兵等的动作代替。
- 模型的配方在 [dead.mjs](../scripts/models/people/dead.mjs)，声音的配方在 [horde.py](../scripts/sound/make_env/horde.py)。
- 录像里记着选项，所以能回放。两边的游戏版本必须相同。

测试：

```bash
bun test ./src/test/sim/Horde.test.ts
bun test ./src/test/sim/HordeAbilities.test.ts
bun test ./src/test/sim/HordeTogether.test.ts
bun test ./src/test/vfx/HordeModule.test.ts
```

## 还没有核对的

- 两台真实电脑通过互联网合作。
- 三个以上玩家时的难度。
