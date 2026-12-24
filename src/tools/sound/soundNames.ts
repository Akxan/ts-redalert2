import type { Name } from '@/tools/models/modelNames';
/** In the order of the page. Without the player's own files most voices are silent, so they come last. */
export const SOUND_GROUPS = ['weapons', 'blasts', 'vehicles', 'buildings', 'nature', 'interface', 'music', 'voices'] as const;
export type SoundGroup = (typeof SOUND_GROUPS)[number];
/** Who is heard: the code of a model, which has a name already, or a name of its own. */
export type Owner = string | Name;
type OwnerKind = 'person' | 'machine' | 'building';
/** With what the names in sound.ini begin. The longest one that fits counts, the page shows them in this order. */
export const OWNERS: readonly (readonly [prefix: string, owner: Owner, kind: OwnerKind])[] = [
    // Soldiers
    ['gi', 'GI', 'person'], ['engall', 'ENGINEER', 'person'], ['sniper', 'SNIPE', 'person'], ['rocketeer', 'ROCK', 'person'], ['seal', 'SEAL', 'person'], ['tanya', 'TANY', 'person'],
    ['spy', 'SPY', 'person'], ['chronolegion', 'CLEG', 'person'], ['chronocommando', 'CCOMAND', 'person'], ['ss', 'SSRV', 'person'],
    ['conscript', 'CONS', 'person'], ['engsov', ['苏军工程师', 'Soviet Engineer'], 'person'], ['flaktroop', 'FLAKT', 'person'], ['teslatroop', 'SHK', 'person'], ['crazyivan', 'IVAN', 'person'],
    ['desolator', 'DESO', 'person'], ['terrorist', 'TRST', 'person'], ['yuri', 'YURI', 'person'], ['radtrooper', ['辐射步兵', 'Rad Trooper'], 'person'],
    // Crews who share their lines
    ['genallvehicle', ['盟军战车', 'Allied Vehicles'], 'machine'], ['gensovvehicle', ['苏军战车', 'Soviet Vehicles'], 'machine'],
    ['genallwater', ['盟军舰船', 'Allied Ships'], 'machine'], ['gensovwater', ['苏军舰船', 'Soviet Ships'], 'machine'], ['gencar', ['民用汽车', 'Civilian Cars'], 'machine'],
    // Vehicles
    ['grizzlytank', 'GTNK', 'machine'], ['miragetank', 'RTNK', 'machine'], ['prismtank', 'SREF', 'machine'], ['tankdestroyer', 'TNKD', 'machine'], ['ifv', 'FV', 'machine'],
    ['chronominer', 'CMIN', 'machine'], ['mcv', ['基地车', 'MCV'], 'machine'], ['rhinotank', 'HTNK', 'machine'], ['apocalypse', 'MTNK', 'machine'], ['teslatank', 'TTNK', 'machine'],
    ['flaktrack', 'HTK', 'machine'], ['v3', 'V3', 'machine'], ['demotruck', 'DTRUCK', 'machine'], ['terrordrone', 'DRON', 'machine'], ['warminer', 'HARV', 'machine'],
    ['armoredtransport', ['装甲运兵车', 'Armored Transport'], 'machine'], ['lighttank', ['轻型坦克', 'Light Tank'], 'machine'], ['policecar', 'COP', 'machine'],
    // Ships
    ['destroyer', 'DEST', 'machine'], ['aegis', 'AEGIS', 'machine'], ['acc', 'CARRIER', 'machine'], ['landingcraft', ['两栖运输艇', 'Amphibious Transport'], 'machine'],
    ['sub', 'SUB', 'machine'], ['dreadnought', 'DRED', 'machine'], ['seawolf', 'HYD', 'machine'], ['cruiseship', 'CRUISE', 'machine'], ['tugboat', 'TUG', 'machine'],
    // Aircraft
    ['intruder', 'FALC', 'machine'], ['blackeagle', 'BEAG', 'machine'], ['blackops', 'SHAD', 'machine'], ['kirov', 'ZEP', 'machine'], ['hornet', 'HORNET', 'machine'],
    ['osprey', 'ASW', 'machine'], ['pdplane', 'PDPLANE', 'machine'],
    // Buildings that defend themselves, and others
    ['pillbox', 'GAPILL', 'building'], ['prismtower', 'GAPRIS', 'building'], ['patriot', 'NASAM', 'building'], ['grandcannon', 'GTGCAN', 'building'], ['sentrygun', 'NALASR', 'building'],
    ['flakcannon', 'NAFLAK', 'building'], ['teslacoil', 'NATSLA', 'building'], ['techoutpost', ['科技前哨站', 'Tech Outpost'], 'building'], ['paristower', ['埃菲尔铁塔', 'Eiffel Tower'], 'building'],
    ['powerplant', 'GAPOWR', 'building'], ['psychicamplifier', 'NAPSYA', 'building'],
    // Civilians
    ['civallfem', ['美国女平民', 'American Civilian (Woman)'], 'person'], ['civall', ['美国男平民', 'American Civilian (Man)'], 'person'], ['civtexan', ['得州居民', 'Texan'], 'person'],
    ['civsovfem', ['俄国女平民', 'Russian Civilian (Woman)'], 'person'], ['civsov', ['俄国男平民', 'Russian Civilian (Man)'], 'person'], ['civfat', ['胖平民', 'Stout Civilian'], 'person'],
    ['civthin', ['瘦平民', 'Slim Civilian'], 'person'], ['civ', ['平民', 'Civilian'], 'person'],
    // Animals
    ['dog', ['警犬', 'Attack Dog'], 'person'], ['husky', ['雪橇犬', 'Husky'], 'person'], ['dolphin', 'DLPH', 'person'], ['squid', 'SQD', 'person'], ['cow', 'COW', 'person'],
    ['alligator', 'ALL', 'person'], ['bear', 'POLARB', 'person'], ['chimp', 'JOSH', 'person'],
];
/** These answer with a machine noise instead of words. */
export const WORDLESS: ReadonlySet<string> = new Set(['terrordrone', 'gencar', 'sub']);
/** With what the names in sound.ini end, in the order of the page. The longest one that fits counts. */
export const USES: readonly (readonly [suffix: string, group: SoundGroup, use: Name, ofMachines?: readonly [SoundGroup, Name]])[] = [
    ['select', 'voices', ['选中', 'Selected']],
    ['move', 'voices', ['移动', 'Moving']],
    ['attackcommand', 'voices', ['攻击命令', 'Attack Order']],
    ['specialattack', 'voices', ['特殊攻击', 'Special Attack']],
    ['fear', 'voices', ['受惊', 'Under Fire']],
    ['created', 'voices', ['报到', 'Reporting']],
    ['powerdown', 'voices', ['电力中断', 'Power Failure']],
    ['ambient', 'voices', ['叫声', 'Call']],
    ['voicedie', 'voices', ['坠机呼叫', 'Going Down']],
    ['die', 'voices', ['阵亡', 'Dies'], ['blasts', ['被摧毁', 'Destroyed']]],
    ['attack', 'weapons', ['开火', 'Fires']],
    ['attackground', 'weapons', ['对地开火', 'Fires at the Ground']],
    ['attackair', 'weapons', ['对空开火', 'Fires at Aircraft']],
    ['attackdeployed', 'weapons', ['部署后开火', 'Fires Deployed']],
    ['eliteattack', 'weapons', ['精英开火', 'Elite Shot']],
    ['deploy', 'weapons', ['部署', 'Deploys']],
    ['undeploy', 'weapons', ['收起', 'Packs Up']],
    ['powerup', 'weapons', ['充能', 'Charging']],
    ['movestart', 'vehicles', ['起步', 'Drives Off']],
    ['moveloop', 'vehicles', ['行进', 'Under Way']],
    ['takeoff', 'vehicles', ['起飞', 'Take-off']],
    ['landing', 'vehicles', ['降落', 'Landing']],
    ['teleport', 'vehicles', ['超时空传送', 'Teleport']],
    ['ambience', 'vehicles', ['航行', 'At Sea']],
    ['crash', 'blasts', ['坠地', 'Crash']],
    ['collision', 'blasts', ['撞击', 'Collision']],
];
const SOLDIERS: Name = ['士兵', 'Soldiers'], BUILDINGS: Name = ['建筑', 'Buildings'], DEFENCES: Name = ['防御建筑', 'Defenses'], EXPLOSIONS: Name = ['爆炸', 'Explosions'];
const WATER_BLASTS: Name = ['水中爆炸', 'Explosions in Water'], CRATES: Name = ['补给箱', 'Crates'], MENUS: Name = ['菜单', 'Menus'], RADAR: Name = ['雷达', 'Radar'], CREDITS: Name = ['资金', 'Credits'];
const ALARMS: Name = ['警报', 'Alarms'], BRIEFING: Name = ['任务简报', 'Briefing'], SCORE: Name = ['战绩画面', 'Score Screen'], PLANNING: Name = ['路线规划', 'Planning Mode'], ROOM: Name = ['联机房间', 'Game Room'];
const PROMOTIONS: Name = ['晋升', 'Promotions'], TRANSPORTS: Name = ['运输工具', 'Transports'], WALLS: Name = ['碾过围墙', 'Walls Run Over'], SHIPS: Name = ['舰船', 'Ships'], GARRISONS: Name = ['驻军建筑', 'Garrisoned Buildings'];
const BIRDS: Name = ['鸟鸣', 'Birds'], CITY: Name = ['城市', 'City'], WAVES: Name = ['海浪和湖水', 'Waves'], CRICKETS: Name = ['蟋蟀', 'Crickets'], WIND: Name = ['风', 'Wind'], FALLING_WATER: Name = ['流水', 'Running Water'];
const READY: Name = ['就绪', 'Ready'], WAITING: Name = ['待命', 'On Standby'], WORKING: Name = ['运转', 'Working'];
/** Names in sound.ini that do not say it by themselves. */
export const SPECIAL: Record<string, readonly [group: SoundGroup, owner: Owner, use: Name]> = {
    // Soldiers and what they do
    cheer: ['voices', SOLDIERS, ['欢呼', 'Cheer']], infantrysquish: ['vehicles', SOLDIERS, ['被碾压', 'Run Over']], infantryzap: ['weapons', SOLDIERS, ['被电击', 'Electrocuted']],
    infantrymelt: ['weapons', SOLDIERS, ['被辐射熔化', 'Melted by Radiation']], infantrypsycrush: ['weapons', SOLDIERS, ['被心灵粉碎', 'Crushed by Mind Power']],
    crazyivanattack: ['weapons', 'IVAN', ['安放炸弹', 'Places a Bomb']], crazyivanbombtick: ['weapons', 'IVAN', ['炸弹倒计时', 'Ticking Bomb']], explosioncrazyivan: ['blasts', 'IVAN', ['炸弹爆炸', 'Bomb Goes Off']],
    sealplacebomb: ['weapons', 'SEAL', ['安放炸药', 'Places a Charge']], defusekit: ['weapons', 'ENGINEER', ['拆除炸弹', 'Defuses a Bomb']], spyattack: ['weapons', 'SPY', ['伪装', 'Disguise']],
    desolatordeploy: ['weapons', 'DESO', ['辐射地面', 'Irradiates the Ground']], teslatrooprechargecoil: ['weapons', 'SHK', ['给线圈充电', 'Charges a Coil']],
    chronolegionkill: ['weapons', 'CLEG', ['抹除目标', 'Erases a Target']], yurimindcontrol: ['weapons', 'YURI', ['精神控制', 'Mind Control']], yurideploy: ['weapons', 'YURI', ['心灵冲击波', 'Psychic Wave']],
    tanyaenterswater: ['nature', 'TANY', ['下水', 'Into the Water']], tanyaleaveswater: ['nature', 'TANY', ['上岸', 'Out of the Water']],
    alliedoccupiedattack: ['weapons', GARRISONS, ['盟军士兵开火', 'Allied Soldiers Fire']], sovietoccupiedattack: ['weapons', GARRISONS, ['苏军士兵开火', 'Soviet Soldiers Fire']],
    flare: ['weapons', ['信号弹', 'Flare'], ['发射', 'Fired']], squidattacknonship: ['weapons', 'SQD', ['触手拍击', 'Slaps with a Tentacle']],
    // Vehicles
    ifvcowshot: ['weapons', 'FV', ['发射奶牛', 'Fires a Cow']], ifvrepair: ['vehicles', 'FV', ['维修', 'Repairs']], ifvtransform: ['vehicles', 'FV', ['换装武器', 'Changes Its Weapon']],
    miragetankdisguise: ['vehicles', 'RTNK', ['伪装', 'Disguise']], kirovelitebomb: ['weapons', 'ZEP', ['精英炸弹', 'Elite Bomb']], explosionapocalypse: ['blasts', 'MTNK', ['炮弹爆炸', 'Shell Explodes']],
    oretruckharvest: ['vehicles', 'HARV', ['采矿', 'Harvesting']], policesirenloop: ['vehicles', 'COP', ['警笛', 'Siren']], propagandatruck: ['voices', 'PROPA', ['广播', 'Broadcast']],
    navalunitemerge: ['vehicles', ['潜艇和乌贼', 'Submarines and Squids'], ['浮出水面', 'Surfaces']], parachutedrop: ['vehicles', ['空降', 'Airdrop'], ['降落伞打开', 'Parachute Opens']],
    entertransport: ['vehicles', TRANSPORTS, ['上车', 'Boarding']], exittransport: ['vehicles', TRANSPORTS, ['下车', 'Leaving']],
    wallcrushsandbag: ['vehicles', WALLS, ['沙袋', 'Sandbags']], wallcrushblack: ['vehicles', WALLS, ['铁栅栏', 'Iron Fence']], wallcrushwhite: ['vehicles', WALLS, ['木栅栏', 'Picket Fence']],
    wallcrushkremlin: ['vehicles', WALLS, ['克里姆林宫围墙', 'Kremlin Wall']],
    // Explosions
    genvehicledie: ['blasts', ['战车', 'Vehicles'], ['被摧毁', 'Destroyed']], genaircraftcrash: ['blasts', ['飞机', 'Aircraft'], ['坠地', 'Crash']],
    genlargewaterdie: ['blasts', SHIPS, ['大型舰船沉没', 'Large Ship Sinks']], gensmallwaterdie: ['blasts', SHIPS, ['小型舰船沉没', 'Small Ship Sinks']],
    explosion01: ['blasts', EXPLOSIONS, ['短促爆炸', 'Short']], explosion05: ['blasts', EXPLOSIONS, ['小型爆炸', 'Small']], explosion06: ['blasts', EXPLOSIONS, ['清脆爆炸', 'Crisp']],
    explosion07: ['blasts', EXPLOSIONS, ['中型爆炸', 'Medium']], explosion09: ['blasts', EXPLOSIONS, ['较大爆炸', 'Sizable']], explosion10: ['blasts', EXPLOSIONS, ['大型爆炸', 'Large']],
    explosion11: ['blasts', EXPLOSIONS, ['巨型爆炸', 'Huge']], explosion12: ['blasts', EXPLOSIONS, ['火球', 'Fireball']], explosion13: ['blasts', EXPLOSIONS, ['爆裂', 'Burst']],
    explosion14: ['blasts', EXPLOSIONS, ['撞击爆炸', 'Impact']], explosion15: ['blasts', EXPLOSIONS, ['翻滚火焰', 'Rolling Flames']], explosionshard: ['blasts', EXPLOSIONS, ['碎片飞溅', 'Flying Shards']],
    explosionbarrel: ['blasts', EXPLOSIONS, ['油桶爆炸', 'Oil Barrel']],
    explosionwatersmall: ['blasts', WATER_BLASTS, ['小水花', 'Small']], explosionwatermed: ['blasts', WATER_BLASTS, ['中等水柱', 'Medium']], explosionwaterlarge: ['blasts', WATER_BLASTS, ['巨大水柱', 'Large']],
    buildinggenericdie: ['blasts', BUILDINGS, ['倒塌', 'Collapse']], monumentcrumble: ['blasts', ['名胜古迹', 'Monuments'], ['坍塌', 'Crumble']], nukeexplosion: ['blasts', 'NAMISL', ['核爆', 'Nuclear Explosion']],
    // Buildings
    placebuilding: ['buildings', BUILDINGS, ['放置', 'Placed']], sellbuilding: ['buildings', BUILDINGS, ['变卖', 'Sold']], buildinggarrisoned: ['buildings', BUILDINGS, ['士兵进驻', 'Garrisoned']],
    buildingrepaired: ['buildings', BUILDINGS, ['修复', 'Repaired']], buildingdamaged: ['buildings', BUILDINGS, ['受损', 'Damaged']], buildingmetaldamaged: ['buildings', BUILDINGS, ['金属建筑受损', 'Metal Building Damaged']],
    buildingfiremed: ['buildings', BUILDINGS, ['着火', 'On Fire']], buildingfirebig: ['buildings', BUILDINGS, ['大火', 'Large Fire']],
    poweron: ['buildings', DEFENCES, ['通电', 'Power On']], poweroff: ['buildings', DEFENCES, ['断电', 'Power Off']], grandcannonrotate: ['buildings', 'GTGCAN', ['转动炮塔', 'Turns the Turret']],
    teslacoilsuper: ['weapons', 'NATSLA', ['超载攻击', 'Overcharged Shot']], orerefineryprocessing: ['buildings', ['矿石精炼厂', 'Ore Refinery'], ['加工矿石', 'Processing']],
    oremineextract: ['buildings', ['矿井', 'Ore Mine'], ['出矿', 'Extraction']],
    oilderrickloop: ['buildings', ['油井', 'Oil Derrick'], WORKING], cloningvatscreate: ['buildings', 'NACLON', ['复制完成', 'Clone Ready']], psychicsensordetects: ['buildings', 'NAPSIS', ['发现攻击', 'Detects an Attack']],
    psychicamplifierloop: ['buildings', 'NAPSYA', WORKING], spyuplinkon: ['buildings', 'GASPST', ['上线', 'Online']], spyuplinkoff: ['buildings', 'GASPST', ['下线', 'Offline']],
    ironcurtainready: ['buildings', 'NAIRON', READY], ironcurtainreadyloop: ['buildings', 'NAIRON', WAITING], ironcurtainblast: ['buildings', 'NAIRON', ['启动', 'Fires']],
    ironcurtaindeflect: ['buildings', 'NAIRON', ['弹开炮弹', 'Deflects a Shot']], ironcurtainoff: ['buildings', 'NAIRON', ['失效', 'Wears Off']],
    chronosphereopen: ['buildings', 'GACSPH', ['打开', 'Opens']], chronospherereadyloop: ['buildings', 'GACSPH', WAITING], chronosphereselect: ['buildings', 'GACSPH', ['选定目标', 'Target Chosen']],
    chronospheremove: ['buildings', 'GACSPH', ['传送', 'Teleports']], weathercontrolready: ['buildings', 'GAWETH', READY], weathercontrolreadyloop: ['buildings', 'GAWETH', WAITING],
    weatherintro: ['nature', 'GAWETH', ['风暴来临', 'The Storm Comes']], weatherstrike: ['nature', 'GAWETH', ['闪电', 'Lightning']],
    nuclearsiloready: ['buildings', 'NAMISL', READY], nukelaunch: ['weapons', 'NAMISL', ['发射', 'Launch']], nukeintro: ['weapons', 'NAMISL', ['来袭', 'Incoming']], nukesiren: ['interface', ALARMS, ['核弹警报', 'Nuclear Alarm']],
    // Surroundings
    _amb_birdsmorning: ['nature', BIRDS, ['清晨', 'Morning']], _amb_birdspark: ['nature', BIRDS, ['公园', 'Park']], _amb_birdstemperate1: ['nature', BIRDS, ['树林', 'Woods']],
    _amb_birdstemperate2: ['nature', BIRDS, ['林间空地', 'Clearing']], _amb_birdsjungle1: ['nature', BIRDS, ['丛林', 'Jungle']], _amb_birdsjungle2: ['nature', BIRDS, ['丛林深处', 'Deep Jungle']],
    _amb_birdsharbor: ['nature', BIRDS, ['港口海鸥', 'Harbor Gulls']], _amb_birdsbeach: ['nature', BIRDS, ['海滩海鸥', 'Beach Gulls']], _amb_birdsnightowl: ['nature', BIRDS, ['夜晚猫头鹰', 'Owl at Night']],
    _amb_cricketchirps: ['nature', CRICKETS, ['几声', 'A Few']], _amb_cricketbed: ['nature', CRICKETS, ['一片', 'Many']],
    _amb_windplains: ['nature', WIND, ['平原风', 'Plains']], _amb_windcold: ['nature', WIND, ['寒风', 'Cold Wind']],
    _amb_oceanlight: ['nature', WAVES, ['轻浪', 'Light Sea']], _amb_oceanheavy: ['nature', WAVES, ['大浪', 'Heavy Sea']], _amb_waveslake: ['nature', WAVES, ['湖水', 'Lake']],
    _amb_river: ['nature', FALLING_WATER, ['河流', 'River']], waterfallloop: ['nature', FALLING_WATER, ['瀑布', 'Waterfall']], fountainloop: ['nature', FALLING_WATER, ['喷泉', 'Fountain']],
    _amb_urbanmurmur1: ['nature', CITY, ['街区嘈杂', 'Busy Streets']], _amb_urbanmurmur2: ['nature', CITY, ['远处街区', 'Distant Streets']], _amb_traffic: ['nature', CITY, ['车流', 'Traffic']],
    // Interface
    menuclick: ['interface', MENUS, ['点击', 'Click']], menutab: ['interface', MENUS, ['切换标签', 'Tab']], menubuild: ['interface', MENUS, ['建造图标', 'Build Icon']],
    menuacbopen: ['interface', MENUS, ['打开列表', 'List Opens']], menuacbclose: ['interface', MENUS, ['关闭列表', 'List Closes']], menuslidein: ['interface', MENUS, ['面板滑入', 'Panel Slides In']],
    menuslideout: ['interface', MENUS, ['面板滑出', 'Panel Slides Out']], menuscold: ['interface', MENUS, ['无法执行', 'Not Possible']], commandbar: ['interface', MENUS, ['命令按键', 'Command Key']],
    radaron: ['interface', RADAR, ['开启', 'On']], radaroff: ['interface', RADAR, ['关闭', 'Off']], movieon: ['interface', RADAR, ['画面打开', 'Picture On']], movieoff: ['interface', RADAR, ['画面关闭', 'Picture Off']],
    creditup: ['interface', CREDITS, ['增加', 'Going Up']], creditdown: ['interface', CREDITS, ['减少', 'Going Down']],
    upgradeveteran: ['interface', PROMOTIONS, ['晋升老兵', 'Veteran']], upgradeelite: ['interface', PROMOTIONS, ['晋升精英', 'Elite']],
    baseunderattacksiren: ['interface', ALARMS, ['基地遭到攻击', 'Base Under Attack']], warningalarm: ['interface', ALARMS, ['警告', 'Warning']], airraidsiren: ['interface', ALARMS, ['防空警报', 'Air Raid']],
    beaconplaced: ['interface', PLANNING, ['放置信标', 'Beacon Placed']], planningmodestart: ['interface', PLANNING, ['开始', 'Start']], planningmodeadd: ['interface', PLANNING, ['添加路点', 'Point Added']],
    planningmodeend: ['interface', PLANNING, ['结束', 'End']], scoreemblemsoundloop: ['interface', SCORE, ['徽章转动', 'Emblem Turns']], bonus: ['interface', SCORE, ['奖励', 'Bonus']],
    textbleep: ['interface', BRIEFING, ['文字出现', 'Text Appears']], cameraswitch: ['interface', BRIEFING, ['切换镜头', 'Camera Switch']],
    newgame: ['interface', ROOM, ['新房间', 'New Game']], gameclosed: ['interface', ROOM, ['房间关闭', 'Game Closed']], messagetext: ['interface', ROOM, ['聊天消息', 'Chat Message']],
    healcrate: ['interface', CRATES, ['维修', 'Repairs']], cratemoney: ['interface', CRATES, ['资金', 'Money']], cratearmor: ['interface', CRATES, ['装甲', 'Armor']], cratefirepower: ['interface', CRATES, ['火力', 'Firepower']],
    cratespeed: ['interface', CRATES, ['速度', 'Speed']], cratereveal: ['interface', CRATES, ['揭开地图', 'Reveals the Map']], cratefreeunit: ['interface', CRATES, ['免费单位', 'Free Unit']],
    cratepromoted: ['interface', CRATES, ['晋升', 'Promotion']],
    ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`test${i + 1}`, ['interface', ['测试音', 'Test Tones'], [`第 ${i + 1} 个`, `Tone ${i + 1}`]] as const])),
};
/** Files that sound.ini does not know. */
export const LOOSE: readonly (readonly [prefix: string, spec: string])[] = [
    ['ichratta', 'ChronoLegionAttack'], ['ichrat', 'ChronoLegionAttackCommand'], ['ichrse', 'ChronoLegionSelect'], ['ichrfe', 'ChronoLegionFear'],
    ['irtrse', 'RadTrooperSelect'], ['irtrmo', 'RadTrooperMove'],
];
