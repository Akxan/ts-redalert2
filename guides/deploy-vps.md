# 把游戏放到自己的服务器上联机

[中文首页](../README.md) · [English](deploy-vps.en.md) · [联机的工作原理 (English)](online.md)

照着做完以后，你和朋友打开同一个网址就能一起玩。服务器只做两件事：发放网页文件，在玩家之间传递命令。战局由每个玩家自己的电脑计算，所以最小的服务器就够用。

## 需要准备什么

| 需要 | 说明 |
| --- | --- |
| 一台服务器 | Linux，1 核、512 MB 内存就够。下面的命令适用于 Debian 12 和 Ubuntu 24.04 以及更新的版本。 |
| 一个域名 | 下文都写作 `game.example.com`，请换成自己的。只用 IP 地址不行：浏览器只在 HTTPS 页面里允许游戏读取玩家选择的文件，而证书要发给域名。 |
| 自己的电脑 | 已经能按[快速开始](../README.md#快速开始)运行这个项目，并且有 `ssh` 和 `rsync`。macOS 和 Linux 自带，Windows 请用 WSL。 |
| 每个玩家 | 自己的红色警戒 2 游戏文件，电脑上的 Chrome 或 Edge。 |

**服务器选在哪里？** 离玩家近最重要。每道命令都要先去服务器走一个来回，单位才会动。线路往返 50 毫秒时，大约是 0.1 秒。

**服务器在中国大陆时**，域名必须先完成 ICP 备案，否则服务商会拦截 80 和 443 端口。香港、日本、新加坡等地的服务器不需要备案。

**带宽也要看。** 很多便宜的服务器只有 3 到 5 Mbit/s。联机本身用得很少，[下面](#内存和流量)有数字，但第一次打开网页时要下载文件。

下文的 `user` 是你在服务器上的用户名。命令前的说明写着在哪台电脑上执行。

## 第 1 步：让域名指向服务器

在域名服务商的管理页面添加一条 A 记录，主机名填 `game`，值填服务器的 IP 地址。

过几分钟在自己的电脑上检查：

```bash
ping game.example.com
```

**你会看到**括号里是服务器的 IP 地址。如果还不是，等一会儿再试。即使没有回应也不要紧，有些服务商会屏蔽 ping。

## 第 2 步：在服务器上安装程序

登录服务器：

```bash
ssh user@game.example.com
```

安装 Node.js、Caddy（负责 HTTPS）和上传需要的 rsync：

```bash
sudo apt update
sudo apt install -y curl rsync ufw caddy
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
sudo -E bash nodesource_setup.sh
sudo apt install -y nodejs
node --version
```

**你会看到** `v24.` 开头的版本号。至少要 20。Debian 12 和 Ubuntu 24.04 自带的是 18，太旧，所以这里从 NodeSource 安装。

用 root 登录时如果提示找不到 `sudo`，先执行 `apt update && apt install -y sudo`。

## 第 3 步：打开防火墙

仍在服务器上。先放行 SSH 再启用防火墙，否则会把自己关在外面。如果你的 SSH 不用 22 端口，请换成你的端口。

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

`ufw enable` 会问是否继续，输入 `y`。**你会看到** `Status: active`，下面列出 22、80 和 443。

很多服务商在网页控制台里另有一道防火墙，名字叫“安全组”或“防火墙规则”。在那里也要放行 TCP 22、80 和 443。

8080 端口不要放行。那是游戏服务器和 Caddy 在内部说话用的。

## 第 4 步：在自己的电脑上构建

在项目文件夹里执行：

```bash
npm run release
```

**你会看到**两次 `✓ built in …`，并且多出一个文件夹 `release`，里面有 `dist`（网页）和 `server`（服务器程序）。服务器上不需要构建，它也没有足够的内存。

想先在自己的电脑上看看，就启动它，再打开 <http://localhost:8080>：

```bash
node release/server/server.mjs
```

按 Ctrl+C 结束。

## 第 5 步：上传

在服务器上建一个文件夹，只需要做一次：

```bash
sudo mkdir -p /opt/redalert2
sudo chown "$USER" /opt/redalert2
```

在自己的电脑上执行：

```bash
deploy/upload.sh user@game.example.com
```

**你会看到**传输的统计，最后一行是 `Uploaded. The service comes next, see guides/deploy-vps.md`。第一次上传时可能还有一行 `--link-dest arg does not exist`，不用理会，那时还没有旧版本可以比较。

脚本会登录三次。用密码登录的话，先执行一次 `ssh-copy-id user@game.example.com`，以后就不用反复输入。

## 第 6 步：启动游戏服务器

在自己的电脑上把三个配置文件传过去：

```bash
scp deploy/redalert2.service deploy/server.env.example deploy/Caddyfile user@game.example.com:
```

在服务器上：

```bash
sudo install -m 600 server.env.example /etc/redalert2.env
sudo nano /etc/redalert2.env
```

在 `SERVER_PASSWORD=` 后面填一个密码，只用字母和数字，然后告诉朋友。没有密码时，任何知道网址的人都能在你的服务器上开房间。带宽低于 100 Mbit/s 时，把 `DOWNLOAD_MBIT` 改成带宽的七成左右，例如 30 Mbit/s 的服务器填 20。这样有人在下载网页时，正在进行的对局不会卡。按 Ctrl+O、回车保存，按 Ctrl+X 退出。

```bash
sudo install -m 644 redalert2.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now redalert2
curl http://127.0.0.1:8080/healthz
```

**你会看到**类似这样的一行：

```
{"status":"ok","uptimeSeconds":3,"players":0,"rooms":0,"matches":0,"memoryMb":57}
```

如果显示 `Connection refused`，过几秒再试一次。从现在起，服务器重启或者程序出错以后，游戏服务器都会自己重新启动。

## 第 7 步：打开 HTTPS

在服务器上把 `Caddyfile` 里的 `game.example.com` 换成自己的域名，再放到 Caddy 的位置：

```bash
nano Caddyfile
sudo install -m 644 Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

第一次要等几秒钟，Caddy 会自动申请证书，以后也会自动续期。在自己的电脑上检查：

```bash
curl https://game.example.com/healthz
```

**你会看到**和第 6 步一样的一行。

## 第 8 步：开一局

1. 每个人用 Chrome 或 Edge 打开 `https://game.example.com`，导入自己的游戏文件。这只需要一次，文件留在各自的浏览器里，不会传到服务器。转换音乐和片头的工具（约 32 MB）由浏览器从 unpkg.com 下载，连不上时游戏照样能玩，只是没有音乐。
2. 在主菜单点“联机”，输入第 6 步的密码。
3. 一个人创建房间，把链接发给朋友。打开链接就直接进入房间。
4. 大家都准备好以后，房主开始。

有人掉线或者刷新了网页，两分钟内回来就能接着打。

## 可选：打开 BBR

BBR 是 Linux 自带的，但默认不用。打开以后，线路远、容易丢包时下载更快。玩家的线路上有文件在下载时，命令也不会在文件后面排很长的队。在服务器上：

```bash
echo net.ipv4.tcp_congestion_control=bbr | sudo tee /etc/sysctl.d/90-bbr.conf
sudo sysctl --system
sysctl net.ipv4.tcp_congestion_control
```

**你会看到**最后一行是 `net.ipv4.tcp_congestion_control = bbr`。新的连接马上使用它，不用重启。如果还是 `cubic`，你的服务器多半本身是一个容器，不允许改这个设置。删掉 `/etc/sysctl.d/90-bbr.conf` 就好，游戏照样能玩。

## 更新

更新会结束正在进行的对局，所以先看看有没有人在玩。`"matches":0` 表示没有：

```bash
curl https://game.example.com/healthz
```

然后在自己的电脑上：

```bash
npm run release
deploy/upload.sh user@game.example.com
```

**你会看到**最后一行 `Version … is running.`。如果有对局正在进行，脚本会停下来告诉你。

更新以后所有人都要刷新网页。版本不同的电脑不能一起开始对局，房间里会显示原因。

**退回旧版本。** 每次上传都放在单独的文件夹里，没有变化的文件不重复占用空间。在服务器上：

```bash
cd /opt/redalert2
ls releases
ln -sfn releases/2026-01-31_18-30-00 current
sudo systemctl restart redalert2
```

不再需要的旧版本可以用 `rm -r` 删除。`current` 指向的那个要留着，用 `readlink current` 可以看到是哪个。

**系统更新**也别忘了，每个月一次：

```bash
sudo apt update && sudo apt upgrade
```

## 出了问题

游戏服务器说了什么，用 `journalctl -u redalert2 -n 30` 查看。Caddy 的消息用 `journalctl -u caddy -n 30` 查看。

| 现象 | 原因和办法 |
| --- | --- |
| 网页打不开 | 域名还没有指向服务器，或者服务商的安全组没有放行 80 和 443。 |
| 浏览器警告证书无效 | Caddy 还没有拿到证书。它的消息里写着原因，多半是域名或者 80 端口。 |
| 错误 502 | 游戏服务器没有运行。执行 `systemctl status redalert2`，再看它的消息。 |
| 消息里有 `server.failed` | `/etc/redalert2.env` 里有一个值不对，后面写着是哪一个。改好以后执行 `sudo systemctl restart redalert2`。 |
| 消息里有 `'node': No such file or directory` | Node.js 只装给了一个用户，例如用 nvm 装的。按第 2 步安装。 |
| 状态里有 `226/NAMESPACE` | 你的服务器本身是一个容器，不允许这些保护。在 `/etc/systemd/system/redalert2.service` 里删掉以 `Private`、`Protect`、`Restrict` 开头的行，然后执行 `sudo systemctl daemon-reload` 和 `sudo systemctl restart redalert2`。 |
| 单位的反应慢 | 对局里有一个标记显示你到服务器的延迟。一直很高就换一台更近的服务器。只在别人打开网页时变高，就调低 `DOWNLOAD_MBIT`，再[打开 BBR](#可选打开-bbr)。 |
| 房间里显示版本不同 | 有人的网页是更新以前打开的。刷新就好。 |

## 备份

服务器上没有玩家的数据。房间和对局只在内存里，录像、设置和游戏文件都在玩家自己的浏览器里。值得保存的只有两个小文件，里面有你的密码和域名：

```bash
sudo cat /etc/redalert2.env /etc/caddy/Caddyfile
```

其余的都能用 `npm run release` 重新生成。

## 内存和流量

用虚拟玩家在一台 Mac 上测得，每场对局 8 人，不包括 Caddy：

| | 内存 | 服务器发出的流量 |
| --- | --- | --- |
| 没有人 | 约 60 MB | 无 |
| 8 人，1 场对局 | 约 70 MB | 每秒 15 KB，每小时约 55 MB |
| 160 人，20 场对局 | 约 115 MB | 每秒 300 KB，每小时约 1.1 GB |
| 一个玩家第一次打开网页 | | 约 1.5 MB |
| 同时下载音乐、声音和图标（如果构建里有） | | 约 35 MB，每个玩家一次 |
| 同时下载 3D 模型（如果构建里有） | | 约 100 MB，每个玩家一次；一场对局只用到其中约 15 MB |
| 以后每次打开 | | 几 KB |

处理器几乎没有事做：8 人时用掉一个核心的 1%，160 人时用掉 9%。小服务器的核心会慢几倍，也仍然够用。

下载要多久？用大小（MB）乘以 8，再除以带宽（Mbit/s），得到秒数。5 Mbit/s 的服务器上，第一次打开要 2 到 3 秒，全部 3D 模型不到 3 分钟，一场对局要用的约 25 秒。模型在主菜单的后台下载，最常用的排在前面，下面有进度，不用等它完成。

服务商按流量收费时，要算的是发出的流量。

## 不能放到服务器上的东西

**原版游戏文件不能放上去。** 这包括 `ra2.mix`、`language.mix`、`multi.mix`、`theme.mix`、尤里的复仇的 `*md.mix`，以及从里面取出的图像、声音、音乐、视频和原版地图，打包成 zip 或 7z 的也一样。它们的版权属于 EA。每个玩家用自己的一份。

上传脚本和服务器程序都会拒绝 `.mix`、`.mmx`、`.yro`、`.bag` 和 `.bik` 文件，但认不出改了名字或者打了包的文件。所以不要往项目的 `public` 文件夹里放这些东西。

房主自己做的地图没有问题。它在联机时通过服务器的内存传给别人，不会存到硬盘上。

这个项目使用 [GPL-3.0](../LICENSE) 许可证。别人从你的网址得到这个程序，向你要源代码时，你应当能提供。

## 换一种方式

### 用 Docker

内存只有 512 MB 的服务器更适合上面的方法，因为 Docker 自己也要占用内存。

国内的服务器通常连不上 Docker Hub，也请用上面的方法。

服务器上已经有 Docker、Compose 和 rsync，并且 80 和 443 端口空着时，第 2 步和第 5 到第 7 步可以换成下面这些。在自己的电脑上：

```bash
npm run release
rsync -rl release deploy user@game.example.com:redalert2/
```

在服务器上：

```bash
cd redalert2/deploy
cp server.env.example server.env
nano server.env
echo DOMAIN=game.example.com > .env
docker compose up -d --build
docker compose ps
```

**你会看到**两个容器 `game` 和 `caddy`。半分钟以后 `game` 显示 `healthy`。更新时重复 `npm run release`、`rsync` 和 `docker compose up -d --build`。

### 用 nginx

服务器上已经有 nginx 时，不要再装 Caddy，它们都要用 80 和 443 端口。把 [nginx.conf.example](../deploy/nginx.conf.example) 放到 `/etc/nginx/conf.d/redalert2.conf`，填上域名和证书的位置。证书可以用 certbot 申请。

```bash
sudo nginx -t
sudo systemctl reload nginx
```

**你会看到** `syntax is ok` 和 `test is successful`。较新的 nginx 会提示 `http2` 的写法已经过时，不影响使用。

其他反向代理也可以，要满足三点：原样传递 `Host`，把玩家的地址写在 `X-Forwarded-For` 的最后，在 `/online` 上支持 WebSocket。

### 其他设置

所有设置都在 [online.md](online.md#the-server) 的表格里，例如断线后保留座位多久。改完 `/etc/redalert2.env` 以后执行 `sudo systemctl restart redalert2`，这会结束正在进行的对局。
