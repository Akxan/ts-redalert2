# 联机

每台电脑都自己计算整局对战，网络上只传命令。所以所有电脑必须在同一个 tick 执行同样的命令，而决定“哪条命令属于哪个回合”的只有一处：对局的**裁判**（`MatchAuthority`）。它对游戏内容一无所知。模拟必须遵守的规则见[对局模拟](simulation.md)。

## 怎样一起玩

| | 局域网联机 | 联机（经过服务器） |
| --- | --- | --- |
| 适合 | 同一个家庭网络 | 不同地点，或人数较多 |
| 需要 | 大家打开同一个网址 | [自己的服务器](deploy-vps.md) |
| 进入房间 | 输入 8 位房间码 | 房间列表、快速加入，或带 `?room=` 的邀请链接；可设密码 |
| 线路 | 玩家之间用 WebRTC 直接连接 | WebSocket 连到服务器 |
| 房间规则（`Room`） | 在房主的电脑上 | 在服务器上 |
| 裁判 | 在第一个座位的电脑上，他离开后由下一位接手 | 在服务器上 |
| 刷新网页后 | 线路断开，失去座位 | 回到房间和对局 |

两种方式使用同样的房间规则、消息、裁判和客户端代码。每个人都要有自己的游戏文件，而且内容要一致。

### 一起打僵尸

两种方式都能开僵尸模式的房间。房主在大厅选择僵尸强度、坚守波数、准备时间和尸变，其他人能看到，但不能改；服务器的房间列表会写明“僵尸模式”。所有玩家和电脑都是队友。

- 失去全部基地和部队的人可以继续观看，队友还在，对局就不结束。
- 有人离开时，其他人接着打。
- 服务器只接受允许范围内的选项；发来超出范围的值，线路会被断开（[zombieOpts.ts](../src/game/horde/zombieOpts.ts)）。

## 代码

```
GameAnimationLoop -- NetworkTurnManager -- MatchSession -- MatchLink -+- OnlineClient -- ServerLine -- 服务器：MatchHost -- MatchAuthority
   画面帧              tick、校验           命令、回合      传输        +- LanMatchLink -- LanMeshSession -- 领头电脑的 MatchAuthority
```

| 目录 | 内容 |
| --- | --- |
| [src/network/online](../src/network/online) | 公用部分，以及服务器的客户端 |
| [src/network/lan](../src/network/lan) | 局域网直连 |
| [server](../server) | 服务器；`server/ws` 是不依赖任何包的 WebSocket（RFC 6455） |
| [src/test/online](../src/test/online) | 测试，包括在单独进程里运行打包后的服务器，以及负载测试 |
| [deploy](../deploy) | 服务、反向代理、容器和上传脚本 |

## 房间码（局域网）

- 8 位字母和数字，不分大小写；不用容易看错的 I、L、O、0、1（[roomCode.ts](../src/network/lan/roomCode.ts)）。
- 两个浏览器要先交换连接信息才能直连。这一步经过提供网页的那台电脑上的“服务台”：地址 `/lan-rooms`，代码在 [RoomDesk.ts](../server/RoomDesk.ts)，开发服务器和正式服务器都有。
- 连上以后，对局数据直接在玩家之间传输，不经过服务台。
- 房主关闭房间或离开后，房间码很快失效（房间 60 秒没有消息就删除）。一个地址一分钟内最多输错 20 次；一个房间最多接待 16 位来客。

`LanMeshSession` 在每两名玩家之间保持一条线路：第一条用房间码建立，其余经由它建立。不是发送者自己线路上来的消息不会转发。`LanRoomSession` 在房主电脑上运行 `Room`，房主离开后由下一位成员用最后的状态继续。

对局中领头的电脑离开时，其他人直接转向下一位，由他取最长的回合记录继续。互相失去联系的两组里，人多的一组继续；只剩两个人时，双方都会继续各自的对局。断线后有 10 秒可以恢复。

## 服务器

```bash
npm run release
node release/server/server.mjs
```

