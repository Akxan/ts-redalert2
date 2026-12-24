# Orders of the player that are open or in work (24 December 2026, 12:50). Words in quotes are the player's own.

| No | Order | Who / where | State |
|---|---|---|---|
| R139+ | (next ones go here) | | |
| R11 | three languages: Chinese, English, Spanish ("这个最后做就行") | workflow three-languages wf_77fd93c9-bec (15:00), L/w/lang-*, contract L/results/languages/CONTRACT.md; second pass over the joined version later | in work |
| R107 | "所有机翼都要转动的啊，你全部检查下": everything that turns | agent, L/w/turning (15:04) | in work |
| R56/R94 | Windows, Firefox, Safari, old computers | agent, L/w/compat (15:04) | in work |
| R116 | "好多音效没声音": 50 of 263 self-made sound files and 2 pieces of music were lost in the restart | sounds DONE 15:31 (all 263 byte for byte, in W/next and pushed; scripts/sound renders them again); music agent L/w/music still at work | sounds done |
| R138 | ore looks like tiles, "一块 一块的 不自然 不真实" | workflow ore-like-nature, L/w/ore | in work |
| R137 | electric attacks conduct through water and liquids, seen and with damage (rule change, ordered) | workflow electric-water, L/w/volt | in work |
| R136 | blown up cliff looks fake: rubble, uneven way, craters | workflow rock-look, L/w/breach-{face,rubble,road} → breach-look | in work |
| R135 | "开更多的子agent 来进行更高的高并发工作，做大提升工作效率" (24 Dec 14:03) | many more groups at a time; common kit L/kit, queued type check L/tools/types.sh, 5 to 11 test places by free memory | goes on |
| R134 | "风粒子 对 环境交互 还有对吧？ 包括 直升机 炸弹热浪 狂风，龙卷风 等等其他的" (24 Dec 14:00) + "包括对 雪地，雨地的影响啥的 细节都做到位" (14:03) | workflow wind-on-everything wf_cc2bc42c-03b (14:16): one shared field of moving air, contract L/results/wind/CONTRACT.md; base L/w/air 54edc26; groups air-core, -plants, -water, -snow, -rain, -dust, -heat, -remains, -living, -sound, then join and 3 attackers | in work |
| R133 | "如果直接做全屏的话 那么游戏中 缩放 就不用按tab加滚轮了， 可以直接用滚轮缩放了" (24 Dec 13:24) | L/w/wheel (mine): plain wheel zooms the battlefield, Tab+wheel stays, over the sidebar the wheel turns the list; hint panel says so | done and tested (L/w/wheel dd89dd9, in W/next and pushed 186b44e) |
| R132 | "游戏开始前的 菜单 都要做优化 最好重新做 直接适配屏幕全屏" (24 Dec 13:24) | workflow menu-design, then menu-build, L/w/menus* : every page before a match fills the window at every size, real full screen with one click, Esc must go back and not leave full screen | in work |
| R131 | "士兵收到攻击后，要有被击中的 多种效果" | workflow people-take-hits, L/w/people-hit | in work |
| R130 | "河边效果做的一般啊" + "草地 被破坏了，之后草地会慢慢重新长出来" | workflow living-banks-and-meadows, L/w/shore, L/w/regrow | in work |
| R129 | "岩石 也能被破坏掉，而且悬崖啥的 … 地形永久可破坏" + "多次轰炸后 … 可以炸成一条行走的路" (rule change, ordered) | workflow breakable-land, L/w/breach* | design |
| R128 | "铁幕装置的画面效果也不好" | workflow super-weapons, L/w/curtain, L/w/chrono | in work |
| R127 | nuclear strike: foundations gone; radiation (also Desolator) frightening, unlike grass | workflow nuclear-strike, L/w/nuke, L/w/radiation | in work |
| R126 | graphics card reset during a match | tests on the processor only; Renderer.takeFirstCorner in L/w/esc | done, to be measured with the player's consent |
| R125 | "先不要着急 重启现在的 之后一起 更新" | standing rule | valid |
| R124 | Esc closes the pages in a match | L/w/esc | done, waits for the update |
| R123 | all buildings: complete, logical construction animation | workflow complete-the-game, L/w/buildup | in work |
| R122 | all vehicles, people, buildings: weather, particles, mud, rust | L/w/weather-units, L/w/weather-places | in work |
| R120/121 | find and repair everything that is still broken | menus and match scenes done; test pages, all maps, countries, models, music, sounds left | in work |
| R119 | test pages do not open | come back with the recovery (S/w/testpages) | in work |
| R118 | maps "cannot be downloaded" | L/w/maps | in work |
| R113/R109 | frame rate | workflow long-battles-stay-fast, L/w/perf-* | in work |
| R110 | commit and push after every finished stage | branch upgrade | standing |
| R108 | original files | player: own cloud download or "Steam" | waits for the player |
| R76 | 8 rule changes | player: "全改" or numbers | waits for the player |
| – | 44 CC0 recordings (95 MB) | player: "可以下载" | waits for the player |
| – | VPS: system, memory, domain | player | waits for the player |
| – | end of a match in the language of the interface | L/w/esc | done, waits for the update |
