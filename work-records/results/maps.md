# Maps: only those that can be played, and all of them real ones

Player's words: many maps say they cannot be downloaded. Workspace `lab/w/maps` (commits on top of `dd45ea5`), pictures in `lab/results/maps/`.

**Why it was so.** The lists in the archives name 276 maps, only 63 had a file on the server, and 59 of those were flat meadows without ore, trees or water. Every other choice ended in "下载失败" and threw the player out of the list.

**Now.** 102 maps are offered; every one has a file, is laid out by our own generator (3 older ones of the lab stay as they were) and has been played. 98 maps of strangers without a file are not named any more, the 75 cooperative ones stay hidden as before.

## What was checked

| what was checked | result | repaired how | still open |
|---|---|---|---|
| list of the selection page, every mode | before: 172/172/172/18/11/120/14/37 maps, most of them without a file. Now 作战 73, 自由交战 73, 邪恶联盟 73, 巨富 18, 抢地盘 11, 生死斗 28, 海战 13, 团队联盟 4, no mode empty (`before-mp01-list.png`, `after-list.png`) | `src/engine/ServerMaps.ts` reads `cdn/maps/index.json`; a map stays if it is in the archives, imported by the player or in that list (`Engine.loadMapList`) | |
| list of the server missing, not JSON, silent for 4 s | the old behaviour, all names of the archives | | |
| map of the last time is gone | lobby opens with another map of the same mode (`after-saved-gone.png`) | `PregameController`: up to three maps are tried | |
| a listed map does not arrive | message, then the list again with the choice before (`after-one-fails.png`, `after-one-fails-ok.png`) | `MapSelScreen.returnToSafeChoice` | |
| LAN: one player lacks the map | both sides read "… 没有这张地图" (`lan-map-missing-host.png`, `lan-map-missing-guest.png`) | `LanSetup.tsx` | |
| online room: one player lacks the map | texts of the room checked without a server: "乙 没有这张地图" and what to do, the start stays locked | was there already; a new room without any map now says so instead of doing nothing (`OnlineScreen`) | a real room with two computers: there is no server program in the lab |
| random choice of a map | does not exist in the game | | |
| maps changed but the browser keeps the old ones | addresses carry the digest of the file (`arena.map?v=…`, `tem.mix?v=…`) | `MapFileLoader`, `CdnResourceLoader.setVersions` | |
| 3D view at the lowest quality level | water was black (`water-lowest-level-before.png`) | `LivingWater.ts`: the 3D view asks for the values of the water before the first frame (`water-lowest-level-after.png`) | |
@@REST@@
@@START@@

@@NOTES@@
