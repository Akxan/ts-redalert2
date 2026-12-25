# Playing online over your own server

[Main page](../README.en.md) · [中文](deploy-vps.md) · [How online play works (Chinese)](online.md)

When you are done, you and your friends open the same address and play together. The server does two things only: it hands out the files of the page, and it carries the orders of the players. Every computer calculates the battle itself, so the smallest server is enough.

## What you need

| Needed | |
| --- | --- |
| A server | Linux, 1 core and 512 MB of memory are enough. The commands below are for Debian 12, Ubuntu 24.04 and newer. |
| A domain | Written as `game.example.com` below; put in your own. An IP address alone does not do: browsers let the game read the files a player chooses only on an HTTPS page, and certificates are made out to domains. |
| Your own computer | It runs this project already ([Quick start](../README.en.md#quick-start)) and has `ssh` and `rsync`. macOS and Linux bring both; on Windows use WSL. |
| Every player | Own game files of Red Alert 2, and Chrome or Edge on a computer. |

**Where should the server be?** Near the players. Every order travels to the server and back before a unit moves. On a line of 50 ms there and back that takes about 0.1 s.

**A server in mainland China** needs an ICP filing for the domain first; without it the provider blocks the ports 80 and 443. Servers in Hong Kong, Japan or Singapore need none.

**Look at the line, too.** Many cheap servers send only 3 to 5 Mbit/s. The matches need very little, see [the numbers](#memory-and-traffic), but the page has to be downloaded on the first visit.

`user` stands for your name on the server. The text before each command says on which computer to run it.

## Step 1: point the domain to the server

On the pages of your domain provider add an A record with the name `game` and the IP address of the server.

A few minutes later, on your own computer:

```bash
ping game.example.com
```

**You should see** the IP address of the server in parentheses. If not, wait and try again. No answer at all is fine, some providers block ping.

## Step 2: install the programs on the server

Log in:

```bash
ssh user@game.example.com
```

Install Node.js, Caddy for HTTPS, and rsync for the uploads:

```bash
sudo apt update
sudo apt install -y curl rsync ufw caddy
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
sudo -E bash nodesource_setup.sh
sudo apt install -y nodejs
node --version
```

**You should see** a version that begins with `v24.`; 20 is the least. Debian 12 and Ubuntu 24.04 come with 18, which is too old, so it is taken from NodeSource here.

If you log in as root and `sudo` is not found, run `apt update && apt install -y sudo` first.

## Step 3: open the firewall

Still on the server. Allow SSH before you switch the firewall on, or you lock yourself out. If your SSH uses another port than 22, put in yours.

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

Answer the question of `ufw enable` with `y`. **You should see** `Status: active` and below it 22, 80 and 443.

Many providers have a second firewall in their control panel, often called "security group". Open TCP 22, 80 and 443 there as well.

Do not open port 8080. The game server and Caddy use it between themselves.

## Step 4: build on your own computer

In the folder of the project:

```bash
npm run release
```

**You should see** `✓ built in …` twice and a new folder `release` with `dist` (the page) and `server` (the program of the server). Nothing is built on the server, which does not have enough memory for it.

To have a look on your own computer first, start it and open <http://localhost:8080>:

```bash
node release/server/server.mjs
```

Ctrl+C ends it.

## Step 5: upload

On the server, once:

```bash
sudo mkdir -p /opt/redalert2
sudo chown "$USER" /opt/redalert2
```

On your own computer:

```bash
deploy/upload.sh user@game.example.com
```

**You should see** numbers of the transfer and, in the last line, `Uploaded. The service comes next, see guides/deploy-vps.md`. The first upload may also say `--link-dest arg does not exist`; that is fine, there is no older version yet to compare with.

The script logs in three times. If you log in with a password, run `ssh-copy-id user@game.example.com` once and you will not be asked again.

## Step 6: start the game server

On your own computer, send three files:

```bash
scp deploy/redalert2.service deploy/server.env.example deploy/Caddyfile user@game.example.com:
```

On the server:

```bash
sudo install -m 600 server.env.example /etc/redalert2.env
sudo nano /etc/redalert2.env
```

Write a password after `SERVER_PASSWORD=`, letters and digits only, and tell it to your friends. Without one, everybody who knows the address can open rooms on your server. If your line is slower than 100 Mbit/s, set `DOWNLOAD_MBIT` to about 70 % of it, for example 20 for 30 Mbit/s. Then matches stay smooth while somebody else downloads the page. Ctrl+O and Enter save the file, Ctrl+X closes it.

```bash
sudo install -m 644 redalert2.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now redalert2
curl http://127.0.0.1:8080/healthz
```

**You should see** a line like this:

```
{"status":"ok","uptimeSeconds":3,"players":0,"rooms":0,"matches":0,"memoryMb":57}
```

If it says `Connection refused`, try again a few seconds later. From now on the game server starts by itself, after a restart of the machine and after a failure.

## Step 7: switch on HTTPS

On the server, put your domain into `Caddyfile` in place of `game.example.com`, then move the file to where Caddy looks for it:

```bash
nano Caddyfile
sudo install -m 644 Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

The first time takes a few seconds. Caddy gets the certificate by itself and renews it later. Check it on your own computer:

```bash
curl https://game.example.com/healthz
```

**You should see** the same line as in step 6.

## Step 8: play

1. Everybody opens `https://game.example.com` in Chrome or Edge and imports the own game files. That is needed once. The files stay in the browser and are never sent to the server. The tool that converts the music and the intro, about 32 MB, comes from unpkg.com; if that cannot be reached, the game works all the same, only without music.
2. Choose "Online Game" in the main menu and enter the password of step 6.
3. One player creates a room and sends the link to the others. It leads straight into the room.
4. When all are ready, the host starts.

Whoever loses the connection or reloads the page can go on playing if he is back within two minutes.

## Optional: switch on BBR

BBR is a part of Linux that is not used by default. With it downloads over long or lossy lines get faster, and orders no longer wait in a long queue while a file is on its way to the same player. On the server:

```bash
echo net.ipv4.tcp_congestion_control=bbr | sudo tee /etc/sysctl.d/90-bbr.conf
sudo sysctl --system
sysctl net.ipv4.tcp_congestion_control
```

**You should see** `net.ipv4.tcp_congestion_control = bbr` as the last line. New connections use it at once, no restart is needed. If it still says `cubic`, your server is probably a container itself and does not allow the change. Delete `/etc/sysctl.d/90-bbr.conf` then; the game works without it.

## Updates

An update ends running matches, so look first whether somebody is playing. `"matches":0` means nobody is:

```bash
curl https://game.example.com/healthz
```

Then on your own computer:

```bash
npm run release
deploy/upload.sh user@game.example.com
```

**You should see** `Version … is running.` in the last line. If matches are running, the script stops and tells you.

All players have to reload the page afterwards. Computers with different versions cannot begin a match; the room says why.

**Going back to an older version.** Every upload has a folder of its own, and files that did not change take no space a second time. On the server:

```bash
cd /opt/redalert2
ls releases
ln -sfn releases/2026-01-31_18-30-00 current
sudo systemctl restart redalert2
```

Versions you do not need any more can be deleted with `rm -r`. Keep the one that `current` points to; `readlink current` shows which it is.

**Updates of the system** matter as well, once a month:

```bash
sudo apt update && sudo apt upgrade
```

## When something does not work

`journalctl -u redalert2 -n 30` shows the last messages of the game server, `journalctl -u caddy -n 30` those of Caddy.

| What you see | Cause and remedy |
| --- | --- |
| The page does not open | The domain does not point to the server yet, or the firewall of the provider blocks 80 and 443. |
| The browser warns about the certificate | Caddy has none yet. Its messages say why; mostly it is the domain or port 80. |
| Error 502 | The game server is not running. Look at `systemctl status redalert2` and at its messages. |
| `server.failed` in the messages | A value in `/etc/redalert2.env` is wrong; the message names it. Correct it and run `sudo systemctl restart redalert2`. |
| `'node': No such file or directory` in the messages | Node.js is installed for one user only, for example with nvm. Install it as in step 2. |
| `226/NAMESPACE` in the status | Your server is itself a container and does not allow these protections. Delete the lines beginning with `Private`, `Protect` and `Restrict` in `/etc/systemd/system/redalert2.service`, then run `sudo systemctl daemon-reload` and `sudo systemctl restart redalert2`. |
| Units react late | A badge in the match shows the delay of your line to the server. If it is always high, take a server that is nearer. If it only rises while others open the page, lower `DOWNLOAD_MBIT` and [switch on BBR](#optional-switch-on-bbr). |
| The room says that versions differ | Somebody opened the page before the update. Reload it. |

## Backup

There is no data of players on the server. Rooms and matches exist in memory only; replays, settings and game files are in the browsers of the players. Only two small files are worth keeping, with your password and your domain:

```bash
sudo cat /etc/redalert2.env /etc/caddy/Caddyfile
```

Everything else comes out of `npm run release` again.

## Memory and traffic

Measured with artificial players on a Mac, eight players in each match, without Caddy:

| | Memory | Sent by the server |
| --- | --- | --- |
| Nobody there | about 60 MB | nothing |
| 8 players, 1 match | about 70 MB | 15 KB a second, about 55 MB an hour |
| 160 players, 20 matches | about 115 MB | 300 KB a second, about 1.1 GB an hour |
| First visit of a player, with the program of the match that follows | | about 2.7 MB |
| Music, sounds, icons and loading pictures, when they are needed | | about 85 MB in all, once for each player at most |
| 3D models, in the background | | about 115 MB in all, once for each player; a match needs only some of them |
| Every later visit | | a few KB |

The processor has little to do: 1 % of a core with 8 players, 9 % with 160. The core of a small server is a few times slower, and that is still enough.

How long does a download take? Size in MB times 8, divided by the speed in Mbit/s, gives the seconds. From a server with 5 Mbit/s the menu takes about 1.5 seconds, the program of the match 3 more, and all 3D models about 3 minutes. They arrive in the background of the main menu, the most used ones first. The menu shows the progress; nobody has to wait for them.

If your provider charges for traffic, count what the server sends.

## What must not be put on the server

**No files of the original game.** That means `ra2.mix`, `language.mix`, `multi.mix`, `theme.mix`, the `*md.mix` files of Yuri's Revenge, and pictures, sounds, music, videos and original maps taken out of them, also inside a zip or 7z archive. They belong to EA. Every player uses an own copy.

The upload script and the server refuse `.mix`, `.mmx`, `.yro`, `.bag` and `.bik` files, but they cannot recognize renamed or packed ones. So keep such files out of the folder `public` of the project.

Maps the host has made are fine. They pass through the memory of the server on their way to the others and are not stored.

This project is under the [GPL-3.0](../LICENSE). Whoever gets the program from your address may ask you for its source code.

## Other ways

### With Docker

On a server with 512 MB of memory the way above is better, because Docker needs memory for itself.

If the server has Docker, Compose and rsync, and nothing uses the ports 80 and 443, this replaces step 2 and the steps 5 to 7. On your own computer:

```bash
npm run release
rsync -rl release deploy user@game.example.com:redalert2/
```

On the server:

```bash
cd redalert2/deploy
cp server.env.example server.env
nano server.env
echo DOMAIN=game.example.com > .env
docker compose up -d --build
docker compose ps
```

**You should see** two containers, `game` and `caddy`. After half a minute `game` is `healthy`. To update, repeat `npm run release`, `rsync` and `docker compose up -d --build`.

### With nginx

If the server runs nginx already, do not install Caddy; both need the ports 80 and 443. Copy [nginx.conf.example](../deploy/nginx.conf.example) to `/etc/nginx/conf.d/redalert2.conf` and fill in the domain and the paths of the certificate, for example one from certbot.

```bash
sudo nginx -t
sudo systemctl reload nginx
```

**You should see** `syntax is ok` and `test is successful`. Newer versions mention that `http2` is written differently now; it still works.

Any other proxy will do if it passes `Host` on unchanged, puts the address of the player at the end of `X-Forwarded-For`, and supports WebSocket on `/online`.

### More settings

All settings are in the table of [online.md](online.md#服务器), for example how long the seat of a lost player is kept. After a change in `/etc/redalert2.env` run `sudo systemctl restart redalert2`, which ends running matches.
