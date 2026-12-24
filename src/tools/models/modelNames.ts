/** Groups of the list, by the packs that belong to them. */
export const GROUPS: readonly { title: string; packs: readonly string[]; pick?: RegExp }[] = [
    { title: '苏军战车', packs: ['tanks-soviet'] },
    { title: '盟军战车', packs: ['tanks-allied'] },
    { title: '飞机', packs: ['air'] },
    { title: '舰船', packs: ['navy'] },
    { title: '盟军建筑', packs: ['allied'], pick: /^(?!GAWALL_|GASAND_)/ },
    { title: '苏军建筑', packs: ['soviet'], pick: /^(?!SCAFFOLD)/ },
    { title: '士兵和平民', packs: ['people'] },
    { title: '动物', packs: ['animals'], pick: /^(?!BLOOD)/ },
    { title: '树木和植物', packs: ['nature'], pick: /^(?!CLIFF|SHORE|.*ROCK)/ },
    { title: '岩石和悬崖', packs: ['nature'], pick: /^(CLIFF|SHORE|.*ROCK)/ },
    { title: '矿石和宝石', packs: ['ore'] },
    { title: '民用车辆', packs: ['cars'] },
    { title: '科技建筑和地标', packs: ['town-tech', 'town-monuments', 'town-washington'] },
    { title: '城市建筑', packs: ['town-city', 'town-states', 'town-south', 'town-newyork', 'town-newyork-2', 'town-mexico'] },
    { title: '巴黎和莫斯科', packs: ['town-paris', 'town-paris-2', 'town-moscow'] },
    { title: '乡村和房屋', packs: ['town', 'town-houses', 'town-blocks', 'town-blocks-2', 'town-offices', 'town-offices-2'] },
    { title: '街道设施', packs: ['town-street'] },
    { title: '导弹、炮弹和碎片', packs: ['shots'] },
    { title: '桥梁', packs: ['bridges'] },
    { title: '围墙和栅栏', packs: ['walls', 'allied'], pick: /_15$|_5$|^FENCE/ },
    { title: '弹坑和痕迹', packs: ['props'] },
];
const NAMES: Record<string, string> = {
    HTNK: '犀牛坦克', MTNK: '天启坦克', LTNK: '狂风坦克', YTNK: '盖特坦克', TTNK: '磁能坦克', TELE: '磁电坦克', MIND: '精神控制车', CAOS: '神经突击车',
    HTK: '防空履带车', V3: 'V3 火箭发射车', V3WO: 'V3（火箭已发射）', TRUCKA: '军用卡车', HARV: '武装采矿车', HORV: '武装采矿车（卸矿）', SMCV: '苏军基地车',
    SMIN: '奴隶矿车', YAREFN: '奴隶矿场', DRON: '恐怖机器人', SONICTURRET: '声波炮塔', '4TNKTURRET': '双管炮塔', DMOTOR: '爆破卡车',
    GTNK: '灰熊坦克', SREF: '光棱坦克', RTNK: '幻影坦克', TNKD: '坦克杀手', HWTZ: '榴弹炮', ROBO: '遥控坦克', BFRT: '战斗要塞', FV: '多功能步兵车',
    CMIN: '超时空采矿车', CMON: '超时空采矿车（卸矿）', MCV: '盟军基地车',
    FALC: '入侵者战机', BEAG: '黑鹰战机', HORNET: '大黄蜂战机', ASW: '鱼鹰反潜机', ZEP: '基洛夫空艇', SHAD: '夜鹰直升机', HIND: '雌鹿直升机', SCHP: '武装直升机',
    SCHD: '武装直升机（部署）', PDPLANE: '伞兵运输机', CARGOPLANE: '大型运输机', SPYP: '间谍侦察机', BPLN: '米格战机', DISK: '镭射幽浮',
    DEST: '驱逐舰', AEGIS: '神盾巡洋舰', CARRIER: '航空母舰', DRED: '无畏级战舰', VLAD: '弗拉基米尔指挥舰', SUB: '台风级潜艇', BSUB: '雷鸣潜艇', HYD: '海蝎',
    LCRF: '两栖运输艇', TRS: '苏军运输艇', YHVR: '尤里运输艇', CDEST: '海岸警卫艇', CRUISE: '游轮', TUG: '拖船',
    GACNST: '建造厂', GAPOWR: '发电厂', GAPILE: '兵营', GAREFN: '矿石精炼厂', GAWEAP: '战车工厂', GAOREP: '矿石精炼器', GADEPT: '维修厂', GAAIRC: '空军指挥部',
    GARADR: '雷达站', GAYARD: '船厂', GATECH: '作战实验室', GASPST: '间谍卫星', GAROBO: '遥控中心', GAWETH: '天气控制器', GACSPH: '超时空传送仪', GAPILL: '机枪碉堡',
    GAPRIS: '光棱塔', NASAM: '爱国者飞弹', GTGCAN: '巨炮', GAGAP: '裂缝产生器', GALITE: '照明灯', GAGATE_A: '闸门',
    NACNST: '建造厂', NAPOWR: '磁能反应炉', NANRCT: '核子反应堆', NAREFN: '矿石精炼厂', NAWEAP: '战车工厂', NADEPT: '维修厂', NAHAND: '兵营', NARADR: '雷达塔',
    NAYARD: '船厂', NATECH: '作战实验室', NACLON: '复制中心', NAPSIS: '心灵探测器', NAPSYB: '心灵信标', NAPSYA: '心灵控制增幅器', NAINDP: '工业工厂',
    NAIRON: '铁幕装置', NAMISL: '核弹发射井', NATSLA: '磁暴线圈', NALASR: '哨戒炮', NAFLAK: '防空炮', NABNKR: '战斗碉堡', NAGATE_A: '闸门', NAGATE_B: '闸门（另一方向）',
    GI: '美国大兵', SEAL: '海豹部队', SEALA: '海豹部队（另一款）', CLEG: '超时空军团兵', CCOMAND: '超时空突击队', SSRV: '特工', SKELETON: '骷髅', CHARRED: '焦尸', CONS: '动员兵',
    BORIS: '鲍里斯', FLAKT: '防空步兵', GGI: '重装大兵', SHK: '磁爆步兵', BRUTE: '狂兽人', ENGINEER: '工程师', SLAV: '奴工', ROCK: '火箭飞行兵', LUNR: '登月飞行兵',
    SNIPE: '狙击手', VIRUS: '病毒狙击手', TANY: '谭雅', SPY: '间谍', VLADIMIR: '弗拉基米尔', PENTGEN: '将军', YURI: '尤里', YURIPR: '尤里 X', PTROOP: '心灵突击队',
    INIT: '尤里新兵', IVAN: '疯狂伊文', CIVAN: '超时空伊文', TRST: '恐怖分子', DESO: '辐射工兵', PRES: '总统', HANDLER: '驯兽师', PARACH: '降落伞',
    CIVA: '平民 1', CIVB: '平民 2', CIVC: '平民 3', CIV1: '平民 4', CIV2: '平民 5', CIV3: '平民 6', CIVBF: '海滩游客 1', CIVSF: '雪地居民 1', CIVBTM: '海滩游客 2',
    CIVSTM: '雪地居民 2', CIVBFM: '海滩游客 3', CIVSFM: '雪地居民 3', CIVBBP: '海滩游客 4',
    DOG: '警犬', ADOG: '盟军警犬', COW: '奶牛', CAML: '骆驼', ALL: '鳄鱼', POLARB: '北极熊', JOSH: '猴子', DLPH: '海豚', SQD: '巨型乌贼', GULL: '海鸥', CROW: '乌鸦',
    PIGEON: '鸽子', EAGLE: '老鹰',
    CAR: '轿车', TAXI: '出租车', YCAB: '黄色出租车', BCAB: '黑色出租车', COP: '警车', EUROC: '欧洲小车', LIMO: '加长轿车', STANG: '跑车', SUVB: '越野车（黑）', SUVW: '越野车（白）',
    PICK: '皮卡', PTRUCK: '小货车', JEEP: '吉普车', BUS: '巴士', DDBX: '双层巴士', WINI: '房车', TRUCKB: '卡车', PROPA: '宣传车', AMBU: '救护车', FTRK: '消防车',
    TRACTOR: '拖拉机', CONA: '挖掘机',
    CAOILD: '油井', CAHOSP: '医院', CATECH01: '科技中心', CAAIRP: '科技机场', CAOUTP: '科技前哨站', CALAB: '秘密实验室', CAARMR: '科技机械店', CABHUT: '桥梁维修小屋',
    CAWASH01: '白宫', CAWASH13: '华盛顿建筑 13', CAPARS01: '埃菲尔铁塔', V3ROCKET: 'V3 火箭', DMISL: '无畏级导弹', NKMSLUP: '核弹（上升）', NKMSLDN: '核弹（下落）',
    TORPEDO: '鱼雷', PARACHUTE: '降落伞', CRATE: '补给箱', WCRATE: '水上补给箱',
};
const PLACES: readonly [RegExp, string][] = [
    [/^CAWA?SH(\d+)/, '华盛顿建筑'], [/^CAN[EW]*Y(\d+)/, '纽约建筑'], [/^CAPA?RS(\d+)/, '巴黎建筑'], [/^CARUS(\w+)/, '莫斯科建筑'], [/^CAMEX(\d+)/, '墨西哥建筑'],
    [/^CAMIAM(\d+)/, '迈阿密建筑'], [/^CATEXS(\d+)/, '得州建筑'], [/^CACHIG(\d+)/, '芝加哥建筑'], [/^CASTL(\w+)/, '圣路易斯建筑'], [/^CAHSE(\d+)/, '民房'], [/^CAFA?RM?(\w+)/, '农场'],
    [/^HOUSE_(\w+)_1$/, '住宅'], [/^HOUSE_(\w+)_2$/, '公寓'], [/^HOUSE_(\w+)_3$/, '办公楼'], [/^TREE(\d+)/, '树'], [/^CHERRY_(\d+)/, '樱花树'], [/^OAK_(\d+)/, '橡树'], [/^MAPLE_(\d+)/, '枫树'],
    [/^FIR_(\d+)/, '冷杉'], [/^PINE_(\d+)/, '松树'], [/^POPLAR_(\d+)/, '白杨'], [/^CYPRESS_(\d+)/, '柏树'], [/^BIRCH_(\d+)/, '白桦'], [/^WILLOW_(\d+)/, '柳树'], [/^PALM_(\d+)/, '棕榈树'],
    [/^CACTUS_(\d+)/, '仙人掌'], [/^BARE_(\d+)/, '枯树'], [/^BURNT_(\d+)/, '烧焦的树'], [/^BUSH_(\w+)/, '灌木'], [/^GRASS_(\d+)/, '高草'], [/^REED_(\d+)/, '芦苇'], [/^FERN_(\d+)/, '蕨类'],
    [/^LILY_(\d+)/, '睡莲'], [/^FLOWERS_(\d+)/, '野花'], [/^BED_(\d+)/, '花坛'], [/^STUMP_(\w+)/, '树桩'], [/^LOGS?_(\w+)/, '原木'], [/^HEDGE_(\d+)/, '树篱'], [/^.?ROCK_?(\d+)/, '岩石'],
    [/^CLIFF_(\d+)/, '悬崖'], [/^SHORE_(\d+)/, '岸石'], [/^TIBTRE(\d+)/, '矿柱'], [/^TIB(\w+)/, '金矿'], [/^GEM(\d+)/, '宝石'], [/^CRATER(\d+)/, '弹坑'],
];
export function nameOf(id: string): string {
    if (NAMES[id]) {
        return NAMES[id];
    }
    for (const [pattern, name] of PLACES) {
        const match = pattern.exec(id);
        if (match) {
            return `${name} ${match[1].replace(/^0+/, '')}`;
        }
    }
    return id;
}
export const STATE_NAMES: Record<string, string> = {
    '': '完好', damaged: '受损', ruin: '废墟', occupied: '有驻军', wreck: '残骸', wet: '积水', deployed: '已部署', start: '开头', end: '结尾',
};
export const CLIP_NAMES: Record<string, string> = {
    Ready: '站立', Walk: '走路', Guard: '警戒', Panic: '奔跑', Idle1: '休息 1', Idle2: '休息 2', Die1: '阵亡 1', Die1_2: '阵亡 1b', Die1_3: '阵亡 1c', Die2: '阵亡 2', Die2_2: '阵亡 2b', Die3: '烧死', Die4: '电死', Die5: '辐射死亡',
    FireUp: '射击', Cheer: '欢呼', Prone: '趴下', Down: '卧倒', Up: '起身', Crawl: '匍匐', FireProne: '卧姿射击', Paradrop: '跳伞', Deploy: '部署', Deployed: '部署中',
    DeployedFire: '部署射击', DeployedIdle: '部署休息', Undeploy: '收起', WetDie1: '水中阵亡 1', WetDie2: '水中阵亡 2', Fly: '飞行', Hover: '悬停', Swim: '游泳', Tread: '踩水',
    WetAttack: '水中攻击', WetIdle1: '水中休息 1', WetIdle2: '水中休息 2', FireFly: '空中射击', Tumble: '翻滚坠落', AirDeathStart: '空中阵亡', AirDeathFalling: '坠落', AirDeathFinish: '落地', Jump: '跳跃',
};
