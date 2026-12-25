# ts-redalert2

[中文](README.md) · [All documents (Chinese)](guides/README.md) · [Changelog (Chinese)](CHANGELOG.md) · [Licence](LICENSE)

An open-source engine for *Command & Conquer: Red Alert 2* that runs in the browser. The rules of the match are rewritten in TypeScript, the battlefield is drawn with three.js (WebGL 2), menus and the in-game interface are made with React. You can play against the computer, on your home network or over a server of your own, and watch recorded matches.

This repository holds the engine and self-made material. It does **not provide the pictures, sounds, music and maps of the original game**. On first start you import them from your own copy of *Red Alert 2* (see [Files of the original game](#files-of-the-original-game)).

## What this fork adds

- **A 3D battlefield that can be turned**: zoom with the wheel, hold the right button and drag to turn the view by 360°. Buildings, vehicles, ships, aircraft, infantry and trees have self-made 3D models; the picture keeps an 8-bit pixel look. You can switch back to the classic 2D view at any time. [Details](guides/view3d.md)
- **Weather**: rain, thunderstorm, fog, snow, blizzard, hail, sandstorm, gale, freezing rain, heat, tornado, aurora and more. Mud, snow cover, puddles and rust appear slowly and fade slowly. [Details](guides/weather.md)
- **Breakable land**: cliffs and boulders break under fire until a passable slope is left; bridges crack and collapse. [Details](guides/breakable-land.md)
- **Effects**: hit marks by material, wrecks, burning trees, oil on the water, electricity through water, plants and flags in the wind. [Details](guides/effects.md)
- **Sound**: the original recordings always come first, self-made ones only fill gaps. 13 self-made pieces of music play for people without `theme.mix`. [Details](guides/sound.md)
- **Zombie mode**: hold your base against wave after wave, alone, with computer allies or with friends. Eight kinds of zombies with abilities of their own, and whoever is bitten to death may rise as one of them. [Details](guides/zombies.md)
- **Computer players in three levels**: beginner, medium and hard, without extra money, sight or speed. [Details](guides/computer-players.md)
- **Playing together**: a room code of 8 signs connects computers of one home network directly; with a server of your own you invite people by link. [Details](guides/online.md)
- **Three languages**: Simplified Chinese, English and Spanish. [Details](guides/interface.md)

Not finished: *Yuri's Revenge* has basic support only and cannot be played as a whole.

## Requirements

| | Needed |
| --- | --- |
| Browser | A desktop browser with WebGL 2. The build targets Chrome / Edge 94, Firefox 100, Safari 15.4 or newer |
| Development server and builds | Node.js 22.12 or newer |
| Tests | Bun 1.3 or newer |
| Running a finished build of the server | Node.js 20 or newer |

Old computers are worth a try: there are five quality levels, chosen automatically by default. See [performance](guides/performance.md).

## Quick start

```bash
git clone https://github.com/Akxan/ts-redalert2.git
cd ts-redalert2
git switch upgrade
npm ci          # or: bun install --frozen-lockfile
npm run dev
```

Open the `https://` address shown in the terminal; the port is 4000. The development server makes its own certificate, so the browser warns about it; continue anyway. To allow only this computer, run `npm run dev -- --host 127.0.0.1`.

To make a version that can be deployed:

```bash
npm run release                                   # writes to release/
PORT=8080 node release/server/server.mjs          # page and game server on one port
```

For a server of your own see the [deployment guide](guides/deploy-vps.en.md).

## Files of the original game

You need `ra2.mix`, `language.mix` and `multi.mix`; with `theme.mix` the original music is played. The game should be version 1.006.

- On the first page, choose the folder of the installed game or an archive with these files (zip, 7z, rar, tar, self-extracting exe), or drag them into the window.
- The files stay in this browser and are not uploaded. A private window works too, but forgets them when it is closed.

The code also supports a set of self-made replacement artwork: `/play.html` starts with it, `/own.html` goes back to your own files. **This set and the self-made maps that belong to it are not in the repository**, so `/play.html` cannot start a match in a fresh clone; you need your own game files. The 3D models, self-made sounds and music are in the repository.

Without any game files you can still open `/src/test/rendering/scale.html` on the development server, a drawing test with generated shapes.

## Controls

| Input | What it does |
| --- | --- |
| Wheel | Zoom |
| Hold right button and drag | Turn the view (3D view) |
| Click middle button | Back to the normal view and zoom |
| Drag with middle button, arrow keys, pointer at the screen edge | Move over the map |
| Left click / box / double click | Select a unit / an area / all units of that kind on screen |
| Left click on ground or target | Move, attack, enter and so on (orders with the right button can be chosen in the options) |
| Right click | Clear the selection or cancel |
| Shift + click | Several orders one after the other |
| Ctrl + click | Force fire, also at rocks and cliffs |
| Ctrl + Shift + click, or A and then click | Attack move |
| Alt + click, or V and then click | Force move |
| Alt + click on the icon of a unit in the sidebar (touch: long press) | Build this unit again and again; the same click ends it |
| S / G / X / D | Stop / guard / scatter / deploy |
| T / P | Select the same kind / all combat units |
| Ctrl + digit, digit, Alt + digit | Make a team, select it, move the view to it |
| Q / W / E / R | Sidebar: structures / defences / infantry / vehicles |
| K / L | Repair / sell |
| H / Space | Go to the base / to the latest event |
| J or Pause, minus / equals | Pause, slower / faster (matches with one human player) |
| I | Show or hide the hints in the lower left corner |
| Ctrl + R | Performance panel |
| Esc | Menu |

All keys can be changed under "Options → Keyboard".

## Documents

The guides are written in Chinese; the deployment guide also exists in English.

| Reader | Documents |
| --- | --- |
| Players | [Troubleshooting](guides/troubleshooting.md) · [Performance and quality](guides/performance.md) |
| New to the code | [Architecture](guides/architecture.md) · [Simulation](guides/simulation.md) · [Tests](guides/testing.md) |
| Picture and sound | [3D view](guides/view3d.md) · [Effects](guides/effects.md) · [Weather](guides/weather.md) · [Breakable land](guides/breakable-land.md) · [Sound](guides/sound.md) |
| Play and interface | [Computer players](guides/computer-players.md) · [Interface and texts](guides/interface.md) |
| Network and deployment | [Playing together](guides/online.md) · [Deployment](guides/deploy-vps.en.md) · [Start and download size](guides/startup.md) |
| Making material | [Assets and recipes](guides/assets.md) |

## Licence

The code is published under the [GNU GPL v3.0](LICENSE): you may use, change and pass it on; if you pass on a changed version, you have to publish its source under GPL-3.0 as well and keep the copyright notices. There is no warranty. The origin of third-party code and material is listed in [NOTICE](NOTICE).

*Command & Conquer: Red Alert 2* belongs to Electronic Arts. This project is not connected with Electronic Arts and does not provide files of the game; please use a copy that you own.
