# How the game starts

A player waits for the menu, not for the battle. So the menu comes first, and everything a match needs arrives behind it while the player chooses a map or waits for friends.

| When | What | On the line |
| --- | --- | --- |
| First page | `index.html`, style sheets, the program parts `libraries` and `menu`, and at the same time `config.ini`, `general.csf`, the texts and `ra2cd.mix` | 0.9 MB |
| Menu is there | the program part `match` | 0.4 MB |
| Match program is there | the packs of `public/res/models`, one after the other, what every match shows first, with progress at the lower edge; a match stops them at once and fetches what it needs itself | 100 MB, of which a match needs about 15 |
| Only when used | testers, 7z, ffmpeg, QR codes | |

Until the program has arrived, a bar moves that needs only the style sheets (`#root:empty` in [`pixel-theme.css`](../public/css/pixel-theme.css)). Over 3 Mbit/s the page would otherwise be dark for more than two seconds.

Every later visit needs about 4 KB: files with a hash in their name stay in the cache of the browser, for the others the server says "not modified".

## The pieces

| Piece | Job |
| --- | --- |
| [`build/programParts.ts`](../build/programParts.ts) | puts all modules into three files: libraries, menu, match |
| [`build/earlyFiles.ts`](../build/earlyFiles.ts) | lets the browser fetch files the program will ask for together with the program |
| [`build/packFiles.ts`](../build/packFiles.ts) | makes the list of the big files with their digests, of the models from their own list `packs.json` |
| [`build/compressedCopies.ts`](../build/compressedCopies.ts) | puts brotli and gzip copies beside the files, so the server never compresses while somebody waits |
| [`src/gui/matchCode.ts`](../src/gui/matchCode.ts) | names the modules of the match part |
| [`src/engine/gameRes/PackDownload.ts`](../src/engine/gameRes/PackDownload.ts) | fetches the big files in the background, remembers what has arrived, and leaves the line to a match |

The game files of the player are read from the storage of the browser each time. Their checksums are calculated only when name, size or date of a file have changed (`CheckedMixes` in `LocalPrefs`).

## Keeping it fast

- **No `import()` on the way to the menu.** Each one costs a journey to the server and back. Import what the menu needs statically.
- **A screen that only a match or a replay needs** is exported from `src/gui/matchCode.ts` and added to the `RootController` in `Gui.addMatchScreens`. A normal import of it anywhere in the menu would move it, and everything it uses, into the menu part.
- **`expectScreens`** tells the `RootController` that screens are still on their way. Whoever is faster than the line sees a short message, or a button to load the page again if the part did not arrive.
- **A big file for the match** belongs into a folder that is named at `packFiles` in `vite.config.ts`. Ask for it with the address alone, without `?v=`; the server makes sure that the browser notices a new content. The packs of models have the stamp of their content behind the address, in the list as in the match.
- **A file every visitor needs at once** can be named at `earlyFiles`, with exactly the address the program uses.
- **A new kind of file** that is not compressed in itself is added to the list in [`server/compression.ts`](../server/compression.ts).

After a change look at the output of `npm run build`: `libraries`, `menu` and `match` should be the only big files, and `menu` should not have grown by a match.

## Numbers

The built page from its own server over an artificial line with 10 Mbit/s and 50 ms, HTTP/2 as behind Caddy, Chrome on an Apple M3 Pro that was busy with other work. Six runs each, old and new in turn; middle value and range in milliseconds.

| | Before | After |
| --- | --- | --- |
| First visit until the game asks for the files | 1552 (1433–1980) | 1264 (1171–1351) |
| … until something is drawn | 1066 (940–1483) | 670 (483–782) |
| … requests | 120 | 20 |
| Known player, nothing in the cache, until the menu | 7296 (6024–10768) | 2588 (2262–3631) |
| … requests, on the line | 165, 1783 KB | 22, 1309 KB with the match part |
| … processor time | 2021 (1826–2620) | 774 (670–914) |
| Next visit until the menu | 4754 (3804–9033) | 2537 (1829–3482) |
| From the start button to the first picture of the battle | 2598 (2311–2889) | 2700 (2317–2924) |

A match that begins while a picture of 7.7 MB is still on its way over a line of 5 Mbit/s and 60 ms: when the file was allowed to finish, orders came back after 420 ms for the first three to seven seconds of the battle. Now it is given up, and they come back after 63 ms. Chrome keeps the part of a picture or a sound that has arrived and asks for the rest after the match; a compressed file starts again.

Most of the time that is left goes into reading the 280 MB of `ra2.mix` (0.5 to 0.8 s), opening the sound device (0.2 to 0.8 s) and the buttons of the menu sliding in (0.65 s).
