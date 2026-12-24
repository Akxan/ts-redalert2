# Playing over the network

Every computer calculates the whole battle itself; only orders travel. So all computers must execute the same orders in the same tick, and one place has to decide which orders belong to which tick. That place is the **authority** of the match. It knows nothing about the game.

There are two kinds of match. Both use the same room rules, the same messages, the same authority and the same client code.

| | Over the server | Direct (local network) |
| --- | --- | --- |
| Lines | WebSocket to the server the page came from | WebRTC between all players, opened by exchanging codes |
| Room rules (`Room`) | run on the server | run on the computer of the host |
| Authority (`MatchAuthority`) | runs on the server | runs on the computer of the first seat; the next one takes over |
| After a reload of the page | room and match go on | the lines are gone, and the seat with them |

```
GameAnimationLoop ── NetworkTurnManager ── MatchSession ── MatchLink ─┬─ OnlineClient ── ServerLine ── server: MatchHost ── MatchAuthority
   frames              ticks, checksums     orders, turns   transport   └─ LanMatchLink ── LanMeshSession ── MatchAuthority of the leader
```

| Folder | Contents |
| --- | --- |
| `src/network/online` | everything shared, and the client of the server |
| `src/network/lan` | the direct mode |
| `server` | the server; `server/ws` is WebSocket (RFC 6455) without any package |
| `src/test/online` | tests, among them the bundled server in a process of its own, and the load test |
| `deploy` | service, proxy, containers and upload for a server of your own |

## The server

```
npm run release
node release/server/server.mjs
```

`release` holds the page (`dist`) and the program of the server, one file for plain Node 20 or newer. Copied to a server it runs as it is; [Playing online over your own server](deploy-vps.en.md) ([中文](deploy-vps.md)) goes through it step by step. `npm run build` and `npm run build:server` make the two parts one by one, in `dist` and `dist-server`.

The program hands out the page, carries rooms and matches on `/online` of the same port, and never calculates a battle or holds game files. SIGTERM ends it: all players are told, then the process exits with code 0.

| Variable | Default | |
| --- | --- | --- |
| `HOST`, `PORT` | `0.0.0.0`, `8080` | |
| `STATIC_DIR` | `../dist` beside `server.mjs` | the built page |
| `SERVER_PASSWORD` | none | asked from everybody who wants to play |
| `MAX_CLIENTS`, `MAX_CLIENTS_PER_ADDRESS` | 64, 16 | |
| `MAX_ROOMS` | 16 | |
| `RECONNECT_SECONDS` | 120 | how long a seat is kept after its line broke |
| `LOAD_SECONDS` | 180 | how long a computer may load without any progress. After three times as long the others begin without it in any case |
| `DOWNLOAD_MBIT` | 50 | how fast all downloads together may be while a match is running, in megabits per second; `0`: no limit |
| `ALLOWED_ORIGINS` | none | further pages that may connect, separated by commas; the own page always may |
| `TRUST_PROXY` | off | `1`: take the address of a client from the last entry of `X-Forwarded-For`. Only behind a proxy of your own |
| `TLS_CERT`, `TLS_KEY` | none | files for HTTPS without a proxy |

Browsers only give the page what the game needs (files of the player, shared memory) on `https://` or on `localhost`.

`GET /healthz` answers with numbers: uptime, players, rooms, matches, memory. The log has one line per event on standard output, with numbers and room identifiers only. Names, addresses and chat never get there.

### Files of the page

[How the game starts](startup.md) tells when a browser asks for which of them.

- They come with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.
- Files with a hash in their name are cached for a year. The browser asks for all others again each time and gets a short "not modified" as long as their content is the same.
- The build puts a brotli and a gzip copy beside each file (`x.js.br`, `x.js.gz`). A copy that is older than its file is ignored, so a file such as `config.ini` can be changed on the server; it counts after a restart. What has no copy is compressed in memory after the start, up to 16 MB for each file.
- Archives of the original game (`.mix`, `.mmx`, `.yro`, `.bag`, `.bik`) are never handed out, except the archive of this project, `ra2cd.mix`. The log tells how many there were.
- While a match is running all downloads share `DOWNLOAD_MBIT`. A visitor with a fast line would otherwise fill the line of the server, and the turns would wait behind his files.

### What it costs

`bun src/test/online/loadTest.ts --rooms 20 --players 8 --minutes 4` plays with artificial players who give two orders a second. Measured on an Apple M3 Pro that was busy with other work, with 256 MB of heap:

| | 1 match of 8 | 20 matches of 8 | the same with hostile visitors |
| --- | --- | --- | --- |
| Processor | 1 % of a core | 9 % | 15 % |
| Memory at most | 70 MB | 113 MB | 241 MB |
| An order comes back after (50 / 99 / 99.9 %) | 36 / 72 / 95 ms | 36 / 75 / 142 ms | 35 / 68 / 77 ms |

Each player receives 15.5 messages and 0.7 KB a second, about 1.9 KB with everything around it, and sends about 0.6 KB. `--hostile 1` adds visitors who send garbage, floods and messages of a gigabyte, ask for files without end, or never read what they asked for; no match broke. An order waits 33 ms on average for the end of its turn, so 36 ms is close to the best possible.

On an artificial line of 30 Mbit/s and 50 ms with two matches of four, orders came back after 89 / 121 ms (50 / 99 %). With three visitors loading files at the same time it was 239 / 302 ms without a limit and 94 / 150 ms with `DOWNLOAD_MBIT=20`.

## Messages

A WebSocket text message belongs to the lobby and is JSON. A binary message is told apart by its first byte: `0` sign of life (the server returns it), `1`–`9` player to authority, `32`–`38` authority to player, `64` piece of a map.

### Lobby

Types and checks: [`protocol.ts`](../src/network/online/protocol.ts). `PROTOCOL_VERSION` goes up whenever old and new would misunderstand each other.

| Client | |
| --- | --- |
| `hello` | first message, within 10 s: protocol, name, fingerprint, `token` of an earlier visit, password |
| `create-room`, `join-room`, `leave-room` | |
| `rename`, `set-choice`, `take-seat`, `ready` | every member for himself |
| `set-options`, `set-seat-kind`, `kick`, `start` | host only; `set-choice` also for computer players, and with `hostTeams` for the place and team of everybody |
| `map-status` | says whether the map of the room is here |
| `chat` | |

| Server | |
| --- | --- |
| `welcome` | own member id, token for coming back |
| `rooms` | list of rooms, only for those without a room |
| `room` | the complete state of the room after every change |
| `room-left` | `left`, `kicked` or `timeout` |
| `match` | game id, start time, options, own seat. Sent at the start and again after every new line |
| `send-map` | asks a member who has the custom map of the room to send it |
| `chat`, `error` | |

The rules of a room are in [`Room.ts`](../src/network/online/Room.ts). `findStartObstacles` says why a room cannot start; the button of the host and the server use the same function.

### Match

Types, layout and checks: [`matchMessages.ts`](../src/network/online/matchMessages.ts). Numbers are `varint` (seven bits a byte) unless noted; a block is its length and its bytes.

| Player to authority | |
| --- | --- |
| 1 `attach` | number of turns that already arrived; first message on every new line |
| 2 `progress` | loading, in percent (u8) |
| 3 `loaded` | checksum before the first turn |
| 4 `orders` | number of the first order since the start of the match, count, then type (u8) and block for each |
| 5 `confirm` | number of turns executed, every 250 ms |
| 6 `checksum` | turn, checksum (count as u8, parts as u32) |
| 7 `chat` | scope (u8), seats as bits (u8), text |
| 8 `ping` | any u32, comes back in `pong` |
| 9 `leave` | gives the seat up at once |

| Authority to player | |
| --- | --- |
| 32 `attached` | number of orders of this player it already has, number of closed turns |
| 33 `players` | state, loading percent, delay and seconds left for each seat |
| 34 `turns` | number of the first turn, pace in percent (u8), closing time of the last turn, then the turns |
| 35 `split` | turn, checksums of all seats |
| 36 `chat` | sender, scope, text |
| 37 `pong` | |
| 38 `over` | reason: dropped, too slow, broken rules, server stopped, files differ, too late, line lost |

A turn is the number of its orders and the orders (seat, type, payload). Turns without orders are one zero and their number, so a quiet second costs a few bytes.

## Turns