`release` 里有网页（`dist`）和服务器程序（一个文件，普通的 Node 20 或更新即可运行）。服务器在同一个端口提供网页、`/online` 上的房间和对局、`/lan-rooms`；它不计算战斗，也不保存游戏文件。收到 SIGTERM 时，先通知所有玩家再退出。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST`、`PORT` | `0.0.0.0`、`8080` | |
| `STATIC_DIR` | `server.mjs` 旁边的 `../dist` | 构建好的网页 |
| `SERVER_PASSWORD` | 无 | 每个想玩的人都要输入 |
| `MAX_CLIENTS`、`MAX_CLIENTS_PER_ADDRESS` | 64、16 | |
| `MAX_ROOMS` | 16 | |
| `RECONNECT_SECONDS` | 120 | 断线后座位保留多久 |
| `LOAD_SECONDS` | 600 | 线路正常但一直没准备好，或在对局里一直追不上的电脑，最多等多久 |
| `DOWNLOAD_MBIT` | 50 | 有对局时，所有下载合计的上限（Mbit/s）；`0` 不限制 |
| `ALLOWED_ORIGINS` | 无 | 其他允许连接的网页，用逗号分隔 |
| `TRUST_PROXY` | 关 | `1`：从 `X-Forwarded-For` 的最后一项取来客地址，只在自己的反向代理后面使用 |
| `TLS_CERT`、`TLS_KEY` | 无 | 不用反向代理时的 HTTPS 证书 |

浏览器只在 `https://` 或 `localhost` 上提供游戏需要的功能。`GET /healthz` 返回运行时间、人数、房间数、对局数和内存。日志只写编号和数字，不写名字、地址和聊天。

### 提供网页文件

- 带 `Cross-Origin-Opener-Policy: same-origin` 和 `Cross-Origin-Embedder-Policy: require-corp`。
- 文件名含散列的缓存一年；其他文件每次询问，没有变化就回答“未修改”。
- 构建时为文件准备 brotli 和 gzip 副本。比原文件旧的副本会被忽略，所以可以直接在服务器上改 `config.ini`，重启后生效。
- 原版游戏的归档（`.mix`、`.mmx`、`.yro`、`.bag`、`.bik`）从不提供，只有本项目自己的 `ra2cd.mix` 例外。

### 负载

`bun src/test/online/loadTest.ts --rooms 20 --players 8 --minutes 4` 用模拟玩家测试。以前在一台 Apple M3 Pro 上（同时在做别的工作，内存限制 256 MB）测得：

| | 1 局 8 人 | 20 局 8 人 |
| --- | --- | --- |
| 处理器 | 一个核心的 1 % | 9 % |
| 内存最多 | 70 MB | 113 MB |
| 命令返回时间（50 / 99 %） | 36 / 72 毫秒 | 36 / 75 毫秒 |

每名玩家每秒收到约 1.9 KB，发送约 0.6 KB。`--hostile 1` 会加入发送垃圾数据的来客。

## 消息

文字消息属于大厅，格式是 JSON；二进制消息看第一个字节：`0` 心跳，`1`–`10` 玩家到裁判，`32`–`39` 裁判到玩家，`64` 地图片段。

**大厅**，定义和检查在 [protocol.ts](../src/network/online/protocol.ts)。新旧版本会互相误解时，要提高 `PROTOCOL_VERSION`。

| 方向 | 消息 |
| --- | --- |
| 客户端 | `hello`（10 秒内的第一条：版本、名字、文件指纹、旧凭证、密码）、`create-room`、`join-room`、`leave-room`、`rename`、`set-choice`、`take-seat`、`ready`、`map-status`、`chat` |
| 只限房主 | `set-options`、`set-seat-kind`、`kick`、`give-host`、`start` |
| 服务器 | `welcome`、`rooms`、`room`（每次变化后的完整状态）、`room-left`、`match`、`send-map`、`chat`、`error` |

房间规则在 [Room.ts](../src/network/online/Room.ts)。`findStartObstacles` 说明为什么还不能开始，房主的按钮和服务器用同一个函数。

**对局**，格式和检查在 [matchMessages.ts](../src/network/online/matchMessages.ts)。

