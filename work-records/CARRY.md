# Small repairs made on the recovered trial (game/), to be carried into the trunk once it is back
- src/gui/screen/game/sound/WorldEventSounds.ts: ObjectMorph -> BuildingDrop (deploying the construction vehicle was silent; missing in the engine from the start)
- index.html: link of /css/loading-screen.css (was there in the trunk, only the recovered copy lacked it)

## Rule of the player (24 Dec, 12:19): do not restart or change the running trial (W/game, port 4001). Everything is collected and comes as ONE update.
- Esc closes every page in a match, Tab closes the diplomacy page it has opened (R124): `python3 ~/ts-redalert2-work/lab/quick/take-esc.py <workspace>`; the trunk (play-next) has the Esc part, only the Tab part must be added there (GameMenu.handleKeyDown).
- The words at the end of a match are English in the Chinese interface (YOU ARE VICTORIOUS / YOU HAVE LOST): Chinese words in the Chinese version.
- [fertig, `L/w/esc` HEAD] Ende des Spiels in der Sprache der Oberfläche: `ResultTitle.ts` (neu), `ResultBanner.ts`, `GameResultPopup.ts`, `GameScreen.ts`, 5 Texte `ts:result…` in zh-CN.json, Tests in `src/test/hud/Overlay.test.ts`; Bilder `W/tmp/words/*.png` angesehen, gut. Spanisch bekommt später dieselben Schlüssel.
- [R127, 24.12. 12:38] "核弹炸完 应该建筑地基都会炸没 … 核辐射 … 和草地都太相似了 做的可怕点" → Workflow nuclear-strike (Task w5q4od4as): L/w/nuke, L/w/radiation.
- [R128, 24.12. 12:41] "铁幕装置的画面效果也不好" → Workflow super-weapons: L/w/curtain, L/w/chrono (Chronosphäre, Blitzsturm, übrige Energiewaffen gleich mit).
- `Renderer.ts takeFirstCorner()` (L/w/esc): WEBGL_provoking_vertex auf erste Ecke; auf Metal/Direct3D muss der Browser sonst für jeden Zeichenaufruf mit `flat`-Werten die Ecken per Rechenauftrag umsortieren (Absturzbericht 12:23: compute, guilty_dm 3). Noch zu messen auf der Karte (Vergleich mit `--init harness/tools/last-corner.js`).
- [R129, 24.12. 12:43] "游戏里的岩石 也能被破坏掉，而且悬崖啥的，都要做出 地形永久可破坏" → ausdrücklich gewünschte REGELÄNDERUNG (src/game), Schalter "可破坏地形" in der Lobby, alte Aufzeichnungen ohne Schalter wie bisher. Workflow breakable-land: L/w/breach (Entwurf → rules, ground, show → join → 2 Angreifer). Dem Spieler sagen: welche Waffen, wie lange, was Bestand hat.
- [R130, 24.12. 12:45] "河边效果做的一般啊，而且草地 被破坏了，之后草地会慢慢重新长出来" → Workflow living-banks-and-meadows: L/w/shore, L/w/regrow (auch prüfen: Regen allein darf eine Wiese nicht ganz in Schlamm verwandeln).
- [R129b, 24.12. 12:46] genauer: "多次轰炸后，地形坍塌后，可以炸成一条行走的路" → wiederholtes Bombardieren gräbt weiter: Geröllhang → Kies → Hohlweg Zelle für Zelle durch das Plateau bis auf die andere Seite. In den Auftrag aufgenommen (Workflow neu gestartet).
- [R131, 24.12. 12:48] "士兵收到攻击后，要有被击中的 多种效果" → Workflow people-take-hits: L/w/people-hit (Reaktionen als Posen der 3D-Figur, Wunden, Hinken, Kameraden, Geräusche ohne Stimmen).

## Added 24 December, 13:50
- R133 plain wheel zooms: `L/w/wheel` dd89dd9, merged into W/next. Tested with a real mouse in the test browser: 1.5 → 1.75 → 1.5 without a key, the same with Tab, unchanged over the building list, page not scrolled. Tests of the recovered suite that expect Tab for zooming must be adapted.
- R132 menus before a match full screen: workflow menu-design (L/results/menu-design), then menu-build on the trunk with play-next.
- R109 pieces of wrecks in one draw call per pack: `L/w/pieces` 6e9ed90 (PieceHeap, 9 unit tests). Tracks curtain and weather-units change FigureBatch / Figure / modelShader too.
- R134 wind: L/w/air (join of ten groups) is based on W/next dd89dd9; `ctx.air` in VfxContext.ts must survive when the recovered type-only file comes back.
- **Texture units** (found by air-rain, 24 Dec 14:25): landShader with PITS + SHORE reads 16 textures, the most that real cards allow (ANGLE on Metal: 16). regrow, shore, breach, radiation, nuke and the air groups all touch it: after every merge count the samplers of every compiled program (gl.getActiveUniform, sampler types) and keep each at 16 or less; software drawing does not show the fault.
- R136 (24 Dec 14:26) "这个悬崖被炸塌 太假了啊，没有碎石效果，而且路也太平坦了，也没有弹坑啥的 你好好做下": three groups for the look only, L/w/breach-face, -rubble, -road, joined in L/w/breach-look; breakable-land takes that over in its join. Show the player only pictures made after real shells.
- R137 (24 Dec 14:27) "而且电机攻击 如果有水 和液体 要有 导电效果和导电攻击 更符合真实物理效果": RULE CHANGE ordered. L/w/volt-{rules,weather,show,sound} joined in L/w/volt; contract L/results/electric/CONTRACT.md; lobby switch "水会导电"; the weather becomes one plan per match, the same for everybody.
- R138 (24 Dec 14:31) "还有矿石的贴图做的自然点，现在还是一块 一块的 不自然 不真实": L/w/ore-{field,gems,life} joined in L/w/ore; contract L/results/ore/CONTRACT.md.

## State at 24 December 16:05 (the player asked to stop, save the records, look at git; then restarts VS Code)
- All 15 workflows and the 4 single agents are STOPPED. Do not start them again before the player says go on ("先等下").
- The unfinished work of every group is a commit on branch `saved-1224-1605` of its workspace (log `tmp/save-1605.log`); working files untouched.
- Handover notes per group: `lab/handover/*.md` (own last summary + last steps). To go on: restart each workflow script with a wrapper that points every agent to its handover note.
- Transcripts copied to `recovery/transcripts` at 16:03. Project folder of 23 December 20:30 saved in `saved/project-folder-1223`.
- git: the project folder is on `main` with 270 uncommitted files from 23 December (older than branch `upgrade`), that is what VS Code shows. GitHub: `main` unchanged, all published work on `upgrade` (acd123e).
- Order 16:04: "记录都上传到我的git上 对应的仓库" -> tools/upload-wip.py pushes one branch `wip/<group>` per group and `work-records` (log `tmp/upload.log`).
- Recovery still to do: cure real-veh, real, wx3d, then stage 6 (see summary in the transcript).
