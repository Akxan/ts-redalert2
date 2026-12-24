# Terms: one word for one thing, in three languages

For the writers of `zh-CN.json`, `en-US.json`, `es-ES.json` and for everybody who adds a text. Written by the group audit on 24 December.
Who wants another word changes it **here**, in all three columns, with the reason in the last column, and only then in the table.
`keys` names the entries that carry the bare term (small letters, `*` stands for several). "was" is the wording of today that goes.

## Voice

| | 中文 | English | Español |
|---|---|---|---|
| Player is called | 你 (never 您: the old table says 您, all new texts say 你) | you | tú (never usted, vosotros or ustedes; with several players say "todos los jugadores") |
| Buttons | verb or verb + noun, 2 to 6 characters | verb first, Title Case (Join Room) | infinitive, sentence case (Unirse a la sala) |
| Titles | noun, no full stop | Title Case, no full stop | sentence case (Opciones gráficas), no full stop |
| Tooltips and messages | full sentence with 。 only when it is a sentence | sentence case, full stop when it is a sentence | sentence case, full stop when it is a sentence |
| Names of units and buildings | as below, no space or full-width blank at the end | capital letters on the label and in the text (Mirage Tank); ordinary words small in the text (engineer, spy, refinery, barracks) | only the first letter on a label (Tanque Prisma: the weapon's name keeps its capital); in the text small (el ingeniero, el cuartel) |
| Marks | “ ” 、 …… ， 。 ？ ！ full width; blank between Chinese and Latin letters or digits | " " straight, ... | « » for names, ¿? ¡!, … |
| Numbers | 1000 元, 50% , 1.5 | 1000 credits, 50%, 1.5 | 1000 créditos, 50 %, 1,5; from five digits on 12 345 or 12.345 as `Intl.NumberFormat('es-ES')` writes it |
| Variant | mainland Simplified Chinese; no Taiwanese wording (讯息, 物件, 选单, 连线, 飞弹, 计程车) | US spelling (armor, color, gray) | neutral Spanish that reads well in Spain and America: equipo or ordenador only when needed, archivo, ratón, partida; no vosotros, no "vos" |
| Mood | dry, military, short | dry, military, short | dry, military, short |

## Sides and countries

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 盟军 | Allies (adj. Allied) | Aliados (adj. aliado, aliada) | gui:allies, name:ga* | the side, always with a capital; a friend in a match is 盟友 / ally / aliado, small |
| 苏联 | Soviets (adj. Soviet) | Soviéticos (adj. soviético, soviética) | name:na* | not 苏军, 苏维埃 |
| 阵营 | side | bando | gui:side | |
| 国家 | country | país | gui:country | |
| 美国 | America | Estados Unidos | name:americans | "América" is the continent in Spanish |
| 韩国 | Korea | Corea | name:alliance | |
| 法国 | France | Francia | name:french | |
| 德国 | Germany | Alemania | name:germans | |
| 英国 | Great Britain | Gran Bretaña | name:british | |
| 利比亚 | Libya | Libia | name:africans | |
| 伊拉克 | Iraq | Irak | name:arabs | |
| 古巴 | Cuba | Cuba | name:confederation | |
| 苏俄 | Russia | Rusia | name:russians | was also 俄国 (three texts), one word now |
| 随机 | Random | Aleatorio | gui:randomex | |
| 观察者 | Observer | Observador | gui:observer | to watch: 观战 / watch / observar |
| 平民 | civilian | civil | name:civ* | |

## Infantry

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 美国大兵 | GI | GI | name:e1 | plural GIs / los GI |
| 动员兵 | Conscript | Recluta | name:e2 | |
| 工程师 | Engineer | Ingeniero | name:engineer | |
| 警犬 | Attack Dog | Perro de ataque | name:dog | |
| 火箭飞行兵 | Rocketeer | Soldado cohete | name:jumpjet | not "lanzacohetes", that is the V3 |
| 狙击手 | Sniper | Francotirador | name:snipe | |
| 间谍 | Spy | Espía | name:spy | |
| 谭雅 | Tanya | Tanya | name:tanya | |
| 超时空军团兵 | Chrono Legionnaire | Cronolegionario | name:cleg | 超时空 = Chrono = crono-, everywhere |
| 超时空突击队 | Chrono Commando | Cronocomando | name:ccomand | |
| 心灵突击队 | Psi Commando | Comando psíquico | name:pcommando | |
| 超时空伊文 | Chrono Ivan | Crono-Iván | name:civan | |
| 磁暴步兵 | Tesla Trooper | Soldado Tesla | name:shk | was 磁爆: 磁暴 is a real word and what most players write |
| 防空步兵 | Flak Trooper | Soldado antiaéreo | name:flakt | |
| 疯狂伊文 | Crazy Ivan | Iván el Loco | name:ivan | |
| 辐射工兵 | Desolator | Desolador | name:deso | |
| 恐怖分子 | Terrorist | Terrorista | name:terror | was 恐怖份子 |
| 尤里 | Yuri | Yuri | name:yuri | |
| 尤里改 | Yuri Prime | Yuri Prime | name:yuripr | |
| 技师 | Technician | Técnico | name:ctech | comes out of destroyed buildings |

## Vehicles and aircraft

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 灰熊坦克 | Grizzly Tank | Tanque Grizzly | name:mtnk | |
| 犀牛坦克 | Rhino Tank | Tanque Rhino | name:htnk | |
| 天启坦克 | Apocalypse Tank | Tanque Apocalipsis | name:apoc | |
| 光棱坦克 | Prism Tank | Tanque Prisma | name:sref | 光棱 = Prism = Prisma |
| 幻影坦克 | Mirage Tank | Tanque Espejismo | name:mgtk | |
| 坦克杀手 | Tank Destroyer | Cazatanques | name:tnkd | "cazacarros" is only said in Spain |
| 磁能坦克 | Tesla Tank | Tanque Tesla | name:ttnk | |
| 多功能步兵车 | IFV | VCI multifunción | name:fv | was 多功能步兵战斗车, too long for a card; the weapon changes with the passenger |
| 防空履带车 | Flak Track | Semioruga antiaéreo | name:htk | |
| V3 火箭发射车 | V3 Launcher | Lanzacohetes V3 | name:v3 | |
| 自爆卡车 | Demolition Truck | Camión bomba | name:dtruck | |
| 恐怖机器人 | Terror Drone | Dron del terror | name:dron | |
| 武装采矿车 | War Miner | Recolector armado | name:harv, name:horv | |
| 超时空采矿车 | Chrono Miner | Cronorrecolector | name:cmin, name:cmon | with rr; "(empty)" for cmon is not needed |
| 采矿车 | miner | recolector | | both kinds together |
| 盟军基地车 | Allied MCV | VCM aliado | name:amcv | 基地车 / MCV / VCM (vehículo de construcción móvil) in every text; was 机动基地车 |
| 苏联基地车 | Soviet MCV | VCM soviético | name:smcv | |
| 夜鹰直升机 | Nighthawk Transport | Helicóptero Nighthawk | name:shad | |
| 入侵者战机 | Harrier | Harrier | name:orca | the rules say Intruder, English players know it as Harrier |
| 黑鹰战机 | Black Eagle | Águila Negra | name:beagle | |
| 基洛夫空艇 | Kirov Airship | Dirigible Kirov | name:zep | |
| 运输机 | Cargo Plane | Avión de carga | name:pdplane | brings the paratroopers |

## Ships

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 两栖运输艇 | Amphibious Transport | Transporte anfibio | name:lcrf | Allied |
| 装甲运输艇 | Armored Transport | Transporte blindado | name:sapc | Soviet; was 装甲运兵船, it carries tanks as well |
| 驱逐舰 | Destroyer | Destructor | name:dest | |
| 神盾巡洋舰 | Aegis Cruiser | Crucero Aegis | name:aegis | |
| 航空母舰 | Aircraft Carrier | Portaaviones | name:carrier | |
| 海豚 | Dolphin | Delfín | name:dlph | |
| 台风级潜艇 | Typhoon Attack Sub | Submarino Typhoon | name:sub | was 台风级攻击潜艇 |
| 海蝎 | Sea Scorpion | Escorpión marino | name:hyd | |
| 无畏级战舰 | Dreadnought | Acorazado | name:dred | |
| 巨型乌贼 | Giant Squid | Calamar gigante | name:sqd | |

## Buildings

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 建造场 | Construction Yard | Centro de construcción | name:gacnst, name:nacnst | with the side in front: 盟军建造场 / Allied Construction Yard / Centro de construcción aliado |
| 发电厂 | Power Plant | Central eléctrica | name:gapowr | |
| 磁能反应炉 | Tesla Reactor | Reactor Tesla | name:napowr | |
| 核反应堆 | Nuclear Reactor | Reactor nuclear | name:nanrct | was 核子反应炉 |
| 矿石精炼厂 | Ore Refinery | Refinería de mineral | name:garefn, name:narefn | 厂, not 场 |
| 兵营 | Barracks | Cuartel | name:gapile, name:nahand | |
| 战车工厂 | War Factory | Fábrica de vehículos | name:gaweap, name:naweap | |
| 造船厂 | Shipyard | Astillero | name:gayard, name:nayard | was also 船坞 |
| 空指部 | Airforce Command | Mando aéreo | name:gaairc | the short word every Chinese player knows |
| 雷达 | Radar Tower | Torre de radar | name:naradr | the round screen is 雷达 / radar / radar |
| 维修厂 | Service Depot | Taller | name:gadept, name:nadept | repairs vehicles |
| 作战实验室 | Battle Lab | Laboratorio de combate | name:gatech, name:natech | |
| 矿石精炼器 | Ore Purifier | Purificadora de mineral | name:gaorep | |
| 间谍卫星 | Spy Satellite | Satélite espía | name:gaspysat | |
| 裂缝产生器 | Gap Generator | Generador de sombra | name:gagap | hides the ground around it |
| 心灵探测器 | Psychic Sensor | Sensor psíquico | name:napsis | |
| 复制中心 | Cloning Vats | Centro de clonación | name:naclon | |
| 超时空传送仪 | Chronosphere | Cronosfera | name:gacsph, name:gadumy | |
| 天气控制机 | Weather Controller | Controlador climático | name:gaweat | |
| 铁幕装置 | Iron Curtain Device | Generador del telón de acero | name:nairon | the building; the power itself is below |
| 核弹发射井 | Nuclear Missile Silo | Silo nuclear | name:namisl | |
| 机枪碉堡 | Pillbox | Búnker | name:gapill | |
| 哨戒炮 | Sentry Gun | Torreta centinela | name:nalasr | |
| 爱国者导弹 | Patriot Missile | Misil Patriot | name:nasam | 导弹 everywhere, never 飞弹 |
| 防空炮 | Flak Cannon | Cañón antiaéreo | name:naflak | |
| 光棱塔 | Prism Tower | Torre Prisma | name:atesla | |
| 磁暴线圈 | Tesla Coil | Bobina de Tesla | name:tesla | see 磁暴步兵 |
| 巨炮 | Grand Cannon | Cañón gigante | name:gtgcan | never "Gran Cañón", that is the canyon |
| 围墙 | Wall | Muro | name:gawall, name:nawall | with the side: 盟军围墙 / Allied Wall / Muro aliado |
| 沙袋 | Sandbags | Sacos terreros | name:gasand | |
| 钻油井 | Oil Derrick | Pozo de petróleo | name:caoild | was 科技钻油井 on the label and 钻油井 in the texts |
| 科技机场 | Tech Airport | Aeropuerto | name:caairp | |
| 科技前哨站 | Tech Outpost | Puesto avanzado | name:caoutp | |
| 医院 | Hospital | Hospital | name:cahosp | was 市民医院 |
| 桥梁维修小屋 | Bridge Repair Hut | Caseta del puente | name:cabhut | |
| 心灵信标 | Psychic Beacon | Baliza psíquica | name:napsyb | not the beacon that players set |
| 心灵控制增幅器 | Psychic Amplifier | Amplificador psíquico | name:napsya | |

## Super weapons and powers

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 超级武器 | superweapon | superarma | gui:superweaponsallowed | |
| 核弹攻击 | Nuclear Strike | Ataque nuclear | name:nuke | |
| 铁幕 | Iron Curtain | Telón de acero | name:iron | was 铁幕装置 for both; "cortina de hierro" is said in America, both are understood |
| 闪电风暴 | Lightning Storm | Tormenta de rayos | name:storm, txt_lightning_storm* | the weather 雷暴 is "Tormenta eléctrica", the two must not be mixed up |
| 超时空转换 | Chronoshift | Cronosalto | name:chrono | |
| 超时空转换：目的地 | Chronoshift Target | Cronosalto: destino | name:chrono2 | the second click; was 超时空发动二 |
| 伞兵 | Paratroopers | Paracaidistas | name:para, name:apara | from the airport and from the Airforce Command, the same thing |
| 倒计时 | countdown | cuenta atrás | | |

## Resources

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 资金 | credits | créditos | gui:credits | with a number 1000 元 / 1000 credits / 1000 créditos |
| 矿石 | ore | mineral | | |
| 宝石 | gems | gemas | | |
| 矿区 | ore field | yacimiento | | |
| 电力 | power | energía | txt_power_drain | output 发电 / power / energía; use 用电 / drain / consumo |
| 电力不足 | low power | energía insuficiente | | |
| 停电 | blackout | apagón | msg:blackouttimer | |
| 补给箱 | crate | caja de suministros | gui:cratesappear, stt:hostcboxcrates | was 升级工具箱 |
| 生产 | production | producción | | |
| 就绪 | Ready | Listo | txt_ready | on a card of the sidebar |
| 暂停 | On hold | En espera | txt_hold | on a card of the sidebar; was 等待 |
| 主要 | Primary | Principal | txt_primary | the factory that delivers |

## Units in general

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 单位 | unit | unidad | | one thing that takes orders, men and machines |
| 部队 | troops, forces | tropas | | only for many together |
| 步兵 | infantry | infantería | | |
| 载具 | vehicle | vehículo | | the class with tanks in it; was also 车辆 |
| 飞行器 | aircraft | aeronave | | 战机 / jet / caza only for those that attack |
| 舰船 | ship | barco | | naval unit / unidad naval in rules |
| 建筑 | building | edificio | | not 建筑物, 建物, structure |
| 防御建筑 | defenses | defensas | txt_defense_tab | |
| 科技建筑 | tech building | edificio tecnológico | | neutral, can be captured |
| 新兵 | Rookie | Novato | ts:selectedrookies | without a rank; was 无军衔 |
| 老兵 | Veteran | Veterano | ts:selectedveterans | |
| 精英 | Elite | Élite | ts:selectedelites | |
| 军衔 | rank | rango | ts:scorerank | |
| 生命值 | health | salud | | |
| 受损 | damaged | dañado | ts:selecteddamaged | |
| 重伤 | critical | crítico | ts:selectedcritical | |
| 摧毁 | destroy, kills | destruir, bajas causadas | gui:kills | |
| 损失 | losses | pérdidas | gui:losses | |

## Orders and hotkeys

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 选中 | select | seleccionar | | not 选取, 点选 |
| 移动 | move | mover | | |
| 攻击 | attack | atacar | | |
| 强制攻击 | force fire | ataque forzado | | Ctrl + click |
| 攻击前进 | attack move | avanzar atacando | | |
| 警戒 | guard | vigilar | tip:guard, txt_guard* | the area: 警戒区域 / guard area / vigilar zona; not 守卫 |
| 部署 | deploy | desplegar | tip:deploy, txt_deploy_object* | not 展开 |
| 停止 | stop | detener | tip:stop, txt_stop_object* | |
| 散开 | scatter | dispersar | txt_scatter* | was 分散 |
| 跟随 | follow | seguir | txt_follow* | |
| 占领 | capture | capturar | | engineer takes a building |
| 进驻 | occupy | ocupar | | infantry in a city building |
| 渗透 | infiltrate | infiltrarse en | | the spy; 混进 is fine in a tip |
| 碾压 | crush | aplastar | | |
| 维修 | repair | reparar | tip:repair, txt_repair_mode* | was 修复, 修护 |
| 变卖 | sell | vender | txt_sell_mode* | |
| 路径点 | waypoint | punto de ruta | tip:planningmode, msg:planningmode* | the mode: 路径点模式 / waypoint mode / modo de ruta |
| 信标 | beacon | baliza | tip:beacon, txt_place_beacon* | was 心灵信标 in the hotkeys, that is a building |
| 编队 | group | grupo | txt_create_team*, txt_select_team*, tip:team* | Ctrl + number; was 小队, 队伍: 队伍 are the teams of the players |
| 欢呼 | cheer | vitorear | tip:cheer, cmnd:allcheer* | was 喝采 |
| 嘲讽 | taunt | provocación | txt_taunt*, gui:tauntson | was 叫嚣 |
| 结盟 | ally with, alliance | aliarse, alianza | txt_alliance*, txt_has_allied | |
| 宣战 | declare war | declarar la guerra | txt_at_war | |
| 视角 | view | vista | txt_center_view* | |
| 视角书签 | bookmark | marcador | txt_set_bookmark*, txt_view_bookmark* | a place on the map to jump to |
| 基地 | base | base | txt_center_base* | |
| 快捷键 | hotkey | atajo | gui:currentshortcut, stt:keyboard* | was also 功能键 |
| 侧边栏 | sidebar | barra lateral | txt_sidebar_* | was 卷轴列, 控制列, 工具列 |
| 标签页 | tab | pestaña | tip:tab*, txt_*_tab* | 建筑 / 防御 / 步兵 / 载具: Buildings, Defenses, Infantry, Vehicles: Edificios, Defensas, Infantería, Vehículos; was 页面 |
| 雷达 | radar | radar | | the small map |
| 目标线 | target lines | líneas de objetivo | gui:targetlines | |
| 点击, 双击 | click, double-click | hacer clic, doble clic | | not 单击, 点选 |
| 左键, 右键 | left, right mouse button | botón izquierdo, derecho del ratón | ts:attackmovebutton* | |
| 滚轮 | mouse wheel | rueda del ratón | ts:hintzoom | |
| Ctrl, Shift, Alt | Ctrl, Shift, Alt | Ctrl, Mayús, Alt | | keys: 空格键 / Space / barra espaciadora; 回车键 / Enter / Enter |

## Match, room, players

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 对局 | match | partida | | not 对战, 比赛; 战局 = how the fight stands |
| 游戏 | game | juego | | the program, not a match |
| 遭遇战 | Skirmish | Escaramuza | ts:homeskirmish, gui:skirmishgame | |
| 联机 | Online | En línea | ts:homeonline | |
| 局域网联机 | LAN Game | Red local | ts:homelan | |
| 直播互动 | Live Stream | Directo | ts:homelive | |
| 服务器 | server | servidor | ts:serverlabel, ts:onlineserver | |
| 房间 | room | sala | ts:onlineroom, ts:lanroom | |
| 房主 | host | anfitrión | ts:lanhost | was also 主机 |
| 座位 | slot | puesto |  | where a player sits in a room; 位置 only for places on the map |
| 起始位置 | start position, start | posición inicial, inicio | gui:startposition | |
| 队伍 | team | equipo | gui:team, gui:teamno | |
| 玩家 | player | jugador | gui:player, gui:players | |
| 电脑玩家 | computer player, AI on labels | jugador de la IA, IA on labels | gui:ai* | |
| 对手 | opponent | rival | | |
| 盟友 | ally, allies | aliado, aliados | ts:toallies | |
| 准备 | Ready | Listo | ts:lansetready, ts:lanisready | |
| 邀请码 | invitation code | código de invitación | ts:laninvitecode | |
| 响应码 | reply code | código de respuesta | ts:lanreplycode | |
| 房间号 | room code | código de sala | ts:onlineentercode | |
| 密码 | password | contraseña | gui:password | |
| 延迟 | delay, ping | latencia, ping | gui:ping, ts:onlinedelay | "Ping" may stay on narrow columns |
| 掉线 | disconnected, lost | desconectado, sin conexión | ts:onlineaway, ts:loadinglost | |
| 聊天 | chat | chat | gui:chat | was 会谈 |
| 消息 | message | mensaje | | was 讯息 |
| 胜利 | Victory | Victoria | gui:gameresultvictory, ts:resultvictory | |
| 战败 | Defeat | Derrota | gui:gameresultdefeat, ts:resultdefeat | was also 失败 |
| 平局 | Draw | Empate | gui:gameresultdraw | |
| 分数 | score | puntuación | gui:score | |
| 录像 | replay | repetición | gui:replays, ts:homereplays | the recording is 录像, to play it is 回放 (回放速度) |
| 地图 | map | mapa | gui:map | |
| 官方地图 | official map | mapa oficial | ts:lanofficialmap | |
| 自定义地图 | custom map | mapa personalizado | ts:lancustommap | |
| 游戏速度 | game speed | velocidad del juego | gui:gamespeed | |

## Kinds of match and rules of a match

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 作战 | Battle | Batalla | gui:battle | |
| 团队联盟 | Team Alliance | Alianza por equipos | gui:teamgame | |
| 巨富 | Megawealth | Gran fortuna | gui:megawealth | money comes only from oil |
| 抢地盘 | Land Rush | Carrera por el terreno | gui:duel | the best places for a base are few |
| 生死斗 | Meat Grinder | Trituradora | gui:meatgrind | only simple ground units |
| 海战 | Naval War | Guerra naval | gui:navalwar | |
| 自由交战 | Free for All | Todos contra todos | gui:freeforall | |
| 邪恶联盟 | Unholy Alliance | Alianza impía | gui:unholyalliance | everybody starts with both MCVs |
| 快速游戏 | Short Game | Partida corta | gui:shortgame | over when all buildings are gone |
| 基地车可收起 | MCV Repacks | Replegar la base | gui:mcvrepacks | was 基地重新部署 |
| 补给箱 | Crates | Cajas | gui:cratesappear | |
| 超级武器 | Superweapons | Superarmas | gui:superweaponsallowed | |
| 可在盟友旁建造 | Build off Allies | Construir junto a aliados | gui:buildoffally | |
| 多名工程师 | Multi Engineer | Varios ingenieros | gui:multiengineer | several are needed to capture; was 多位工程师 |
| 桥梁可摧毁 | Destroyable Bridges | Puentes destruibles | gui:destroyablebridges | |
| 初始单位 | Starting Units | Unidades iniciales | gui:unitcount | was 部队数 |

## Weather and sky

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 天气 | Weather | Clima | ts:gfxweather | |
| 晴朗 | Clear | Despejado | ts:weatherclear | |
| 多云 | Cloudy | Nublado | ts:weathercloudy | |
| 下雨 | Rain | Lluvia | ts:weatherrain | |
| 雷暴 | Thunderstorm | Tormenta eléctrica | ts:weatherstorm | the super weapon is 闪电风暴 / Lightning Storm / Tormenta de rayos |
| 太阳雨 | Sunshower | Lluvia con sol | ts:weathersunshower | |
| 冻雨 | Freezing Rain | Lluvia helada | ts:weatherfreezingrain | |
| 冰雹 | Hail | Granizo | ts:weatherhail | |
| 下雪 | Snow | Nieve | ts:weathersnow | |
| 暴风雪 | Blizzard | Ventisca | ts:weatherblizzard | |
| 浓雾 | Dense Fog | Niebla densa | ts:weatherfog | |
| 沙尘暴 | Sandstorm | Tormenta de arena | ts:weathersand | was 沙尘 |
| 大风 | Gale | Vendaval | ts:weathergale | |
| 龙卷风 | Tornado | Tornado | ts:weathertornado | |
| 热浪 | Heat Wave | Ola de calor | ts:weatherheat | |
| 极光 | Aurora | Aurora | ts:weatheraurora | |
| 随机变化 | Random | Cambiante | ts:weatherrandom | |
| 闪电, 雷声 | lightning, thunder | rayo, trueno | | |
| 彩虹 | rainbow | arcoíris | | |
| 风 | wind | viento | | |
| 白天, 夜晚 | day, night | día, noche | | |

## Ground, traces, damage

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 地形 | terrain | terreno | | |
| 草地 | grass, meadow | hierba, pradera | | |
| 泥地 | mud | barro | | not lodo |
| 水洼 | puddle | charco | | |
| 沙地 | sand | arena | | |
| 积雪 | snow cover | nieve acumulada | | on the ground; 下雪 is the weather |
| 冰, 霜 | ice, frost | hielo, escarcha | | |
| 公路 | road | carretera | | |
| 悬崖 | cliff | acantilado | | |
| 斜坡 | slope | pendiente | | |
| 岸边 | shore | orilla | | |
| 桥梁 | bridge | puente | | |
| 树木 | trees | árboles | ts:burningtrees | |
| 弹坑 | crater | cráter | | |
| 焦痕 | scorch mark | quemadura | | |
| 车辙 | tracks | rodadas | | |
| 残骸 | wreck | restos | | |
| 碎片 | debris | escombros | | |
| 血迹 | blood | sangre | stt:gfxgore | |
| 锈迹 | rust | óxido | | |
| 烟, 火焰, 爆炸 | smoke, fire, explosion | humo, fuego, explosión | stt:gfxeffects | |
| 辐射 | radiation | radiación | | |
| 黑雾 | shroud | zona sin explorar | | ground nobody has seen yet |
| 温带, 雪地, 城市 | temperate, snow, urban | templado, nieve, ciudad | | theaters of the maps; 战区 / theater / escenario |

## Interface and computer

| 中文 | English | Español | keys | note |
|---|---|---|---|---|
| 主菜单 | Main Menu | Menú principal | gui:mainmenu, ts:backtomenu | was 主选单 |
| 选项 | Options | Opciones | gui:options | the page; one group in it is 设置 (图形设置 / Graphics / Gráficos) |
| 确定 | OK | Aceptar | gui:ok, gui:okay | |
| 取消 | Cancel | Cancelar | gui:cancel | |
| 返回 | Back | Volver | gui:back | was 上一页 |
| 关闭 | Close, Off, Closed | Cerrar, Desactivado, Cerrado | gui:close, txt_off, gui:closed | one word in Chinese, three in the others: look at the key |
| 开启 | On, Open | Activado, Abierto | txt_on, gui:open | was 启动 |
| 重试 | Retry | Reintentar | ts:onlinetryagain | |
| 重新加载 | reload | recargar | ts:reloadpage | not 刷新 |
| 保存, 删除, 重命名 | Save, Delete, Rename | Guardar, Eliminar, Cambiar nombre | | |
| 导入, 导出 | Import, Export | Importar, Exportar | | |
| 上传, 下载 | Upload, Download | Subir, Descargar | | |
| 文件, 文件夹 | file, folder | archivo, carpeta | | not fichero |
| 模组 | mod | mod | gui:mods | was MOD |
| 画面 | graphics, picture | gráficos, imagen | | |
| 特效质量 | Effects | Efectos | ts:gfxeffects | levels 最低, 低, 中, 高, 极高 / Minimal, Low, Medium, High, Ultra / Mínimo, Bajo, Medio, Alto, Ultra |
| 性能 | performance | rendimiento | ts:perfopts | |
| 帧率 | frame rate, FPS | FPS | cmnd:togglefps | |
| 浏览器 | browser | navegador | | |
| 显卡, 显卡驱动 | graphics card, graphics driver | tarjeta gráfica, controlador gráfico | ts:graphics* | |
| 全屏 | full screen, fullscreen | pantalla completa | gui:fullscreen | |
| 音量 | volume | volumen | ts:volumeopts | |
| 音乐, 音效, 语音, 环境音 | music, sound effects, voices, ambient | música, efectos, voces, ambiente | gui:*volume | |
| 语言 | Language | Idioma | | the three names always in their own language: 简体中文, English, Español |

## Ranks of a player

| 中文 | English | Español | keys |
|---|---|---|---|
| 列兵 | Private | Soldado raso | gui:rankprivate |
| 下士 | Corporal | Cabo | gui:rankcorporal |
| 中士 | Sergeant | Sargento | gui:ranksergeant |
| 少尉 | Lieutenant | Teniente | gui:ranklieutenant |
| 少校 | Major | Comandante | gui:rankmajor |
| 上校 | Colonel | Coronel | gui:rankcolonel |
| 准将 | Brigadier General | General de brigada | gui:rankbriggeneral |
| 将军 | General | General | gui:rankgeneral |
| 五星上将 | 5-Star General | General de cinco estrellas | gui:rankfivestar |
| 统帅 | Commander-in-Chief | Comandante en jefe | gui:rankcmdinchief |

## Changes

| who | when | term | why |
|---|---|---|---|
| audit | 24 December | first version | |
