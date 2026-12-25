# 文档目录

[回到首页](../README.md) · [更新记录](../CHANGELOG.md)

## 玩家

- [常见问题](troubleshooting.md)：打不开、卡顿、没有声音、连不上时怎么办
- [性能与画质](performance.md)：五档画质，自动选择，性能面板
- [把游戏放到自己的服务器上](deploy-vps.md)（[English](deploy-vps.en.md)）

## 第一次看代码

按这个顺序读：

1. [架构](architecture.md)：分层、目录、一局对战从点击到结算
2. [对局模拟](simulation.md)：tick、锁步、随机数、哈希、禁止的写法
3. [测试](testing.md)：怎样运行，哪些会跳过，哪些看不到
4. 然后读与自己的改动有关的一篇

## 画面和声音

- [3D 画面](view3d.md)：一帧怎样画出来，模型，地面，限制
- [特效](effects.md)：全部模块，信号，怎样增加一个
- [天气](weather.md)：规则和画面
- [可破坏地形](breakable-land.md)
- [声音](sound.md)：录音清单，混音，规矩

## 玩法、界面、联机

- [电脑玩家](computer-players.md)
- [僵尸模式](zombies.md)：选项，波次，8 种僵尸和对付的办法
- [界面与文字](interface.md)：菜单、对局界面、三种语言
- [联机](online.md)：房间码、服务器、消息、回合、限制

## 制作和发布

- [素材与配方](assets.md)：模型、图标、声音、音乐、字体、地图
- [启动与下载量](startup.md)
- [部署](deploy-vps.md)

写在代码旁边的说明：[模型](../scripts/models/README.md)、[录音](../scripts/sound/README.md)、[载入画面](../scripts/loading/README.md)、[自定义 AI](../src/game/ai/thirdpartbot/example/README.md)。

## 写文档的规矩

- 中文，短句，先说结论；一篇不超过约 250 行。首页另有英文版，内容要一致。
- 每个路径、命令、选项和数字都要能在代码里找到。
- 同一件事只写一处，其他地方用链接。
- 改了玩家能看到的东西，同时更新这里和[更新记录](../CHANGELOG.md)。
- 不写本机路径、个人姓名、邮箱、家庭网络地址，不放原版游戏的图片。
