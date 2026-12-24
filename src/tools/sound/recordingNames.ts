import type { Name } from '@/tools/models/modelNames';
import type { SoundGroup } from './soundNames';
/** Recordings of the same thing, by their names in the tables of the sound packer. */
interface Family {
    group: SoundGroup;
    owner: Name;
    uses: Record<string, Name>;
}
const NEAR: Name = ['近处', 'Near'], MIDDLE: Name = ['中距离', 'Medium Distance'], FAR: Name = ['远处', 'Far Away'];
const EARTH: Name = ['泥土地', 'On Earth'], ROAD: Name = ['路面', 'On the Road'], SNOW: Name = ['雪地', 'In Snow'], MUD: Name = ['泥泞', 'In Mud'], WATER: Name = ['水里', 'Through Water'];
/** All recordings that the match and the menu add to the sounds of the game. */
export const FAMILIES: readonly Family[] = [
    { group: 'nature', owner: ['雨', 'Rain'], uses: { rainSoft: ['小雨', 'Light Rain'], rainSteady: ['中雨', 'Steady Rain'], rainStorm: ['暴雨', 'Downpour'], rainPuddles: ['打在水洼上', 'On Puddles'], rainRoof: ['打在屋顶上', 'On Roofs'], dripping: ['雨后滴水', 'Dripping After the Rain'], iceRain: ['冻雨', 'Freezing Rain'] } },
    { group: 'nature', owner: ['雷', 'Thunder'], uses: { thunderNear: NEAR, thunderMid: MIDDLE, thunderFar: FAR } },
    {
        group: 'nature', owner: ['风', 'Wind'],
        uses: {
            windSoft: ['微风', 'Breeze'], windStrong: ['大风', 'Strong Wind'], windGale: ['狂风', 'Gale'], windHowl: ['风声呼啸', 'Howling Wind'], windTrees: ['吹过树林', 'In the Trees'], windWires: ['吹过电线', 'In the Wires'],
            windSnow: ['风雪', 'Wind and Snow'], sandStorm: ['沙尘暴', 'Sandstorm'], gustSoft: ['轻阵风', 'Soft Gust'], gustStrong: ['强阵风', 'Strong Gust'], gustGale: ['狂风阵风', 'Gale Gust'],
        },
    },
    { group: 'nature', owner: ['大风中的物件', 'Things in the Gale'], uses: { clothFlap: ['布匹拍打', 'Flapping Cloth'], sheetRattle: ['铁皮抖动', 'Rattling Sheet Metal'], shutterBang: ['百叶窗撞击', 'Banging Shutter'], tinTick: ['铁皮轻响', 'Ticking Tin'], leafSwirl: ['落叶翻飞', 'Swirling Leaves'] } },
    { group: 'nature', owner: ['龙卷风', 'Tornado'], uses: { whirlFar: FAR, whirlRoar: ['咆哮', 'Roar'], whirlDebris: ['卷起的碎片', 'Whirling Debris'] } },
    {
        group: 'nature', owner: ['冰雹', 'Hail'],
        uses: {
            hailThin: ['稀疏', 'Light'], hailDense: ['密集', 'Heavy'], hailRoad: ['落在路面', 'On the Road'], hailRoof: ['落在屋顶', 'On Roofs'], hailWater: ['落在水面', 'On Water'], hailOnArmour: ['打中装甲', 'Hits Armor'],
            hailOnSheet: ['打中铁皮', 'Hits Sheet Metal'], hailOnGlass: ['打中玻璃', 'Hits Glass'], hailOnStone: ['打中石头', 'Hits Stone'], hailOnGrass: ['打中草地', 'Hits Grass'], hailOnWater: ['落入水中', 'Falls into Water'],
        },
    },
    { group: 'nature', owner: ['冰和霜', 'Ice and Frost'], uses: { iceCrack: ['冰面开裂', 'Ice Cracks'], iceGroan: ['冰层低鸣', 'Ice Groans'], icicleSnap: ['冰柱折断', 'Icicle Snaps'], icicleShatter: ['冰柱摔碎', 'Icicle Shatters'], frostCrack: ['霜冻爆裂', 'Frost Cracks'] } },
    { group: 'nature', owner: ['雪、沙和热浪', 'Snow, Sand and Heat'], uses: { snowDrift: ['吹雪', 'Drifting Snow'], snowSlide: ['积雪滑落', 'Snow Slides Off'], snowPuff: ['雪花扬起', 'Puff of Snow'], coldNight: ['寒夜', 'Cold Night'], sandPuff: ['沙土扬起', 'Puff of Sand'], heatAir: ['热浪', 'Hot Air'] } },
    { group: 'nature', owner: ['鸟和昆虫', 'Birds and Insects'], uses: { birdsDay: ['白天的鸟', 'Birds by Day'], birdsRain: ['雨中的鸟', 'Birds in the Rain'], crickets: ['夜晚虫鸣', 'Crickets at Night'], frogs: ['蛙鸣', 'Frogs'], crow: ['乌鸦', 'Crow'], crowsFlee: ['乌鸦惊飞', 'Crows Take Off'] } },
    {
        group: 'nature', owner: ['水面', 'Water'],
        uses: {
            river: ['河流', 'River'], shore: ['海岸', 'Shore'], openSea: ['开阔海面', 'Open Sea'], deepWaves: ['深海大浪', 'Deep Sea Waves'], drip: ['水滴', 'Drop'], plop: ['落水', 'Plop'], bubbles: ['气泡', 'Bubbles'],
            splashSmall: ['小水花', 'Small Splash'], splashBig: ['大水花', 'Big Splash'], splashHuge: ['巨大水柱', 'Huge Splash'],
        },
    },
    { group: 'nature', owner: ['火', 'Fire'], uses: { ignite: ['点燃', 'Catches Fire'], fireSmall: ['小火', 'Small Fire'], fireBig: ['大火', 'Large Fire'], fireTrees: ['树林着火', 'Burning Trees'], ember: ['火星', 'Embers'], hiss: ['被雨浇灭', 'Put Out by Rain'], hotDrop: ['雨滴落在热铁上', 'Drops on Hot Metal'] } },
    { group: 'nature', owner: ['树木', 'Trees'], uses: { treeCreak: ['树干吱呀', 'Creaking Trunk'], treeCrack: ['树干断裂', 'Trunk Cracks'], treeFall: ['大树倒下', 'Tree Falls'], boughBreak: ['大树枝折断', 'Bough Breaks'], branch: ['小树枝折断', 'Branch Snaps'], leaves: ['树叶沙沙', 'Rustling Leaves'] } },
    {
        group: 'nature', owner: ['士兵脚步', 'Footsteps of Soldiers'],
        uses: {
            stepEarth: ['泥土', 'Earth'], stepGrass: ['草地', 'Grass'], stepSand: ['沙地', 'Sand'], stepPaved: ['路面', 'Pavement'], stepRock: ['岩石', 'Rock'], stepWood: ['木板', 'Planks'], stepMetal: ['金属', 'Metal'],
            stepMud: ['烂泥', 'Mud'], stepPuddle: ['水洼', 'Puddle'], stepWater: ['浅水', 'Shallow Water'], stepSnow: ['雪地', 'Snow'], stepSlush: ['雪泥', 'Slush'], stepFrost: ['霜地', 'Frost'], iceStep: ['冰面', 'Ice'], stepBlood: ['血泊', 'Blood'],
        },
    },
    { group: 'nature', owner: ['动物脚步', 'Footsteps of Animals'], uses: { pawSoft: ['软地', 'Soft Ground'], pawHard: ['硬地', 'Hard Ground'], pawMud: ['烂泥', 'Mud'], pawWater: ['水里', 'Water'], pawSnow: ['雪地', 'Snow'] } },
    { group: 'vehicles', owner: ['履带', 'Tracks'], uses: { tracksEarth: EARTH, tracksPaved: ROAD, tracksSnow: SNOW, tracksMud: MUD, tracksWater: WATER, splashTrack: ['冲过水洼', 'Through a Puddle'], trackSqueal: ['履带尖啸', 'Squeal'] } },
    {
        group: 'vehicles', owner: ['车轮', 'Wheels'],
        uses: { wheelsEarth: EARTH, wheelsPaved: ROAD, wheelsWet: ['湿路面', 'On a Wet Road'], wheelsSnow: SNOW, rollIce: ['冰面', 'On Ice'], wheelsMud: MUD, wheelsWater: WATER, splashWheel: ['冲过水洼', 'Through a Puddle'], squelch: ['陷进烂泥', 'Sinks into the Mud'] },
    },
    { group: 'vehicles', owner: ['机器人脚步', 'Footsteps of Robots'], uses: { mechHard: ['硬地', 'Hard Ground'], mechSoft: ['软地', 'Soft Ground'], mechWater: ['水里', 'Water'], mechSnow: ['雪地', 'Snow'] } },
    { group: 'vehicles', owner: ['气垫船和船身', 'Hovercraft and Hulls'], uses: { hoverWater: ['气垫船在水面', 'Hovercraft on Water'], hoverGround: ['气垫船在陆地', 'Hovercraft on Land'], hullWater: ['船身破浪', 'Hull in the Waves'] } },
    {
        group: 'vehicles', owner: ['主菜单的机器', 'Machines of the Main Menu'],
        uses: {
            tankIdles: ['坦克怠速', 'Tank Idles'], tankDrives: ['坦克行驶', 'Tank Drives'], tankDrivesToo: ['另一辆坦克', 'Another Tank'], truckDrives: ['卡车行驶', 'Truck Drives'], gunship: ['直升机', 'Helicopter'], gunshipFalls: ['直升机坠落', 'Helicopter Falls'],
            propellers: ['螺旋桨飞机', 'Propeller Plane'], jet: ['喷气机飞过', 'Jet Passes'], airship: ['飞艇', 'Airship'], searchlight: ['探照灯', 'Searchlight'],
        },
    },
    { group: 'weapons', owner: ['弹壳和装填', 'Cartridges and Loading'], uses: { magazineClick: ['换弹匣', 'Magazine Change'], breechClack: ['炮闩闭合', 'Breech Closes'], brassOnStone: ['弹壳落在石头上', 'Cartridge on Stone'], brassOnSoil: ['弹壳落在泥土上', 'Cartridge on Soil'] } },
    {
        group: 'weapons', owner: ['主菜单的武器', 'Weapons of the Main Menu'],
        uses: {
            rifle: ['步枪', 'Rifle'], rifleFar: ['远处步枪', 'Distant Rifle'], machineGun: ['机枪', 'Machine Gun'], tankGunNear: ['坦克炮（近）', 'Tank Gun (Near)'], tankGunMid: ['坦克炮（中）', 'Tank Gun (Farther Off)'], howitzerNear: ['榴弹炮', 'Howitzer'],
            gunFar: ['远处炮声', 'Distant Guns'], flakGun: ['高射炮', 'Flak Gun'], rocket: ['火箭', 'Rocket'], rocketSalvo: ['火箭齐射', 'Rocket Salvo'], coilCharge: ['磁暴线圈充能', 'Tesla Coil Charges'], coilStrike: ['磁暴线圈放电', 'Tesla Coil Strikes'],
            beamCharge: ['光棱塔充能', 'Prism Tower Charges'], beamStrike: ['光棱塔射击', 'Prism Tower Fires'], incoming: ['炮弹来袭', 'Incoming Shell'], ricochet: ['跳弹', 'Ricochet'],
        },
    },
    { group: 'blasts', owner: ['倒塌', 'Collapse'], uses: { rumble: ['建筑倒塌', 'Building'], rumbleHuge: ['大楼倒塌', 'Large Building'], gravelSpill: ['碎石滚落', 'Spilling Gravel'] } },
    {
        group: 'blasts', owner: ['碎片落地', 'Falling Debris'],
        uses: {
            stoneSmall: ['小石块', 'Small Stones'], stoneBig: ['大石块', 'Large Stones'], metalPlate: ['钢板', 'Steel Plate'], metalPipe: ['钢管', 'Steel Pipe'], metalHeavy: ['沉重的金属', 'Heavy Metal'], metalSoft: ['金属落在软地', 'Metal on Soft Ground'],
            woodPlank: ['木板', 'Plank'], woodBreak: ['木头断裂', 'Breaking Wood'], glassShards: ['玻璃碎片', 'Glass Shards'], glassWindow: ['窗户破碎', 'Breaking Window'], flesh: ['血肉', 'Flesh'],
        },
    },
    { group: 'blasts', owner: ['碰到残骸', 'Bumping into Debris'], uses: { kickStone: ['踢到石块', 'Kicked Stone'], kickMetal: ['踢到金属', 'Kicked Metal'], kickWood: ['踢到木头', 'Kicked Wood'], scrapeStone: ['刮过石块', 'Scraping Stone'], scrapeMetal: ['刮过金属', 'Scraping Metal'] } },
    {
        group: 'blasts', owner: ['主菜单的爆炸', 'Explosions of the Main Menu'],
        uses: {
            blastNear: ['大爆炸（近）', 'Large (Near)'], blastMid: ['大爆炸（中）', 'Large (Farther Off)'], blastFar: ['大爆炸（远）', 'Large (Far Away)'], burstNear: ['小爆炸（近）', 'Small (Near)'], burstMid: ['小爆炸（中）', 'Small (Farther Off)'],
            flakBurst: ['高射炮弹炸开', 'Flak Burst'], wreckNear: ['战车殉爆', 'Vehicle Blows Up'], rubble: ['瓦砾散落', 'Falling Rubble'], front: ['远方前线', 'Distant Front'],
        },
    },
    {
        group: 'interface', owner: ['菜单和面板', 'Menus and Panels'],
        uses: {
            hover: ['鼠标经过', 'Pointer Passes'], press: ['按下按键', 'Key Pressed'], switch: ['拨动开关', 'Switch'], select: ['选中', 'Choice'], open: ['打开', 'Opens'], close: ['关闭', 'Closes'], slideIn: ['面板滑入', 'Panel Slides In'],
            slideOut: ['面板滑出', 'Panel Slides Out'], sweep: ['扫过', 'Sweep'], denied: ['无法执行', 'Not Possible'],
        },
    },
];
