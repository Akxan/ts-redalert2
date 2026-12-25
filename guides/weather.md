# 天气

天气分成两半：**规则**在 [src/game/weather](../src/game/weather)，每台电脑算出同样的结果；**画面**在 [src/engine/vfx/weather](../src/engine/vfx/weather)，只负责显示。

## 玩家能选什么

| 选择 | 说明 |
| --- | --- |
| 随机变化 | 按战区的气候自动更换 |
| 关闭 | 没有天气 |
| 下雨、雷暴、浓雾、下雪、沙尘暴、大风、冰雹、暴风雪、冻雨、热浪、太阳雨、龙卷风、极光 | 固定为一种 |

- 单人对局：对局中随时可以更换，约 8 秒完成；关闭约 4 秒。
- 联机：由房主在房间里决定，所有人一样。电脑较慢时，可以只在自己的选项里选“不显示雨雪”，规则不受影响。
- 编号在 [WeatherMode.ts](../src/game/weather/WeatherMode.ts)。录像里存有这些编号，不能改动旧的。

## 规则部分

[WeatherPlan.ts](../src/game/weather/WeatherPlan.ts) 用自己的随机数（`WeatherDice.ts`）排出整局的天气：

- 开局时强度为四分之一，40 秒后达到完整强度。
- 每种天气持续 110 到 300 秒；冰雹、太阳雨、暴风雪更短，龙卷风 150 到 190 秒，一局最多一次。
- 两种天气之间用 28 到 50 秒慢慢过渡。
- 出现的机会由战区决定（[climate.ts](../src/game/weather/climate.ts)）：雪地多雪，沙漠多沙尘，月球没有天气。前一种天气也会影响后一种。

天气影响这些规则：

| 影响 | 条件 | 位置 |
| --- | --- | --- |
| 地面湿度、水坑、结冰、泥 | 有天气时 | `GroundWeather.ts`、`MudClimate.ts`、`puddles.ts`、`hollows.ts` |
| 水会导电 | 选项“水会导电” | [src/game/conduction](../src/game/conduction) |
| 雨雪熄灭树火，大风让火蔓延更快 | 选项“树木可以燃烧” | [TreeFireTrait.ts](../src/game/trait/TreeFireTrait.ts) |

其余都只是画面：天气不改变移动速度、视野和射程，龙卷风也不伤害任何单位。

### 水中导电

磁暴武器和闪电击中水面或积水时，电流一格一格向外传，不分敌我：

- 在水里依次剩下 60、45、25、12、6 %；在水坑里是 40、22、10 %。
- 湿度达到 40（最高 100）才有能导电的水坑。
- 步兵和动物受到全部电流，两栖和气垫车辆一半，舰船 35 %，陆地车辆 25 %。自己发射电流的单位不受影响。
- 桥上的单位不受桥下电流影响。

## 画面部分

| 文件 | 作用 |
| --- | --- |
| `WeatherDirector.ts` | 说明此刻是什么天气、多强 |
| `WeatherStage.ts` | 各部分共用的贴图、噪声、阵风和光 |
| `WeatherView.ts` | 画出空气里的一切 |
| `WeatherPart.ts` | 一种现象的接口；`HailFall`、`HeatWave`、`Tornado`、`NorthernLights` 等实现它 |
| `layers/` | 经典画面和 3D 画面里的各个图层 |
| `tinder.ts` | 木头和草此刻多容易着火（只用于画面里的草火） |

天气留下的东西由别的模块画：

- 地面的积雪、水坑、泥、沙、冰：`src/engine/view3d/ground` 里的 `coverShader.ts`、`snowShader.ts`、`sandShader.ts`、`iceSnow.ts`，数值来自规则部分。
- 建筑和车辆上的雪、沙、泥、雨水：`src/engine/view3d/things/Covers.ts`、`Grime.ts`，特效模块 `patina` 和 `exposure`。
- 被车轮推开、被风吹走的雪：特效模块 `snow`。
- 风：所有东西都向 `ctx.air`（[src/engine/vfx/air](../src/engine/vfx/air)）询问某处的风。
- 声音：`src/engine/vfx/sound/WeatherSound.ts`、`RareWeather.ts`、`Thunder.ts`。

## 规矩

- 雪、水、泥、锈都要慢慢出现、慢慢消失。
- 地面上的东西跟着地面，不跟着镜头。
- 数量用 `weatherDensity` 控制，最低画质只剩约八分之一。
- 闪电风暴（超级武器）和天气里的雷暴是两回事；前者在特效模块 `storm`。

## 测试

```bash
bun test ./src/test/sim/WeatherPlan.test.ts
bun test ./src/test/sim/WeatherTwoComputers.test.ts
bun test ./src/test/sim/ConductionPath.test.ts
```
