# 测试

测试用 Bun 自带的测试工具，全部在 [src/test](../src/test)，目录与被测部分对应。

## 怎样运行

```bash
bun test ./src/test/lang/languages.test.ts      # 一个文件，路径以 ./ 开头
bun test ./src/test/sim                         # 一个目录
npm run test:rendering                          # 绘制和着色器的检查，用 Node 运行，不需要浏览器
npm test                                        # 全部
```

- 测试文件将近 500 个。平时只运行和改动有关的几个。
- 全部运行时，最好每个文件单独一个进程：放在同一个进程里，少数测试会互相影响。

```bash
for f in $(find src/test -name '*.test.ts*'); do bun test "./$f" || echo "失败 $f"; done
```

## 目录

| 目录 | 内容 |
| --- | --- |
| `sim` | 规则、命令、电脑玩家、天气规则、地形破坏；`headlessMatch.ts` 运行没有画面的完整对局 |
| `replay` | 录像重放后结果不变 |
| `online` | 房间、裁判、模拟网络、服务器进程、负载测试 |
| `vfx`、`view3d`、`gfx`、`rendering`、`menuscene` | 特效、3D 画面、绘图、着色器限制、菜单背景 |
| `sound` | 声音和音乐 |
| `gui`、`shell`、`hud`、`lobby`、`matchMenu`、`options` | 界面 |
| `lang` | 三种语言的文字 |
| `performance` | 画质选择和自动调节 |
| `gameRes`、`platform`、`tools`、`joined` | 游戏文件、浏览器差异、测试场、几部分合在一起 |

## 有些测试会跳过

显示 `skip` 不等于通过：

| 缺少 | 跳过什么 |
| --- | --- |
| `public/cdn/game-res/v2` 里的规则文件（不在仓库里） | 完整对局的测试，见 `headlessMatch.ts` 里的 `hasGameFiles` |
| `public/res/models/packs.json` 里的真实清单 | 需要模型的测试 |
| 系统里的 `openssl` | 服务器 HTTPS 的一个测试 |

## 单元测试看不到的

- **着色器**：单元测试只数贴图和检查文字，不编译 GLSL。改了着色器要看实际画面；开发服务器上的 `/?test=glsl` 会编译一遍。
- **画面**：在开发服务器上，`/src/test/rendering/browser.html` 比较合并绘制和单独绘制的像素，`/src/test/rendering/world.html` 显示用生成图形搭成的战场（经典画面，不需要游戏文件），`/models.html` 看单个模型。
- **声音**：测试只能检查清单和时机，要自己听。
- **速度**：见[性能](performance.md)。

## 模拟的测试怎样写

1. 从 `src/test/sim` 里选一个相近的测试照着写。小地图用 `landscape.ts`、`matchFixture.ts`；完整对局用 `startMatch`（`headlessMatch.ts`）。
2. 需要规则文件时，用 `describe.skipIf(!hasGameFiles)`。
3. 检查结果而不是过程，例如“桥塌了，桥上的单位也不在了”。
4. 改动影响结果时，比较两次运行的 `game.getHash()`。

特效的测试用 `src/test/vfx` 里的 `*Fixture.ts`，不需要浏览器。

## 类型检查

```bash
npm run typecheck:entry
npm run typecheck:server
```

代码里还有很多历史遗留的类型错误，主要是缺少类型包和没有使用的名字，所以命令**不会**干净地结束。只看自己的改动有没有带来新的错误：改动前后各运行一次，比较输出。

## 服务器负载

```bash
bun src/test/online/loadTest.ts --rooms 20 --players 8 --minutes 4
```

`--hostile 1` 加入发送垃圾数据的来客。结果见[联机](online.md)。