- **Length.** A turn is as many ticks as take about 1/15 s: 4, 3 and 2 ticks at the speeds 6, 5 and 4, one tick below (`turnTiming`).
- **Closing.** The authority closes a turn when its time has come, not when everybody has answered. Orders that arrived until then are in it in the order of their arrival; later ones go into the next turn. Nobody waits for a slow line.
- **Own orders** leave with the next frame and are executed when they come back in a turn. Expect the way there and back, half a turn and the reserve.
- **Reserve.** `PlayoutClock` measures the delays of the last 150 turns and runs the battle so far behind the newest turn that 95 % arrive in time, plus 10 ms. Turns that may have come in while the page was busy for more than a quarter of a second do not count. The simulation follows this goal at 0.9 times the normal speed or faster, never in jumps.
- **Catching up.** A frame spends at most 8 ms on ticks, 24 ms when more than a second is missing, 120 ms when more than five seconds are missing. The page stays usable, and `onCatchUp` tells how far it got.
- **Hidden pages** have no frames; there the ticks run as soon as a turn arrives.
- **Slow computers** are noticed by their confirmations. Above 1.5 s of delay, without the way of the messages, the pace goes down for all in steps of 3 % every half second, to 135 % of the usual time at most, and back when the delay is below 0.7 s; the others are told whose computer it is. A computer more than 15 s behind is not waited for any more. It has to gain 5 s within `RECONNECT_SECONDS`, or it loses its seat.
- **A pause of the authority** itself (process stopped, computer asleep) is not made up for: the match goes on from there.

## Leaving and coming back

| Event | Effect |
| --- | --- |
| Player quits | he resigns (`ResignGame`) and leaves; his seat is given up at once |
| Line breaks | the seat is kept for `RECONNECT_SECONDS`, the battle goes on, the others see the time left |
| Line is back | `attach` names the turns that are here, the rest follows; orders the authority does not have yet are repeated. Order numbers make sure that none is lost or executed twice |
| Page loaded again | the token in `sessionStorage` leads back to room and match; all turns come again and the battle is calculated from the start as fast as the computer can. A page that goes away cuts its line first, so that nothing it breaks off counts as leaving |
| Time is over, too slow, broken rules | the authority puts `DropPlayer` into the next turn: every computer takes the player out in the same tick |
| Back after that | within ten minutes the page still learns that the seat is gone, and why |
| Nobody there | the match stands still until somebody is back or all seats are given up |
| Server stops | everybody gets `over`; matches do not survive a restart |

All turns of a match are kept in memory, the older ones as the bytes of a message. Eight players who give two orders a second fill about 1 MB an hour. Beyond 8 MB the oldest are forgotten, and whoever would need them gets `over` (too late).

## Checksums

Before the first turn and then every 60 turns each computer sends seven, later six numbers for the parts `random ids objects players alliances traits` and at the start `map` (`Game.getHashParts`). Different numbers before the first turn: the match does not begin. Later: three seconds after the first difference all get `split`, the display names the players who differ from the majority and offers to save a report (`createMatchReport`) with the turn, the parts, all checksums and the state. Two such files of the same match show the first turn that was different.

## Files and maps

Everybody plays with his own game files. `computeFingerprint` gives digests of `program rules art ai modes terrain`; the room shows who has something else and does not start with him. Whoever comes back into a match with other files is taken out.

A map is named by file name and CRC. Original maps are never sent. A custom map comes in pieces of 32 KB, at most 4 MB, from a member who has it: the host at first, somebody else when he is gone. The server checks it (size, CRC, sections of a map), keeps it in memory as long as the room uses it, and passes it on to members who lack it.

A player keeps the maps he receives in the folder `maps` of his browser. The game looks there for its own files too, so only names that end with `.map`, `.mpr` or `.yrm` are accepted, and a map with the name of an original one is played but not kept.

## Limits and trust

Whatever comes from another player is checked where it arrives: form and ranges by `cleanClientMessage` and `decodePlayerMessage`, permissions by `Room`, turn and order numbers by `MatchAuthority`. The sender is the line, never a field of a message. The client checks the description of a match and all turns again, because a broken value would end the match.

An order that fails while it is read or given is dropped by every computer alike (`executeAction`). One that a unit has already taken and that fails later, in `Game.update`, ends the match for all. So an action checks everything its order needs before it hands it on.

| | |
| --- | --- |
| Lobby message, match message | 16 KB, 64 KB |
| Messages per client | text 60 at once and 20/s, binary 400 at once and 120/s |
| Orders per player | 256 KB at once and 24 KB/s, where each order counts 256 bytes more than its payload; one order 8 KB, one turn 32 KB |
| Orders waiting at a unit | 128 |
| Chat | 200 characters; 8 at once and 1/s |
| Waiting bytes per line | new turns wait above 128 KB, the line is cut at 2 MB |
| Silence | the server asks every 5 s and cuts after 15 s, the client asks every 4 s and opens a new line when an answer is missing for 8 s |
| Password | 5 tries at once, then one every 10 s for each address. Who comes back with his token needs none |
| Requests for files and new lines | 3000 at once and 50/s for each address; then they wait a second, and with 200 waiting the line is cut |
| Answers on their way | 400 for each address; whoever reads nothing for 30 to 60 s is cut |
| Place in a room without a match | kept for 60 s after the line broke |