| 玩家到裁判 | | 裁判到玩家 | |
| --- | --- | --- | --- |
| 1 `attach` | 已收到多少回合 | 32 `attached` | 已有多少条你的命令 |
| 2 `progress` | 载入进度 | 33 `players` | 每个座位的状态、延迟、剩余时间 |
| 3 `loaded` | 第一回合前的校验 | 34 `turns` | 回合和速度 |
| 4 `orders` | 命令，带连续编号 | 35 `split` | 不同步 |
| 5 `confirm` | 已执行到哪一回合，每 250 毫秒 | 36 `chat` | 聊天 |
| 6 `checksum` | 校验 | 37 `pong` | |
| 7 `chat` | 聊天 | 38 `over` | 退出原因 |
| 8 `ping` | 带上自己测得的延迟 | | |
| 9 `leave` | 放弃座位 | 39 `taunt` | 谁发了第几句嘲讽 |
| 10 `taunt` | 嘲讽，第 1 到 8 句 | | |

两边都跳过自己不认识的编号（`11`–`31`、`40`–`63`），所以增加一种消息不必提高 `PROTOCOL_VERSION`。但更早的程序遇到不认识的编号会断线，因此新消息要先确认对方认识：`match` 里有 `taunts: true` 才发送嘲讽。

**嘲讽**不是命令：不进入回合，不影响校验，也不会让回合等待。

- 8 句嘲讽默认是 F5 到 F12，在“选项 → 键盘”里可以改；对局菜单的“外交”页有开关，关掉后不发送也听不到。
- 裁判每 4 秒最多转发同一名玩家的一句，收到的人再检查一次；线路跟不上时直接丢掉。
- 有原版录音时播放声音；没有时，消息里写一行“谁嘲讽了谁”（[TauntPlayback.ts](../src/gui/screen/game/TauntPlayback.ts)）。
- 录像会记下听到的嘲讽，重看时在同一时刻播放。

## 回合

