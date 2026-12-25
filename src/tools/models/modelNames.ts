import { PLACE_NAMES } from './placeNames';
export type Language = 'zh' | 'en';
export type Name = readonly [zh: string, en: string];
/** Units, buildings of the armies, and all that has a name of its own. */
const NAMES: Record<string, Name> = {
    // Allied vehicles
    GTNK: ['灰熊坦克', 'Grizzly Tank'], SREF: ['光棱坦克', 'Prism Tank'], RTNK: ['幻影坦克', 'Mirage Tank'], TNKD: ['坦克杀手', 'Tank Destroyer'],
    HWTZ: ['榴弹炮', 'Howitzer'], ROBO: ['遥控坦克', 'Robot Tank'], BFRT: ['战斗要塞', 'Battle Fortress'], FV: ['多功能步兵车', 'IFV'],
    CMIN: ['超时空采矿车', 'Chrono Miner'], CMON: ['超时空采矿车（卸矿）', 'Chrono Miner (Unloading)'], MCV: ['盟军基地车', 'Allied MCV'],
    // Soviet vehicles
    HTNK: ['犀牛坦克', 'Rhino Tank'], MTNK: ['天启坦克', 'Apocalypse Tank'], TTNK: ['磁能坦克', 'Tesla Tank'], HTK: ['防空履带车', 'Flak Track'],
    V3: ['V3 火箭发射车', 'V3 Launcher'], V3WO: ['V3 火箭发射车（已发射）', 'V3 Launcher (Rocket Fired)'], DTRUCK: ['自爆卡车', 'Demolition Truck'],
    DRON: ['恐怖机器人', 'Terror Drone'], HARV: ['武装采矿车', 'War Miner'], HORV: ['武装采矿车（卸矿）', 'War Miner (Unloading)'], SMCV: ['苏军基地车', 'Soviet MCV'],
    // Vehicles of Yuri
    LTNK: ['狂风坦克', 'Lasher Tank'], YTNK: ['盖特机炮坦克', 'Gattling Tank'], TELE: ['磁电坦克', 'Magnetron'], MIND: ['精神控制车', 'Master Mind'],
    CAOS: ['神经突击车', 'Chaos Drone'], SMIN: ['奴隶矿车', 'Slave Miner'], YAREFN: ['奴隶矿场（已展开）', 'Slave Miner (Deployed)'], PCV: ['尤里基地车', 'Yuri MCV'],
    // Civilian vehicles
    CAR: ['轿车', 'Car'], TAXI: ['出租车', 'Taxi'], YCAB: ['黄色出租车', 'Yellow Cab'], BCAB: ['黑色出租车', 'Black Cab'], COP: ['警车', 'Police Car'],
    EUROC: ['欧洲小轿车', 'European Compact'], LIMO: ['加长轿车', 'Limousine'], STANG: ['跑车', 'Sports Car'], SUVB: ['越野车（黑）', 'SUV (Black)'], SUVW: ['越野车（白）', 'SUV (White)'],
    PICK: ['皮卡', 'Pickup'], PTRUCK: ['旧皮卡', 'Old Pickup'], JEEP: ['吉普车', 'Jeep'], BUS: ['校车', 'School Bus'], DDBX: ['双层巴士', 'Double-decker Bus'], WINI: ['房车', 'Motorhome'],
    TRUCKA: ['卡车', 'Truck'], TRUCKB: ['卡车（满载）', 'Truck (Loaded)'], PROPA: ['宣传车', 'Propaganda Truck'], AMBU: ['救护车', 'Ambulance'], FTRK: ['消防车', 'Fire Truck'],
    TRACTOR: ['拖拉机', 'Tractor'], CONA: ['挖掘机', 'Excavator'],
    // Ships
    DEST: ['驱逐舰', 'Destroyer'], AEGIS: ['神盾巡洋舰', 'Aegis Cruiser'], CARRIER: ['航空母舰', 'Aircraft Carrier'], LCRF: ['盟军两栖运输艇', 'Allied Amphibious Transport'],
    CDEST: ['海岸警卫艇', 'Coast Guard Boat'], SUB: ['台风级攻击潜艇', 'Typhoon Attack Sub'], DRED: ['无畏级战舰', 'Dreadnought'], HYD: ['海蝎', 'Sea Scorpion'],
    TRS: ['苏军两栖运输艇', 'Soviet Amphibious Transport'], VLAD: ['弗拉基米尔的旗舰', "Vladimir's Dreadnought"], BSUB: ['雷鸣潜艇', 'Boomer'],
    YHVR: ['尤里两栖运输艇', 'Yuri Amphibious Transport'], CRUISE: ['游轮', 'Cruise Ship'], TUG: ['拖船', 'Tugboat'],
    // Aircraft
    FALC: ['入侵者战机', 'Intruder'], BEAG: ['黑鹰战机', 'Black Eagle'], HORNET: ['大黄蜂战机', 'Hornet'], ASW: ['鱼鹰反潜机', 'Osprey'], SHAD: ['夜鹰直升机', 'Nighthawk Transport'],
    PDPLANE: ['伞兵运输机', 'Paradrop Plane'], CARGOPLANE: ['大型运输机', 'Cargo Plane'], ZEP: ['基洛夫空艇', 'Kirov Airship'], HIND: ['雌鹿运输直升机', 'Hind Transport'],
    SCHP: ['武装直升机', 'Siege Chopper'], SCHD: ['武装直升机（已展开）', 'Siege Chopper (Deployed)'], SPYP: ['间谍侦察机', 'Spy Plane'], BPLN: ['米格战机', 'MiG'], DISK: ['镭射幽浮', 'Floating Disc'],
    // Soldiers
    GI: ['美国大兵', 'GI'], GGI: ['重装大兵', 'Guardian GI'], ENGINEER: ['工程师', 'Engineer'], SEAL: ['海豹部队', 'Navy SEAL'], SEALA: ['海豹部队（任务版）', 'Navy SEAL (Mission)'],
    TANY: ['谭雅', 'Tanya'], SPY: ['间谍', 'Spy'], SNIPE: ['狙击手', 'Sniper'], CLEG: ['超时空军团兵', 'Chrono Legionnaire'], CCOMAND: ['超时空突击队', 'Chrono Commando'],
    ROCK: ['火箭飞行兵', 'Rocketeer'], SSRV: ['特勤人员', 'Secret Service'], PTROOP: ['心灵突击队', 'Psi-Corps Trooper'], PENTGEN: ['五角大楼将军', 'Pentagon General'],
    CONS: ['动员兵', 'Conscript'], FLAKT: ['防空步兵', 'Flak Trooper'], SHK: ['磁爆步兵', 'Tesla Trooper'], IVAN: ['疯狂伊文', 'Crazy Ivan'], CIVAN: ['超时空伊文', 'Chrono Ivan'],
    DESO: ['辐射工兵', 'Desolator'], TRST: ['恐怖分子', 'Terrorist'], BORIS: ['鲍里斯', 'Boris'], LUNR: ['登月飞行兵', 'Cosmonaut'], VLADIMIR: ['弗拉基米尔', 'Vladimir'],
    INIT: ['尤里新兵', 'Initiate'], VIRUS: ['病毒狙击手', 'Virus'], BRUTE: ['狂兽人', 'Brute'], YURI: ['尤里复制人', 'Yuri Clone'], YURIPR: ['尤里 X', 'Yuri Prime'], SLAV: ['奴工', 'Slave'],
    // Civilians
    CIVA: ['得州居民 1', 'Texan 1'], CIVB: ['得州居民 2', 'Texan 2'], CIVC: ['得州居民 3', 'Texan 3'], CIV1: ['平民 1', 'Civilian 1'], CIV2: ['平民 2', 'Civilian 2'],
    CIV3: ['平民 3', 'Civilian 3'], CIVBF: ['海滩游客（女）', 'Beachgoer (Woman)'], CIVBTM: ['海滩游客（瘦）', 'Beachgoer (Slim)'], CIVBFM: ['海滩游客（胖）', 'Beachgoer (Stout)'],
    CIVBBP: ['棒球运动员', 'Baseball Player'], CIVSF: ['雪地居民（女）', 'Winter Civilian (Woman)'], CIVSTM: ['雪地居民（瘦）', 'Winter Civilian (Slim)'],
    CIVSFM: ['雪地居民（胖）', 'Winter Civilian (Stout)'], PRES: ['总统', 'President'], HANDLER: ['驯兽师', 'Animal Handler'], SKELETON: ['骷髅', 'Skeleton'], CHARRED: ['焦尸', 'Charred Body'],
    PARACH: ['降落伞', 'Parachute'], PARACHUTE: ['降落伞', 'Parachute'],
    // Zombies
    ZCIVA: ['行尸 1', 'Walker 1'], ZCIVB: ['行尸 2', 'Walker 2'], ZCIVC: ['行尸 3', 'Walker 3'], ZCIVD: ['行尸 4', 'Walker 4'],
    ZSOLA: ['僵尸士兵 1', 'Dead Soldier 1'], ZSOLB: ['僵尸士兵 2', 'Dead Soldier 2'], ZDOG: ['尸犬', 'Dead Hound'], ZRUN: ['疾行者', 'Runner'],
    ZSPIT: ['喷酸者', 'Spitter'], ZBURST: ['毒爆者', 'Burster'], ZBRUTE: ['蛮尸', 'Zombie Brute'], ZBOSS: ['尸王', 'Giant'],
    // Animals
    DOG: ['苏军警犬', 'Soviet Attack Dog'], ADOG: ['盟军警犬', 'Allied Attack Dog'], COW: ['奶牛', 'Cow'], CAML: ['骆驼', 'Camel'], ALL: ['鳄鱼', 'Alligator'], POLARB: ['北极熊', 'Polar Bear'],
    JOSH: ['猴子', 'Monkey'], DLPH: ['海豚', 'Dolphin'], SQD: ['巨型乌贼', 'Giant Squid'], GULL: ['海鸥', 'Seagull'], CROW: ['乌鸦', 'Crow'], PIGEON: ['鸽子', 'Pigeon'], EAGLE: ['老鹰', 'Eagle'],
    BLOODWATER: ['水中血迹', 'Blood in the Water'], BLOODLAND: ['地面血泊', 'Pool of Blood'],
    // Allied buildings
    GACNST: ['盟军建造厂', 'Allied Construction Yard'], GAPOWR: ['发电厂', 'Power Plant'], GAPILE: ['盟军兵营', 'Allied Barracks'], GAREFN: ['盟军矿石精炼厂', 'Allied Ore Refinery'],
    GAWEAP: ['盟军战车工厂', 'Allied War Factory'], GAOREP: ['矿石精炼器', 'Ore Purifier'], GADEPT: ['盟军维修厂', 'Allied Service Depot'], GAAIRC: ['空军指挥部', 'Airforce Command HQ'],
    GARADR: ['盟军雷达站', 'Allied Radar'], GAYARD: ['盟军船厂', 'Allied Shipyard'], GATECH: ['盟军作战实验室', 'Allied Battle Lab'], GASPST: ['间谍卫星', 'Spy Satellite Uplink'],
    GAROBO: ['遥控中心', 'Robot Control Center'], GAWETH: ['天气控制器', 'Weather Controller'], GACSPH: ['超时空传送仪', 'Chronosphere'], GAPILL: ['机枪碉堡', 'Pill Box'],
    GAPRIS: ['光棱塔', 'Prism Tower'], NASAM: ['爱国者飞弹', 'Patriot Missile'], GTGCAN: ['巨炮', 'Grand Cannon'], GAGAP: ['裂缝产生器', 'Gap Generator'], GALITE: ['照明灯', 'Light Post'],
    GAGATE_A: ['盟军闸门', 'Allied Gate'], GAWALL: ['盟军围墙', 'Allied Wall'], GASAND: ['沙袋墙', 'Sandbags'],
    // Soviet buildings
    NACNST: ['苏军建造厂', 'Soviet Construction Yard'], NAPOWR: ['磁能反应炉', 'Tesla Reactor'], NANRCT: ['核子反应堆', 'Nuclear Reactor'], NAREFN: ['苏军矿石精炼厂', 'Soviet Ore Refinery'],
    NAWEAP: ['苏军战车工厂', 'Soviet War Factory'], NADEPT: ['苏军维修厂', 'Soviet Service Depot'], NAHAND: ['苏军兵营', 'Soviet Barracks'], NARADR: ['雷达塔', 'Radar Tower'],
    NAYARD: ['苏军船厂', 'Soviet Shipyard'], NATECH: ['苏军作战实验室', 'Soviet Battle Lab'], NACLON: ['复制中心', 'Cloning Vats'], NAPSIS: ['心灵探测器', 'Psychic Sensor'],
    NAPSYB: ['心灵信标', 'Psychic Beacon'], NAPSYA: ['心灵控制增幅器', 'Psychic Amplifier'], NAINDP: ['工业工厂', 'Industrial Plant'], NAIRON: ['铁幕装置', 'Iron Curtain'],
    NAMISL: ['核弹发射井', 'Nuclear Missile Silo'], NATSLA: ['磁暴线圈', 'Tesla Coil'], NALASR: ['哨戒炮', 'Sentry Gun'], NAFLAK: ['防空炮', 'Flak Cannon'], NABNKR: ['战斗碉堡', 'Battle Bunker'],
    NAGATE_A: ['苏军闸门', 'Soviet Gate'], NAGATE_B: ['苏军闸门（另一方向）', 'Soviet Gate (Turned)'], NAWALL: ['苏军围墙', 'Soviet Wall'],
    // Walls, bridges and rails
    CAFNCB: ['黑色铁栅栏', 'Black Iron Fence'], CAFNCW: ['白色尖桩栅栏', 'White Picket Fence'], CAFNCP: ['监狱铁丝网', 'Prison Fence'], CAKRMW: ['克里姆林宫围墙', 'Kremlin Wall'],
    FENCE_WHITE: ['白色木栅栏', 'White Wooden Fence'], FENCE_WIRE: ['铁丝木桩栏', 'Wire Fence'], FENCE_RAIL: ['木栏杆', 'Rail Fence'],
    LOBRDG: ['木质低桥', 'Low Wooden Bridge'], LOBRDB: ['混凝土低桥', 'Low Concrete Bridge'], BRIDGE_X: ['混凝土高桥', 'High Concrete Bridge'],
    BRIDGE_Y: ['混凝土高桥（另一方向）', 'High Concrete Bridge (Turned)'], BRIDGB_X: ['木质高桥', 'High Wooden Bridge'], BRIDGB_Y: ['木质高桥（另一方向）', 'High Wooden Bridge (Turned)'],
    RAILBRDG_X: ['铁路桥', 'Railway Bridge'], RAILBRDG_Y: ['铁路桥（另一方向）', 'Railway Bridge (Turned)'], TRACKS: ['铁路', 'Railway'], TRACKS_ALL: ['铁轨样式', 'Track Pieces'], TRACKS_END: ['铁轨尽头', 'End of the Track'],
    // Ore and crystals
    TIB: ['金矿田', 'Ore Field'], TIB2: ['金矿田（第二种）', 'Ore Field (Second Kind)'], TIB3: ['金矿田（第三种）', 'Ore Field (Third Kind)'], GEM: ['宝石矿田', 'Gem Field'],
    // Shots
    V3ROCKET: ['V3 火箭', 'V3 Rocket'], DMISL: ['无畏级导弹', 'Dreadnought Missile'], DREDMISS: ['无畏级巡航导弹', 'Dreadnought Cruise Missile'], CMISL: ['巡航导弹', 'Cruise Missile'],
    DRAGON: ['龙式火箭弹', 'Dragon Rocket'], MEDUSA: ['美杜莎防空导弹', 'Medusa Missile'], MISLCHEM: ['化学导弹', 'Chemical Missile'], '120MM': ['120 毫米坦克炮弹', '120 mm Tank Shell'],
    CANISTER: ['炸弹筒', 'Canister Bomb'], DISCUS: ['圆盘炸弹', 'Disc Bomb'], ZBOMB: ['基洛夫炸弹', 'Kirov Bomb'], SUBT: ['潜艇鱼雷', 'Submarine Torpedo'], NKMSLUP: ['核弹（升空）', 'Nuclear Missile (Rising)'],
    NKMSLDN: ['核弹（坠落）', 'Nuclear Missile (Falling)'], TORPEDO: ['磁能球', 'Tesla Orb'], PULSBALL: ['电磁脉冲球', 'Pulse Ball'],
    // Pieces that fly off
    CRYSTAL4: ['水晶碎片', 'Crystal Shard'], PIECE: ['金属碎片', 'Scrap Metal'], TIRE: ['轮胎', 'Tire'], GASTANK: ['油箱', 'Fuel Tank'], MTRS: ['小陨石', 'Small Meteorite'], MTRB: ['大陨石', 'Large Meteorite'],
    DPLATE: ['装甲板', 'Armor Plate'], DARMOUR: ['反应装甲块', 'Reactive Armor Block'], DSKIRT: ['履带护裙', 'Track Skirt'], DWHEEL: ['负重轮', 'Road Wheel'], DLINKS: ['履带链节', 'Track Links'],
    DHATCH: ['舱盖', 'Hatch'], DBARREL: ['断裂的炮管', 'Broken Gun Barrel'], DENGINE: ['引擎残块', 'Engine Block'], DMOTOR: ['电机残件', 'Electric Motor'], DBLADE: ['旋翼碎片', 'Rotor Blade'],
    DWING: ['机翼碎片', 'Piece of a Wing'], DPIPE: ['排气管', 'Exhaust Pipe'], SONICTURRET: ['炸飞的声波炮塔', 'Blown-off Sonic Turret'], '4TNKTURRET': ['炸飞的双管炮塔', 'Blown-off Twin Turret'],
    // What is left of buildings, machines and people
    PC_GIRDER: ['工字钢梁', 'Steel Girder'], PC_GIRDER_BENT: ['弯折的钢梁', 'Bent Girder'], PC_ANGLE: ['角钢', 'Angle Iron'], PC_TRUSS: ['桁架残段', 'Piece of a Truss'], PC_PIPE: ['钢管', 'Steel Pipe'],
    PC_PIPE_BENT: ['弯折的钢管', 'Bent Pipe'], PC_SHEET: ['撕裂的钢板', 'Torn Steel Sheet'], PC_SHEET_RIBBED: ['波纹铁皮', 'Corrugated Sheet'], PC_GEAR: ['齿轮', 'Gear Wheel'], PC_SPRING: ['弹簧', 'Spring'],
    PC_CABLE: ['电缆圈', 'Coil of Cable'], PC_DUCT: ['通风管残段', 'Piece of a Duct'], PC_WHEEL: ['脱落的车轮', 'Lost Wheel'], PC_AXLE: ['断裂的车轴', 'Broken Axle'],
    PC_SLAB: ['楼板残块', 'Piece of a Floor Slab'], PC_PILLAR: ['断裂的立柱', 'Broken Pillar'], PC_BRICK: ['砖块', 'Brick'], PC_BRICK_HALF: ['半块砖', 'Half a Brick'], PC_BRICKS: ['砖墙残块', 'Piece of a Brick Wall'],
    PC_BRICKS_CORNER: ['砖墙墙角', 'Brick Wall Corner'], PC_TILE: ['陶土瓦片', 'Clay Roof Tile'], PC_TILE_GREY: ['灰色瓦片', 'Grey Roof Tile'], PC_TILE_RED: ['红色瓦片', 'Red Roof Tile'],
    PC_TILES: ['屋顶残片', 'Piece of a Roof'], PC_STONE: ['石块', 'Stone'], PC_PEBBLE: ['小石子', 'Pebble'], PC_CLOD: ['土块', 'Clod of Earth'], PC_CLOD_GRASS: ['带草的土块', 'Clod with Grass'],
    PC_HEAP_WOOD: ['木料废墟堆', 'Timber Heap'], PC_HEAP_STEEL: ['钢铁废墟堆', 'Steel Heap'],
    PC_PLANK: ['长木板', 'Long Plank'], PC_PLANK_SHORT: ['断木板', 'Broken Plank'], PC_BOARDS: ['钉在一起的木板', 'Boards Nailed Together'], PC_BEAM: ['木梁', 'Wooden Beam'], PC_BEAM_BURNT: ['烧焦的木梁', 'Burnt Beam'],
    PC_SPLINTER: ['碎木片', 'Wood Splinter'], PC_WINDOW: ['窗框', 'Window Frame'], PC_DOOR: ['门板', 'Door'], PC_CRATE: ['钉板木箱', 'Nailed Crate'], PC_CRATE_BROKEN: ['破损的木箱', 'Broken Crate'],
    PC_PALLET: ['破旧的托盘', 'Worn Pallet'], PC_BRANCH: ['带叶的树枝', 'Leafy Branch'], PC_BRANCH_DRY: ['枯树枝', 'Dry Branch'], PC_LOG: ['断裂的树干', 'Broken Trunk'], PC_LOG_BURNT: ['烧焦的树干', 'Burnt Trunk'],
    PC_TUMBLEWEED: ['风滚草', 'Tumbleweed'], PC_LADDER: ['木梯', 'Wooden Ladder'], PC_LEAF: ['落叶', 'Fallen Leaf'], PC_LEAF_DRY: ['枯叶', 'Dry Leaf'], PC_TUFT: ['草丛碎块', 'Tuft of Grass'], PC_TUFT_DRY: ['枯草团', 'Tuft of Dry Grass'],
    PC_CHAIR: ['椅子', 'Chair'], PC_TABLE: ['桌子', 'Table'], PC_BED: ['铁架床', 'Iron Bed'], PC_CUPBOARD: ['柜子', 'Cupboard'], PC_SOFA: ['沙发', 'Sofa'], PC_STOVE: ['炉灶', 'Stove'],
    PC_DRUM_RED: ['红色油桶', 'Red Drum'], PC_DRUM_BLUE: ['蓝色油桶', 'Blue Drum'], PC_DRUM_OLIVE: ['军绿油桶', 'Olive Drum'], PC_DRUM_STEEL: ['钢桶', 'Steel Drum'], PC_DRUM_BURNT: ['烧毁的油桶', 'Burnt Drum'],
    PC_JERRYCAN: ['便携油桶', 'Jerrycan'], PC_BARREL: ['木桶', 'Wooden Barrel'],
    PC_HELMET: ['军绿钢盔', 'Olive Helmet'], PC_HELMET_STEEL: ['灰色钢盔', 'Grey Helmet'], PC_HELMET_WHITE: ['白色头盔', 'White Helmet'], PC_HARDHAT: ['安全帽', 'Hard Hat'], PC_USHANKA: ['护耳皮帽', 'Ushanka'],
    PC_CAP: ['军帽', 'Peaked Cap'], PC_RIFLE: ['步枪', 'Rifle'], PC_RIFLE_WOOD: ['木托步枪', 'Wooden Rifle'], PC_TUBE: ['火箭筒', 'Rocket Launcher'], PC_BOOT: ['军靴', 'Boot'], PC_PACK: ['背包', 'Backpack'],
    PC_AMMOBOX: ['子弹箱', 'Cartridge Box'], PC_SHELLCASE: ['炮弹壳', 'Shell Case'], PC_BRASS: ['子弹壳', 'Cartridge Case'], PC_MAGAZINE: ['弹匣', 'Magazine'], PC_SANDBAG: ['沙袋', 'Sandbag'],
    PC_SANDBAGS: ['散落的沙袋', 'Scattered Sandbags'], PC_SHELLS: ['炮弹壳堆', 'Heap of Shell Cases'], PC_GRAVE: ['步枪和钢盔的墓标', 'Soldier\'s Grave'], PC_CROSS: ['木十字架', 'Wooden Cross'],
    PC_EMBERS: ['余烬', 'Embers'], PC_BONE: ['骨头', 'Bone'], PC_RIBS: ['肋骨', 'Ribs'], PC_SKULL: ['头骨', 'Skull'], PC_RAG: ['军服碎布', 'Scrap of a Uniform'], PC_RAG_TEAM: ['阵营色碎布', 'Rag in Team Color'],
    PC_CLOTH: ['落地的降落伞', 'Fallen Parachute'],
    PC_RAFT: ['救生筏', 'Life Raft'], PC_LIFEBOAT: ['救生艇', 'Lifeboat'], PC_LIFERING: ['救生圈', 'Life Ring'], PC_LIFEJACKET: ['救生衣', 'Life Jacket'], PC_MATTRESS: ['床垫', 'Mattress'], PC_OAR: ['船桨', 'Oar'],
    PC_ROPE: ['缆绳', 'Rope'], PC_BUOY: ['浮标', 'Buoy'], PC_PAPER: ['纸片', 'Sheet of Paper'], PC_PAPERS: ['散落的纸张', 'Loose Papers'], PC_HATCH: ['船舱盖', 'Ship Hatch'],
    // Things on the map
    BEACON: ['信标', 'Beacon'], FLAG: ['旗帜', 'Flag'], MINE_SEA: ['水雷', 'Sea Mine'], MINE_LAND: ['地雷', 'Land Mine'], CRATE: ['补给箱', 'Supply Crate'], WCRATE: ['水上补给箱', 'Floating Supply Crate'],
    BRUSH_1: ['枯枝堆', 'Heap of Brushwood'], BUSH_RED: ['红花灌木', 'Red Flowering Bush'], BUSH_PINK: ['粉花灌木', 'Pink Flowering Bush'], BUSH_WHITE: ['白花灌木', 'White Flowering Bush'],
    BUSH_VIOLET: ['紫花灌木', 'Violet Flowering Bush'], BUSH_DRY: ['干枯灌木', 'Dry Bush'], STUMP_BURNT: ['烧焦的树桩', 'Burnt Stump'], LOG_BIRCH: ['白桦原木', 'Birch Log'],
    CR: ['弹坑', 'Craters'], BURN: ['焦痕', 'Scorch Marks'],
    ...PLACE_NAMES,
};
/** Models that differ by a number: # stands for it. */
const SERIES: readonly (readonly [pattern: RegExp, zh: string, en: string])[] = [
    [/^HOUSE_(\d+x\d+)_1$/, '住宅 #', 'House #'], [/^HOUSE_(\d+x\d+)_2$/, '公寓楼 #', 'Apartment Block #'], [/^HOUSE_(\d+x\d+)_3$/, '办公楼 #', 'Office Building #'],
    [/^SCAFFOLD_(\w+)$/, '脚手架 #', 'Scaffold #'], [/^NAWALL_(\d+)$/, '苏军围墙 #', 'Soviet Wall #'], [/^GAWALL_(\d+)$/, '盟军围墙 #', 'Allied Wall #'], [/^GASAND_(\d+)$/, '沙袋墙 #', 'Sandbags #'],
    [/^CAFNCB_(\d+)$/, '黑色铁栅栏 #', 'Black Iron Fence #'], [/^CAFNCW_(\d+)$/, '白色尖桩栅栏 #', 'White Picket Fence #'], [/^CAFNCP_(\d+)$/, '监狱铁丝网 #', 'Prison Fence #'],
    [/^CAKRMW_(\d+)$/, '克里姆林宫围墙 #', 'Kremlin Wall #'], [/^FENCE(0\d|1[01])$/, '白色木栅栏 #', 'White Wooden Fence #'], [/^FENCE(\d+)$/, '铁丝木桩栏 #', 'Wire Fence #'],
    [/^FENCE_RAIL_(\d)$/, '木栏杆 #', 'Rail Fence #'], [/^LOBRDG(\d+)$/, '木质低桥 #', 'Low Wooden Bridge #'], [/^LOBRDB(\d+)$/, '混凝土低桥 #', 'Low Concrete Bridge #'],
    [/^TRACKS(\d+)$/, '铁轨 #', 'Railway Track #'], [/^TRTUNN(\d+)$/, '铁路隧道口 #', 'Railway Tunnel #'],
    [/^TREE(\d+)$/, '地图树木 #', 'Map Tree #'], [/^CHERRY_(\d+)$/, '樱花树 #', 'Cherry Tree #'], [/^OAK_(\d+)$/, '橡树 #', 'Oak #'], [/^MAPLE_(\d+)$/, '枫树 #', 'Maple #'],
    [/^FIR_(\d+)$/, '冷杉 #', 'Fir #'], [/^PINE_(\d+)$/, '松树 #', 'Pine #'], [/^POPLAR_(\d+)$/, '白杨 #', 'Poplar #'], [/^CYPRESS_(\d+)$/, '柏树 #', 'Cypress #'], [/^BIRCH_(\d+)$/, '白桦 #', 'Birch #'],
    [/^WILLOW_(\d+)$/, '柳树 #', 'Willow #'], [/^PALM_(\d+)$/, '棕榈树 #', 'Palm #'], [/^CACTUS_(\d+)$/, '仙人掌 #', 'Cactus #'], [/^BARE_(\d+)$/, '枯树 #', 'Bare Tree #'], [/^BURNT_(\d+)$/, '烧焦的树 #', 'Burnt Tree #'],
    [/^BUSH_(\d+)$/, '灌木 #', 'Bush #'], [/^HEDGE_(\d+)$/, '树篱 #', 'Hedge #'], [/^GRASS_(\d+)$/, '高草丛 #', 'Tall Grass #'], [/^REED_(\d+)$/, '芦苇 #', 'Reeds #'], [/^FERN_(\d+)$/, '蕨类 #', 'Fern #'],
    [/^LILY_(\d+)$/, '睡莲 #', 'Water Lilies #'], [/^FLOWERS_(\d+)$/, '野花 #', 'Wild Flowers #'], [/^BED_(\d+)$/, '花坛 #', 'Flower Bed #'], [/^STUMP_(\d+)$/, '树桩 #', 'Stump #'], [/^LOG_(\d+)$/, '原木 #', 'Log #'],
    [/^LOGS_(\d+)$/, '原木堆 #', 'Pile of Logs #'], [/^ROCK_(\d+)$/, '岩石 #', 'Rock #'], [/^TROCK(\d+)$/, '草地岩石 #', 'Meadow Rock #'], [/^SROCK(\d+)$/, '沙地岩石 #', 'Desert Rock #'],
    [/^CLIFF_(\d+)$/, '悬崖 #', 'Cliff #'], [/^SHORE_(\d+)$/, '岸边礁石 #', 'Shore Rocks #'], [/^TIBTRE(\d+)$/, '矿柱 #', 'Ore Drill #'], [/^TIB(\d+)$/, '金矿 #', 'Ore #'], [/^TIB2_(\d+)$/, '金矿（第二种）#', 'Ore (Second Kind) #'],
    [/^TIB3_(\d+)$/, '金矿（第三种）#', 'Ore (Third Kind) #'], [/^GEM(\d+)$/, '宝石 #', 'Gems #'], [/^ICE(\d+)$/, '浮冰 #', 'Ice Floe #'], [/^CRATER(\d+)$/, '弹坑 #', 'Crater #'], [/^CR(\d+)$/, '小弹坑 #', 'Small Crater #'],
    [/^PC_TRACK(\d)$/, '履带残段（# 节）', 'Piece of Track (# Links)'], [/^PC_CONCRETE(\d)$/, '混凝土碎块 #', 'Concrete Chunk #'], [/^PC_HEAP_CONCRETE(\d)$/, '混凝土瓦砾堆 #', 'Concrete Heap #'],
    [/^PC_HEAP_BRICK(\d)$/, '碎砖堆 #', 'Brick Heap #'], [/^PC_FIR_BURNT(\d)$/, '烧焦的冷杉 #', 'Burnt Fir #'], [/^PC_GIB(\d)$/, '碎肉块 #', 'Flesh #'],
    [/^BURN(\d+)$/, '焦痕 #', 'Scorch Mark #'], [/^BURNT(\d+)$/, '大片焦痕 #', 'Large Scorch Mark #'],
];
/** @returns The name of a model or of an exhibit, undefined if there is none */
export function findName(id: string, language: Language): string | undefined {
    const at = language === 'zh' ? 0 : 1, own = NAMES[id];
    if (own) {
        return own[at];
    }
    for (const [pattern, ...names] of SERIES) {
        const match = pattern.exec(id);
        if (match) {
            return names[at].replace('#', match[1].replace(/^0+/, '').replace('x', '×'));
        }
    }
    return undefined;
}
export function nameOf(id: string, language: Language): string {
    return findName(id, language) ?? id;
}