All IPv6 addresses with the same first half (`/64`) count as one address: they belong to the same connection.

Close code 4000 means "do not come back by yourself", its reason is an `OnlineErrorCode`; 4001 means broken rules. After any other end the client tries again after 0.5 s and up to every 5 s; after broken rules too, but only until the fourth time in a row. The page of a WebSocket must be the page of the server or one of `ALLOWED_ORIGINS`.

What this does not prevent: every computer knows the whole battle, so a changed client can show it. It cannot change it for others without a split.

## The screens

There is one `OnlineClient` for the page. [`OnlineLobby`](../src/gui/screen/mainMenu/online/OnlineLobby.ts) holds it together with the name of the player, the invitation he came with and the chat, because the menu is built anew after each match. [`OnlineScreen`](../src/gui/screen/mainMenu/online/OnlineScreen.ts) shows the list of rooms or the room. `Gui` makes both, and takes the player into his match:

```ts
const client = createOnlineClient(serverUrl, mapFileLoader);
client.onMatch.subscribe(({ session, map }) => rootController.goToScreen(ScreenType.Game, {
    matchSession: session, map, returnTo: new MainMenuRoute(MainMenuScreenType.Online, {}),
}));
```

- The menu offers online play only when `isServerReachable` has found a server: at the address of the page, or at `onlineServerUrl` in `config.ini`. The page looks for it when it starts, and once more whenever the main menu opens without one.
- `?room=<code>` behind the address of the page leads into that room as soon as the game files are loaded, also after an import, and out of another room unless a match is running there. Whoever has no name yet is asked for one.
- `status`, `rooms`, `room`, `member` (this computer), `isHost` and `map` (state and percent) are always current; each has an event. After a reload `connect` leads back into the room, and `onMatch` into the match.
- Wishes go through `client.send(message)`. The answer is a new `room` or an `onError` with a code; texts are `TS:NetError:<code>`. If the server refuses the whole visit the status is `offline` as well.
- The form of a room is the one of the skirmish lobby: `createRoomFormProps` and `findMissingTeam` in [`roomForm.ts`](../src/gui/screen/mainMenu/lobby/roomForm.ts); `PregameController` turns the choice of map and rules into `RoomOptions`.
- The start button is free when `findStartObstacles(room, member.id)` is empty; texts are `TS:NetStart:<obstacle>`. Names of different parts are `TS:NetPart:<part>`.
- `GameScreen` does everything during the match, also notices, chat and the length of the line, and goes to `returnTo` after the score.

`LanSetupScreen` does the same for the direct mode with `LanRoomSession`, which has the same `send`, `onMatch`, `onError` and `map`.

## The direct mode

`LanMeshSession` holds a WebRTC line from every player to every other; only the first one needs codes, the others come about through it. It passes nothing on that did not come over the line of the sender. `LanRoomSession` runs the `Room` on the computer of the host. When he is gone, the member after him goes on with the last state.

In a match the first seat leads and runs the `MatchAuthority` (`LanMatchLink`). All keep the turns. When the leader is gone, the next one asks nobody: the others join him, he takes the longest list of turns there is and goes on from its end. Of two groups that lost each other the bigger one goes on; two single players both do. A line that breaks is given 10 s to recover, since there is no second way to the same computer.

## Rules for the simulation

`src/game` has to give the same result on all computers.

- No `Math.sin` and relatives, `**` with fractions, `Math.random` or `Date`; `GameMath`, `src/game/math` and `Game.generateRandom` instead.
- No `localeCompare` and no order that depends on something loaded or drawn.
- Nothing of the display is read, and the display changes nothing: orders are the only way in. Listeners that fail do not stop a tick (`EventDispatcher`).
- `Game.localPlayer` and `Game.unitSelection` are different on every computer; use them for the display only.

The tests with an artificial network (`TurnModel.test.ts`) use a small stand-in for the game. A recorded match that is played again must give the same hashes; that is the test for everything in `src/game`.
