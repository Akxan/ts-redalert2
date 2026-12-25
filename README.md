# ts-redalert2

[English](README.en.md) · [全部文档](guides/README.md) · [更新记录](CHANGELOG.md) · [许可证](LICENSE)

在浏览器里运行的《命令与征服：红色警戒 2》引擎，开源，用 TypeScript 重写了对局规则，用 three.js（WebGL 2）绘制战场，用 React 制作菜单和对局界面。可以和电脑对战、在家庭网络里对战、通过自己的服务器联机，也可以回放录像。

本仓库提供引擎和自制素材，**不提供原版游戏的图像、声音、音乐和地图**。第一次打开时，需要从自己拥有的《红色警戒 2》里导入（见[原版游戏文件](#原版游戏文件)）。

## 这个分支新增了什么

- **可以转动的 3D 战场**：鼠标滚轮缩放，按住右键拖动可以 360° 转动。建筑、车辆、舰船、飞机、步兵、树木都有自制 3D 模型，画面保持 8-bit 像素风格。随时可以换回经典 2D 画面。[说明](guides/view3d.md)
- **天气**：雨、雷雨、雾、雪、暴雪、冰雹、沙尘、大风、冻雨、热浪、龙卷风、极光等。泥地、积雪、积水和锈迹会慢慢出现，也会慢慢消失。[说明](guides/weather.md)
- **可以破坏的地形**：悬崖和巨石可以被炮火打碎，塌出一条能走的坡道；桥会开裂、垮塌。[说明](guides/breakable-land.md)
- **特效**：命中痕迹按材质区分，残骸、燃烧的树、海面油污、水中导电、风吹动的草木和旗帜等。[说明](guides/effects.md)
- **声音**：原版录音优先，自制录音只补原版没有的地方；另有 13 首自制音乐，给没有 `theme.mix` 的玩家使用。[说明](guides/sound.md)
- **三个等级的电脑玩家**：新手、中等、困难，不靠额外的钱、视野或速度取胜。[说明](guides/computer-players.md)
- **僵尸模式**：独自、带电脑队友或和朋友一起守住基地，抵御一波波僵尸。8 种僵尸各有能力，被咬死的人会尸变。[说明](guides/zombies.md)
- **联机**：家庭网络里用 8 位房间码直接连接；也可以架设自己的服务器，用链接邀请。[说明](guides/online.md)
- **三种语言**：简体中文、英文、西班牙文。[说明](guides/interface.md)

尚未完成：《尤里的复仇》只有部分基础支持，不能当作完整可玩。

## 需要什么

| | 要求 |
| --- | --- |
| 浏览器 | 支持 WebGL 2 的电脑浏览器。构建目标是 Chrome / Edge 94、Firefox 100、Safari 15.4 或更新 |
| 运行开发服务器和构建 | Node.js 22.12 或更新 |
| 运行测试 | Bun 1.3 或更新 |
| 运行已构建好的联机服务器 | Node.js 20 或更新 |

老旧电脑也可以尝试：画质分五档，默认自动选择。见[性能](guides/performance.md)。

## 快速开始

```bash
git clone https://github.com/Akxan/ts-redalert2.git
cd ts-redalert2
git switch upgrade
npm ci          # 或者 bun install --frozen-lockfile
npm run dev
```

打开终端里显示的 `https://` 地址，端口是 4000。证书由开发服务器自己生成，浏览器会提示不受信任，选择继续访问即可。只想让本机访问时，用 `npm run dev -- --host 127.0.0.1`。

生成可以部署的版本：

```bash
npm run release                                   # 输出到 release/
PORT=8080 node release/server/server.mjs          # 网页和联机服务器在同一个端口
```

部署到自己的服务器，见[部署说明](guides/deploy-vps.md)。

## 原版游戏文件

需要 `ra2.mix`、`language.mix` 和 `multi.mix`；有 `theme.mix` 时会使用原版音乐。版本应为 1.006。

- 在首次打开的页面里选择已安装的游戏文件夹，或选择含有这些文件的压缩包（zip、7z、rar、tar、自解压 exe），也可以直接拖进窗口。
- 文件只保存在这个浏览器里，不会上传。无痕窗口里可以玩，但关闭页面后要重新导入。

代码里还支持一套自制的替代素材：打开 `/play.html` 使用替代素材，打开 `/own.html` 换回自己的文件。**这套替代素材和随附的自制地图没有放进仓库**，所以刚克隆下来的仓库里 `/play.html` 不能开始游戏，需要自己的原版文件。3D 模型、自制声音和音乐在仓库里。

没有任何游戏文件时，也可以打开开发服务器上的 `/src/test/rendering/scale.html`，看生成图形的绘制测试。

## 操作

| 操作 | 作用 |
| --- | --- |
| 滚轮 | 缩放 |
| 按住右键拖动 | 转动视角（3D 画面） |
| 点击中键 | 恢复默认视角和缩放 |
| 按住中键拖动、方向键、鼠标移到屏幕边缘 | 移动地图 |
| 左键点击 / 框选 / 双击 | 选择单位 / 选择一片 / 选择屏幕上所有同类单位 |
| 左键点击地面或目标 | 移动、攻击、进入等（可在选项里改用右键下令） |
| 右键点击 | 取消选择或取消当前操作 |
| Shift + 点击 | 依次执行多个命令 |
| Ctrl + 点击 | 强制攻击，也可以打岩石和悬崖 |
| Ctrl + Shift + 点击，或先按 A 再点击 | 边移动边攻击 |
| Alt + 点击，或先按 V 再点击 | 强制移动 |
| Alt + 点击侧边栏的单位图标（触屏：长按） | 连续生产：一直造这种单位；再点一次停止 |
| S / G / X / D | 停止 / 警戒 / 散开 / 部署 |
| T / P | 选择同类单位 / 选择所有作战单位 |
| Ctrl + 数字，数字，Alt + 数字 | 编队，选择编队，把镜头移到编队 |
| Q / W / E / R | 侧边栏：建筑 / 防御 / 步兵 / 车辆 |
| K / L | 修理 / 出售 |
| H / 空格 | 回到基地 / 到最近发生的事件 |
| J 或 Pause，减号 / 等号 | 暂停，减速 / 加速（单人对局） |
| I | 显示或隐藏左下角的操作提示 |
| Ctrl + R | 性能面板 |
| Esc | 菜单 |

所有按键都可以在“选项 → 键盘”里更改。

## 文档

| 读者 | 文档 |
| --- | --- |
| 玩家 | [常见问题](guides/troubleshooting.md) · [性能与画质](guides/performance.md) |
| 第一次看代码 | [架构](guides/architecture.md) · [对局模拟](guides/simulation.md) · [测试](guides/testing.md) |
| 画面和声音 | [3D 画面](guides/view3d.md) · [特效](guides/effects.md) · [天气](guides/weather.md) · [可破坏地形](guides/breakable-land.md) · [声音](guides/sound.md) |
| 玩法和界面 | [电脑玩家](guides/computer-players.md) · [界面与文字](guides/interface.md) |
| 联机和部署 | [联机](guides/online.md) · [部署](guides/deploy-vps.md) · [启动与下载量](guides/startup.md) |
| 素材制作 | [素材与配方](guides/assets.md) |

## 许可证

代码以 [GNU GPL v3.0](LICENSE) 发布：可以使用、修改和再分发；分发修改过的版本时，必须同样以 GPL-3.0 公开源代码，并保留版权声明。没有任何担保。第三方代码和素材的来源见 [NOTICE](NOTICE)。

《命令与征服：红色警戒 2》属于 Electronic Arts。本项目与 Electronic Arts 无关，不提供原版游戏文件；请使用自己合法拥有的游戏。
