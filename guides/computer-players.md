# 电脑玩家

在大厅的玩家栏里选择。三个等级使用同一套程序，只有参数不同；**没有额外的钱、视野或速度**，看到的和付出的都和人一样。

| | 新手 | 中等（默认） | 困难 |
| --- | --- | --- | --- |
| 每隔多少 tick 思考一次 | 45 | 20 | 10 |
| 矿厂 | 1 | 2 | 4 |
| 战车工厂 | 1 | 1 | 2 |
| 最多作战单位 | 14 | 32 | 60 |
| 第一次进攻不早于 | 7200 tick 且 330 秒 | 5400 tick 且 190 秒 | 4500 tick |
| 两次进攻的间隔 | 170 秒 | 75 秒 | 无 |
| 同时行动的部队 | 1 | 1 | 3 |
| 侦察、占油井、集中火力、碾压步兵 | 否 | 是 | 是 |
| 超级武器 | 否 | 是 | 是 |
| 修理车辆、偷袭矿车、按对手选兵种 | 否 | 否 | 是 |

全部参数和说明在 [levels.ts](../src/game/bot/commander/levels.ts)。

列表里还有“AI-木桩”（只展开基地，练手用）和“自定义 AI”（见下文）。在[僵尸模式](zombies.md)里，电脑玩家是你的队友。

## 代码

[src/game/bot/commander](../src/game/bot/commander)：

| 文件 | 负责 |
| --- | --- |
| `CommanderBot.ts` | 总指挥，按等级安排其他部分 |
| `Architect.ts`、`sites.ts` | 造什么建筑、放在哪里 |
| `Purse.ts` | 钱怎样分配 |
| `Recruiter.ts` | 造什么单位 |
| `Sight.ts` | 记住看到过的敌人 |
| `strength.ts`、`fire.ts` | 估计双方强弱、选择目标 |
| `General.ts`、`Troop.ts` | 防守、进攻、撤退 |
| `Errands.ts` | 侦察、工程师、矿车等杂事 |
| `Orders.ts` | 发出命令，避免重复 |

[BotFactory.ts](../src/game/bot/BotFactory.ts) 按大厅的选择建立对应的电脑玩家。

## 规则

- 电脑玩家只通过 [src/game/api](../src/game/api) 里的接口读取对局、下命令。
- 联机时，它在**每台**电脑上各算一遍，必须得出同样的命令：只用对局的随机数，不用时间、画面和语言。见[对局模拟](simulation.md)。
- 思考要省时间。困难等级每 10 个 tick 才思考一次，重活分散到多个 tick。

## 自定义 AI

在大厅选择“自定义 AI”并上传 zip。脚本在沙盒里运行（[BotSandbox.ts](../src/game/ai/thirdpartbot/BotSandbox.ts)），接口和例子见 [example/README.md](../src/game/ai/thirdpartbot/example/README.md)。

`src/game/ai/thirdpartbot/builtIn` 里还有一个较早的内置电脑玩家，来源见 [NOTICE](../NOTICE)。

## 测试

```bash
bun test ./src/test/sim/CommanderBot.test.ts
bun test ./src/test/sim/ComputerPlayers.test.ts
```

完整对战的测试需要规则文件，缺少时会跳过，见[测试](testing.md)。