- **长度**：约 1/15 秒。速度 6、5、4 时分别是 4、3、2 个 tick，更慢时 1 个。
- **结束**：到时间就结束，不等所有人回答；晚到的命令进入下一回合。所以慢的线路不会拖住别人。
- **自己的命令**：发出去，随回合回来才执行。延迟约等于往返时间加半个回合再加储备。
- **储备**：`PlayoutClock` 看最近 150 个回合的延迟，让 95 % 的回合准时到达，再加 10 毫秒。
- **追赶**：一帧里最多用 8 毫秒计算；落后超过 1 秒用 24 毫秒，超过 5 秒用 120 毫秒。
- **慢的电脑**：延迟超过 1.5 秒时，全体逐步放慢，最多到平时用时的 135 %，低于 0.7 秒后恢复。落后超过 15 秒就不再为它放慢，它自己追赶；[10 分钟里一直没有追近](#慢的电脑)才失去座位。

## 离开和回来

| 情况 | 结果 |
| --- | --- |
| 退出 | 投降，立刻让出座位 |
| 断线 | 座位保留 `RECONNECT_SECONDS`，对局继续，别人看到倒计时 |
| 重新连上 | 从缺少的回合继续；没送到的命令重发，编号保证不丢也不重复 |
| 刷新网页 | 凭证存在 `sessionStorage`，回到对局后从头快速重算 |
| 网页卡住，线路正常 | 保留座位，见[慢的电脑](#慢的电脑) |
| 超时、太慢、违反规则 | 裁判在下一回合放入 `DropPlayer`，所有电脑在同一 tick 移除他 |
| 所有人都不在 | 对局停住，直到有人回来或座位都失效 |
| 服务器停止 | 对局结束，不会保存 |

对局的全部回合留在内存里，8 个人一小时约 1 MB；超过 8 MB 时丢掉最旧的。

### 慢的电脑

第一次准备画面时，网页可能整整几分钟没有反应，什么也发不出来。所以没有消息不等于离开，裁判只看线路：

- **线路正常**：座位一直保留，最多 10 分钟（`PATIENCE_MILLIS`，服务器用 `LOAD_SECONDS`）。载入时从对局建立算起；对局中从最后一次追近算起，落后超过 15 秒的电脑不再拖慢别人，自己追赶。
- **线路断开**：和以前一样，只保留断线后的时间（服务器 `RECONNECT_SECONDS`，局域网几秒）。
- 线路是否正常由浏览器自己回答，不需要网页参与：服务器每 5 秒发一次 WebSocket ping；局域网看 WebRTC 的 `connectionState`。
- 裁判所在的网页自己卡住时，这段时间不算在别人头上。领头的电脑 10 分半钟没有消息，其他人才转向下一位。

等待的人会在载入画面上看到还在等谁、已经多久。按 Esc 或点“退出对局”可以随时回到房间，其他人照常进行。

## 校验

第一回合之前以及之后每 60 回合，每台电脑发送各部分的散列：`random ids objects players alliances traits`，开始时还有 `map`。开始前就不同，对局不会开始；中途不同，三秒后所有人收到 `split`，界面指出与多数不同的人，并可以保存报告（`createMatchReport`）。比较两份报告可以找到第一个不同的回合。

## 游戏文件和地图

`computeFingerprint` 计算 `program rules art ai modes terrain` 六部分的摘要；房间会显示谁的文件不同，并且不会和他一起开始。

地图用文件名和 CRC 区分。原版地图从不发送。自定义地图由有它的成员分块发送（每块 32 KB，最大 4 MB），服务器检查后转给没有的人。收到的地图保存在浏览器的 `maps` 文件夹，只接受 `.map`、`.mpr`、`.yrm`。

## 限制和信任

其他玩家发来的一切都在到达时检查：格式和范围由 `cleanClientMessage` 和 `decodePlayerMessage`，权限由 `Room`，回合和命令编号由 `MatchAuthority`。发送者以线路为准，不看消息里的内容。

| 项目 | 上限 |
| --- | --- |
| 大厅消息 / 对局消息 | 16 KB / 64 KB |
| 每人的消息 | 文字一次 60 条、每秒 20 条；二进制一次 400 条、每秒 120 条 |
| 每人的命令 | 一次 256 KB、每秒 24 KB；一条最多 8 KB，一回合最多 32 KB |
| 单位上排队的命令 | 128 |
| 聊天 | 200 字，一次 8 条、每秒 1 条 |
| 嘲讽 | 每 4 秒 1 句 |
| 密码 | 每个地址先 5 次，之后每 10 秒一次 |
| 没有消息 | 服务器 15 秒后断开；客户端 8 秒没有回答就重连 |
| 没有对局时的房间座位 | 断线后保留 60 秒 |

关闭码 4000 表示“不要自动重连”，4001 表示违反规则。其他情况下，客户端隔 0.5 到 5 秒重试。

不能防止的事：每台电脑都知道整场战斗，所以改过的客户端可以显示迷雾下的内容。它不能替别人改变战斗，否则会不同步。

## 界面

整个网页只有一个 `OnlineClient`，由 [OnlineLobby.ts](../src/gui/screen/mainMenu/online/OnlineLobby.ts) 持有；[OnlineScreen.ts](../src/gui/screen/mainMenu/online/OnlineScreen.ts) 显示房间列表或房间；`LanSetupScreen` 用 `LanRoomSession` 对局域网做同样的事。

- `isServerReachable` 找到服务器时，菜单才提供“联机”：网页所在的地址，或 `config.ini` 里的 `onlineServerUrl`。
- 请求都用 `client.send(message)`，回答是新的 `room` 或带代码的 `onError`。文字的键是 `TS:NetError:<代码>`、`TS:NetStart:<障碍>`、`TS:NetPart:<部分>`。
- 对局中的提示、聊天和延迟显示由 `GameScreen` 负责，结束后回到 `returnTo`。

## 测试

```bash
bun test ./src/test/online/TurnModel.test.ts        # 模拟延迟和断线的网络
bun test ./src/test/online/Server.test.ts           # 在单独进程里运行服务器
bun test ./src/test/online                          # 全部
```
