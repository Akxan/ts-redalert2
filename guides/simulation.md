# 对局模拟

`src/game` 计算整局对战：移动、开火、伤害、经济、天气规则、电脑玩家。它必须是**确定性**的：同样的开局、同样的命令、同样的顺序，在任何电脑、任何浏览器上得到完全相同的结果。联机和录像都靠这一点，网络上只传命令，不传单位位置。

## 时间

- 基础速度是每秒 15 个 tick（[GameSpeed.ts](../src/game/GameSpeed.ts) 的 `BASE_TICKS_PER_SECOND`）。
- 大厅里的速度换算成每秒 tick 数：速度 6 是 60，速度 5 是 45，其余是 60 ÷ (6 − 速度)。
- 游戏内的时间只看 tick。模拟里没有“现在几点”。

`Game.update()`（[Game.ts](../src/game/Game.ts)）每个 tick 依次做：

1. 电脑玩家：执行它们排队的命令，再让它们思考（`BotManager`）。
2. 每经过 1 秒游戏时间，检查一次胜负。
3. 更新单位和建筑，顺序由 [UpdateOrder.ts](../src/game/UpdateOrder.ts) 固定。
4. 更新整局的 trait（电力、雷达、迷雾、天气等）。
5. 执行推迟到 tick 末尾的事，再处理地图触发器和倒计时。
6. `currentTick` 加 1。

## 回合和锁步

命令不会马上执行。回合管理器先收齐所有人这一回合的命令，再让每台电脑在同一回合执行；没有收齐就等待。这就是锁步（lockstep）。单人对局也走同一条路，只是不用等别人。联机的细节见[联机](online.md)。

命令执行时抛出错误，这条命令在**每台**电脑上都会被丢弃，所以结果仍然一致。

## 命令

| 概念 | 位置 | 说明 |
| --- | --- | --- |
| `Action` | [src/game/action](../src/game/action) | 玩家的一次操作，会通过网络发送并写进录像：下令、选中、放置建筑、出售、修理、生产队列、超级武器、信标、结盟、投降、选择天气 |
| `Order` | [src/game/order](../src/game/order) | 给单位的命令：移动、攻击、占领、部署、进入、采矿、警戒等 |
| `Task` | [src/game/gameobject/task](../src/game/gameobject/task) | 单位为完成命令而做的一步步动作 |

增加一种 `Action` 需要：`ActionType` 里的编号（只能加在末尾，不能改动旧编号）、一个动作类、一个工厂并登记到 `ActionFactoryReg.ts`、解码和编码的测试。

## 行为拆成 trait

- 单位和建筑的行为在 [src/game/gameobject/trait](../src/game/gameobject/trait)。trait 实现 `interface/` 里的 `Notify…` 接口，在对应的时刻被调用，例如 `NotifyTick`、`NotifyDamage`、`NotifyDestroy`。
- 整局的行为在 [src/game/trait](../src/game/trait)：电力、生产、迷雾、辐射、超级武器、箱子、僵局检测等。
- 其中四个只在对应的选项打开时才存在：树木燃烧 `TreeFireTrait`、地形破坏 `BreachTrait`、水中导电 `ConductionTrait`、天气 `WeatherTrait`。

## 随机数

只用 `game.generateRandomInt(min, max)` 和 `game.generateRandom()`。两者来自同一个梅森旋转随机数（[Prng.ts](../src/game/Prng.ts)），种子由对局编号和开始时间决定。

- **多抽一次或少抽一次，之后所有结果都会改变。** 所以不能在只有某一台电脑会走到的分支里抽。
- 天气有自己的随机数（`src/game/weather/WeatherDice.ts`），不会影响战斗。
- 画面用 `VfxRandom` 或由坐标算出的散列，绝不碰模拟的随机数。

## 哈希

`game.getHash()` 把最近的随机数、下一个对象编号、所有对象、玩家、联盟和 trait 合成一个数。`getHashParts()` 依次分开给出这六部分，不同步时可以看出是哪一部分。

- 录像里存有哈希，重放时逐个比较。
- 服务器联机时，每 60 回合比较一次（`TURNS_PER_CHECKSUM`），少数派会被请出对局。
- 新增一个会影响结果的状态时，要把它放进对应对象或 trait 的 `getHash()`。

## 禁止的写法

| 不要用 | 原因 | 改用 |
| --- | --- | --- |
| `Math.random`、`Date`、`performance.now` | 每台电脑不同 | `game.generateRandomInt`、`game.currentTick` |
| `Math.sin`、`Math.cos`、`Math.pow`、`Math.hypot`、非整数次的 `**` 等 | 各浏览器的最后几位小数不同 | [GameMath](../src/game/math/GameMath.ts) 和 `src/game/math` 里的向量、矩阵 |
| three.js 的向量和矩阵 | 内部使用上面这些函数 | `src/game/math` |
| `localeCompare`、`toLocaleString` | 取决于语言 | 普通比较 |
| 读取画面、声音、选项、画质 | 每个玩家不同 | 只读规则和 `GameOpts` |
| 依赖 `Set` 或 `Map` 的偶然顺序 | 建立顺序可能不同 | 明确排序，例如按对象编号 |

## 改变规则

任何会改变对局结果的改动都会让旧录像走样。因此：

1. 在 [GameOpts.ts](../src/game/gameopts/GameOpts.ts) 增加一个可选字段。旧录像里没有这个字段，就按旧规则运行。
2. 读取录像时补上旧行为，参考 [Replay.ts](../src/network/gamestate/Replay.ts) 对 `calmFires` 的处理：雨雪熄灭树火是后来加的规则，旧录像保持原样。
3. 在大厅加开关和三种语言的文字，联机时由房主的设置统一决定。
4. 会改变玩法的改动要先征得项目主人同意。
5. 有意改变规则后，用 `bun scripts/recordings/record.ts 新名字` 再录一局小对战，和规则一起提交；[已有的录像](../src/test/replay/recordings)不删除也不重录，它们证明旧录像仍按旧规则播放。

纯优化不能改变结果：改动前后用同一局对战比较 `getHash()`。

## 有关的测试

| 目的 | 文件 |
| --- | --- |
| 没有画面的完整对战 | [headlessMatch.ts](../src/test/sim/headlessMatch.ts)，需要规则文件，见[测试](testing.md) |
| 录像重放结果不变 | [ReplayFidelity.test.ts](../src/test/replay/ReplayFidelity.test.ts) |
| 以前录下的对战仍和当时一样，不需要游戏素材 | [OldRecordings.test.ts](../src/test/replay/OldRecordings.test.ts) |
| 两台电脑天气一致 | [WeatherTwoComputers.test.ts](../src/test/sim/WeatherTwoComputers.test.ts) |
| 更新顺序 | [UpdateOrder.test.ts](../src/test/sim/UpdateOrder.test.ts) |
| 地形破坏后仍一致 | [BreachReplay.test.ts](../src/test/sim/BreachReplay.test.ts) |
