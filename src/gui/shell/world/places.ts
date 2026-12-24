import type { Place } from './geo';
type Spot = readonly [lon: number, lat: number];
/** What the list of maps knows about a map. */
export interface ListedMap {
    readonly fileName: string;
    /** Its name as a key of the texts, or in plain words after `NOSTR:`. */
    readonly uiName?: string;
}
/** Maps of the original, by the beginning of their file name. */
const ORIGINALS: Readonly<Record<string, Spot>> = {
    mp01: [-149.4, -17.6], // South Pacific
    mp02: [14.4, 35.9], // Isle of War: Malta
    mp03: [-93.6, 41.8], // Anytown, Amerika: Iowa
    mp04: [173, -41], // Twin islands: New Zealand
    mp05: [-98.2, 38.6], // Heartland: Kansas
    mp06: [-81.7, 41.5], // Urban Rush: Cleveland
    mp07: [14.4, 52.2], // Hammer and Sickle: on the Oder
    mp08: [-86.4, 44.1], // Little Big Lake: Lake Michigan
    mp09: [25.4, 37.2], // Island War: the Aegean
    mp10: [-18.4, 65.2], // Depth Charge: Iceland
    mp11: [22.5, 38.8], // Pinch Point: Thermopylae
    mp12: [-109, 58.9], // Lake Blitzen: Lake Athabasca
    mp13: [-109.6, 47], // Montana DMZ
    mp14: [-73.6, 5.2], // El Dorado: Colombia
    mp15: [86.6, 49.8], // Snow Valley: Altai
    mp16: [58.2, 61], // Snowball's Chance: Ural
    mp17: [-118.9, 34.1], // Malibu Cliffs
    mp18: [19.2, 69.4], // Cold War: the north of Norway
    mp19: [-120, 36.8], // Golden State Freeway
    mp20: [35.6, -2.4], // Wild Animal Park: Serengeti
    mp21: [-149.6, 60.9], // Alaskan Oil Spill
    mp22: [26.6, 66.6], // Arctic Circle: Lapland
    mp23: [14.4, 52.2], // Hammer and Sickle
    mp24: [28, -26.2], // Bonanza: the mines of Johannesburg
    mp25: [-104.8, 38.7], // DEFCON 6: Cheyenne Mountain
    mp26: [-168.6, 65.6], // Bering Strait
    mp27: [106.8, 27.8], // A Path Beyond, in Chinese the Long March: Zunyi
    mp29: [-98.5, 29.4], // The Alamo
    mp30: [100, 62], // Siberian Wastes
    mp31: [24.7, 65], // May Day: Gulf of Bothnia
    mp32: [-47, 64.6], // Heck Freezes Over: Greenland
    mp33: [2.35, 48.86], // Paris Revisited
    mp34: [-77, 38.9], // DC Uprising
    tn01: [7, 50.9], // Tournaments: Cologne, Jonkoping and Seoul
    tn02: [14.2, 57.8],
    tn04: [127, 37.5],
};
/** The maps that came week by week, by their file name. */
const WEEKLY: Readonly<Record<string, Spot>> = {
    amazon01: [-62, -3.4],
    arena: [12.5, 41.9], // Rome
    barrel: [49.6, 40.4], // full of oil: Baku
    bayopigs: [-81.2, 22.2],
    bermuda: [-64.8, 32.3],
    break: [-1.1, 49.1], // Breakout: Normandy
    carville: [-91.1, 30.2], // Louisiana
    deadman: [-81.6, 37.3], // Deadman's Ridge: Appalachians
    death: [30.1, 51.3], // a dangerous place: Chernobyl
    disaster: [105.8, -6.3], // Edge of Disaster: at the Krakatoa
    dustbowl: [-101.5, 36.7], // Oklahoma
    eb1: [16.4, 48.2], // Besieged Capital: Vienna
    eb2: [-80.9, 25.9], // Cesspool: Everglades
    eb3: [39.7, 54.6], // Soviet Heartland: Ryazan
    eb4: [-86.8, 36.2], // Country Swing: Nashville
    eb5: [-119.8, 46.1], // Horse Heaven Hills
    goldst: [-74, 40.7], // Gold Street: New York
    grinder: [5.4, 49.2], // Meat grinder: Verdun
    hailmary: [-8.7, 39.6], // Hail Mary: Fatima
    hills: [-103.6, 43.9], // Black Hills
    invasion: [-77.4, 34.7], // on the coast of Carolina
    kaliforn: [-121.8, 36.6], // Monterey
    killer: [22.9, -19.3], // Okavango
    lostlake: [-121.8, 45.5], // Oregon
    newhghts: [-78.5, -0.3], // New Heights: Quito
    oceansid: [-117.3, 33.2], // Oceanside, California
    pacific: [-155.5, 19.8], // Pacific Heights: Hawaii
    potomac: [-77.8, 39.4], // Antietam
    powdrkeg: [18.4, 43.9], // the powder keg of Europe: Sarajevo
    rockets: [63.3, 45.9], // Baikonur
    roulette: [49.1, 55.8], // Russian Roulette: Kazan
    round: [-95.9, 41.3], // Roundhouse: the railways of Omaha
    seaofiso: [-12.3, -37.1], // Sea of Isolation: Tristan da Cunha
    shrapnel: [20.1, 49.2], // Shrapnel Mountain: Tatra
    tanyas: [-79, 35.1], // Tanya's training ground: Fort Bragg
    tower: [30.3, 59.9], // Tower of Power: Saint Petersburg
    tsunami: [141.8, 39.3], // the Sanriku coast
    valley: [96.5, 22.9], // Valley of Gems: Mogok
    xmas: [27, 68.9], // Merry Trail: Inari
    yuriplot: [25.4, 45.5], // Transylvania
};
const byFile = new Map([...Object.entries(ORIGINALS), ...Object.entries(WEEKLY)]);
/** For all others the name has to say it. The first that fits counts, so the more exact ones come first. */
const NAMES: readonly (readonly [words: RegExp, lon: number, lat: number])[] = [
    // Known maps that others have made
    [/caverns/, 104, 60], [/egypt|埃及/, 31, 27.5], [/tutankham|图坦卡蒙/, 32.6, 25.7], [/great wall|长城/, 116, 40.4],
    [/yellowstone|黄石/, -110.5, 44.6], [/tubac/, -111, 31.6], [/pioneer peak/, -149, 61.5], [/bull run/, -77.5, 38.8], [/emerald lake/, -116.5, 51.4],
    [/red valley/, -109, 36.6], [/river rampage|大峡谷|grand canyon/, -112.4, 36.1], [/dune patrol/, 13, 24], [/dry heat/, -112, 33.4], [/desert island/, 53.9, 12.5],
    [/genie/, 44.4, 33.3], [/proving ground/, -114.3, 33], [/sink or swim/, 5.2, 52.4], [/yin ?yang|阴阳/, 111.1, 32.4], [/interstellar/, -80.8, 28.5],
    [/coldest/, 86.9, 28], [/downhill/, 9.8, 46.5], [/border war/, -106.4, 31.7], [/divide freezes/, -113.5, 53], [/divide|分水岭/, -112.5, 45.6],
    [/frozen fate/, -66, 62], [/snowdrop/, 45, 43], [/reservoir|水库/, 111, 30.8], [/lake island/, 126.1, 43.3], [/stormy weather/, -9.5, 53.3],
    [/little big lake/, -86.4, 44.1], [/hammer and sickle|正面冲突/, 14.4, 52.2], [/heck/, -47, 64.6], [/may ?day/, 24.7, 65], [/pinch point|紧要关头/, 22.5, 38.8],
    [/montana|蒙大拿/, -109.6, 47], [/malibu|马里布/, -118.9, 34.1], [/golden state|加州|california/, -120, 36.8], [/hail mary/, -8.7, 39.6], [/country swing/, -86.8, 36.2],
    [/dorado|黄金国/, -73.6, 5.2], [/offense/, 6.2, 49.6], [/studio|史都迪奥/, -118.4, 34.4], [/gettysburg|盖茨堡/, -77.2, 39.9], [/santa fe|圣大非/, -106, 35.7],
    [/three mile|三哩岛/, -76.8, 40.3], [/gold rush|淘金/, -121, 38.8], [/windy city|chicago|风城|芝加哥/, -87.8, 41.9], [/kiev|kyiv|基辅/, 30.5, 50.4], [/divided city|berlin|柏林|分裂的城市/, 13.4, 52.5],
    // Towns and seas
    [/gibraltar|直布罗陀/, -5.5, 36.2], [/\bdover|多佛|calais|加来/, 1.4, 51], [/normand|诺曼底|omaha/, -0.6, 49.2], [/ardenn|阿登/, 5.7, 50.1], [/ruhr|鲁尔/, 7.2, 51.5],
    [/black forest|黑森林/, 8.2, 48.3], [/hamburg|汉堡/, 9.9, 53.6], [/prague|布拉格/, 14.4, 50.1], [/warsaw|华沙|poland|波兰/, 21, 52.2], [/danube|多瑙/, 19, 47.5],
    [/\balps?\b|alpine|阿尔卑斯|switzerland|瑞士/, 8.6, 46.6], [/venice|威尼斯/, 12.4, 45.5], [/\brome\b|罗马|italy|意大利/, 12.5, 41.9], [/pyren|比利牛斯/, 0.8, 42.7], [/lisbon|里斯本|葡萄牙/, -9.1, 38.8],
    [/spain|西班牙|madrid|马德里/, -3.7, 40.4], [/\bireland|爱尔兰/, -7.6, 53.3], [/\bscot|苏格兰/, -4.4, 57.2], [/london|伦敦|england|英国/, -0.1, 51.5], [/norw|挪威|fjord|峡湾/, 6.8, 61.4],
    [/gotland|哥得兰/, 18.6, 57.5], [/finland|芬兰/, 26, 61], [/stockholm|sweden|瑞典/, 17.8, 59.4], [/leningrad|petersburg|列宁格勒|圣彼得堡/, 30.3, 59.9], [/murmansk|摩尔曼斯克/, 33.1, 68.9],
    [/moscow|莫斯科|kremlin|克里姆林/, 37.6, 55.7], [/stalingrad|volga|斯大林格勒|伏尔加/, 44.5, 48.7], [/kursk|库尔斯克/, 36.2, 51.7], [/odessa|敖德萨/, 30.7, 46.6], [/crimea|克里米亚|sevastopol/, 34.2, 45.2],
    [/caucas|高加索/, 44.6, 42.7], [/baku|巴库/, 49.6, 40.4], [/caspian|里海/, 52, 42], [/\burals?\b|乌拉尔/, 58.2, 61], [/istanbul|bosp|伊斯坦布尔|君士坦丁/, 29, 41.1],
    [/turk|anatol|土耳其|安纳托利亚/, 33, 39.2], [/\bcrete\b|克里特/, 24.9, 35.2], [/greece|aegean|希腊|爱琴海|olymp|奥林匹斯/, 22.4, 40], [/suez|苏伊士/, 32.4, 30.4], [/\bnile\b|尼罗/, 31, 30.6],
    [/alamein|阿拉曼/, 28.9, 30.6], [/libya|tripoli|利比亚|的黎波里/, 13.2, 32.6], [/sahara|撒哈拉/, 8, 25], [/casablanca|卡萨布兰卡|morocco|摩洛哥/, -7.5, 33.4], [/kilimanjaro|乞力马扎罗/, 37.2, -3.2],
    [/congo|刚果/, 18.5, -1.6], [/zambe|赞比西|victoria falls/, 26, -17.6], [/good hope|好望角|cape town/, 18.6, -33.8], [/madagascar|马达加斯加/, 46.6, -19.4], [/africa|非洲|safari|serengeti/, 34.8, -2.4],
    [/baghdad|巴格达|iraq|伊拉克|mesopotam|两河/, 44.4, 33.3], [/basra|巴士拉|kuwait|科威特/, 47.7, 30.5], [/persian|波斯湾|gulf war/, 51.2, 25.4], [/\biran\b|teheran|伊朗|德黑兰/, 51.4, 35.6], [/arab|阿拉伯|oasis|绿洲/, 47, 24],
    [/israel|jerusalem|jordan|耶路撒冷/, 35.6, 31.6], [/afghan|阿富汗|kabul|喀布尔/, 69.2, 34.5], [/samarkand|撒马尔罕|silk road|丝绸之路/, 66.9, 39.6], [/pamir|帕米尔/, 73.4, 38.2], [/himalaya|everest|tibet|喜马拉雅|珠穆朗玛|西藏/, 87, 28.6],
    [/\bindia\b|印度|ganges|恒河/, 80, 25.6], [/ceylon|sri lanka|锡兰|斯里兰卡/, 80.7, 7.6], [/baikal|贝加尔/, 107.6, 53.2], [/kamchat|堪察加/, 159, 55], [/vladivostok|海参崴/, 132, 43.4],
    [/siberia|西伯利亚|taiga/, 100, 62], [/gobi|戈壁/, 104, 43.4], [/mongol|蒙古/, 103, 46.6], [/beijing|peking|北京/, 116.4, 39.9], [/shanghai|上海/, 121.4, 31.2],
    [/three gorges|三峡|yangtze|长江/, 110.8, 30.9], [/yellow river|黄河/, 109.6, 36.6], [/guilin|桂林/, 110.3, 25.2], [/taiwan|formosa|台湾/, 121, 23.8], [/hong kong|香港/, 114.2, 22.4],
    [/\bchina\b|中国|长征/, 106.8, 27.8], [/korea|seoul|韩国|朝鲜|汉城|首尔/, 127, 37.5], [/inchon|仁川/, 126.7, 37.4], [/hokkaido|北海道/, 142.8, 43.4], [/fuji|富士/, 138.7, 35.4],
    [/okinawa|冲绳/, 127.9, 26.5], [/tokyo|东京|japan|日本/, 139.7, 35.7], [/iwo jima|硫磺岛/, 141.3, 24.8], [/guam|关岛/, 144.8, 13.5], [/midway|中途岛/, -177.4, 28.2],
    [/hawaii|pearl harbo|夏威夷|珍珠港/, -157.9, 21.5], [/easter island|复活节岛/, -109.3, -27.1], [/fiji|斐济/, 178, -17.8], [/pacific|太平洋|tahiti/, -149.4, -17.6], [/vietnam|越南|hanoi|河内/, 107.4, 16.2],
    [/mekong|湄公河/, 105.8, 11], [/malacca|马六甲|singapore|新加坡/, 103.6, 1.6], [/\bjava\b|爪哇|jakarta/, 110.4, -7.3], [/borneo|婆罗洲/, 114, 1], [/philippin|菲律宾|manila/, 121, 15.2],
    [/uluru|ayers|艾尔斯/, 131, -25.3], [/sydney|悉尼|australia|澳大利亚/, 150.9, -33.7], [/barrier reef|大堡礁/, 146.2, -19], [/tasmania|塔斯马尼亚/, 146.6, -42], [/zealand|新西兰|twin island|双子岛/, 173, -41.5],
    [/aleutian|阿留申/, -168.6, 53.3], [/bering|白令/, -168.6, 65.6], [/alaska|阿拉斯加/, -149.6, 60.9], [/yukon|育空|klondike/, -139, 64], [/vancouver|温哥华/, -125.6, 49.7],
    [/seattle|西雅图/, -122.2, 47.6], [/san francisco|golden gate|旧金山|金门/, -122.4, 37.8], [/los angeles|洛杉矶|hollywood|好莱坞/, -118.2, 34.1], [/las vegas|拉斯维加斯|nevada/, -115.2, 36.2], [/death valley|死亡谷/, -116.9, 36.5],
    [/hoover|胡佛/, -114.7, 36], [/rock(y|ies)|落基/, -110.6, 44.4], [/st\.? louis|圣路易/, -90.3, 38.6], [/new orleans|louisiana|新奥尔良/, -90.2, 30], [/texas|houston|得克萨斯|德州|休斯/, -95.6, 29.8],
    [/alamo|san antonio|阿拉莫/, -98.5, 29.4], [/florida|佛罗里达|miami|迈阿密/, -80.4, 25.9], [/new york|manhattan|纽约|曼哈顿/, -74, 40.7], [/boston|波士顿/, -71.2, 42.4], [/washington|potomac|\bdc\b|华盛顿|特区/, -77, 38.9],
    [/kansas|heartland|堪萨斯|心脏地带/, -98.2, 38.6], [/quebec|魁北克/, -71.3, 46.9], [/hudson|哈德逊/, -83, 55.6], [/canada|加拿大/, -106, 54], [/greenland|格陵兰/, -47, 64.6],
    [/iceland|冰岛/, -19, 64.6], [/azores|亚速尔/, -25.5, 37.8], [/bermuda|百慕达|百慕大/, -64.8, 32.3], [/havana|哈瓦那/, -82.3, 23], [/bay of pigs|猪湾/, -81.2, 22.2],
    [/cuba|古巴/, -79.2, 21.9], [/jamaica|牙买加/, -77.2, 18.1], [/caribbean|加勒比/, -71, 18.6], [/panama|巴拿马/, -79.8, 9], [/yucat|尤卡坦|mexico|墨西哥|maya|玛雅/, -88.8, 20.4],
    [/amazon|亚马[孙逊]/, -62, -3.4], [/machu|马丘比丘|\bperu\b|秘鲁|\binca/, -72.5, -13.2], [/titicaca|的的喀喀/, -69.4, -15.8], [/\brio\b|里约|brazil|巴西/, -43.3, -22.7], [/pampa|潘帕斯|argentin|阿根廷/, -62.6, -35.4],
    [/magellan|麦哲伦|patagon/, -70.9, -52.6], [/antarc|南极/, -62, -65.6], [/svalbard|spitsbergen|斯瓦尔巴|斯匹次卑尔根/, 16, 78.4], [/novaya|新地岛/, 57, 73.6], [/north pole|arctic|北极/, 26.6, 66.6],
    [/\bparis|巴黎|france|法国/, 2.35, 48.86], [/german|德国/, 10.4, 51], [/russia|soviet|俄国|俄罗斯|苏联/, 39.7, 54.6], [/america|美国/, -93.6, 41.8], [/europe|欧洲/, 14.4, 50.1],
];
/** Every map has its battlefield somewhere: the rest is spread over the land that its name suggests. */
const LANDS: readonly (readonly [words: RegExp, spots: readonly Spot[]])[] = [
    [/snow|\bic[ey]|frozen|freez|frost|winter|cold|polar|glac|雪|冰|寒|冬|霜/, [[88, 66], [118, 60], [133, 66], [150, 63], [70, 62], [48, 63], [-128, 63], [-112, 62], [-98, 58], [-75, 55], [15, 65], [-38, 70], [77, 42], [95, 53]]],
    [/desert|\bsand|dune|\bdust|\bheat|沙|漠|尘|荒/, [[4, 28], [15, 22], [25, 26], [32, 19], [45, 21], [54, 31], [62, 30], [60, 40], [-104, 29], [-111, 30], [17, -22], [128, -23], [122, -21], [-69, -22]]],
    [/\bisl|\bsea|ocean|naval|harbo|coast|beach|shore|\bbay|reef|atoll|岛|海|港|湾|洋|滩/, [[9, 40], [33, 35], [-15.5, 28.2], [125, 9], [121, -2], [134, 33.7], [-61, 14.5], [-66.3, 18.2], [166, -22], [160, -9.6], [57.5, -20.3], [23.6, 58.5], [-155.5, 19.8], [143, 53]]],
    [/city|town|urban|street|metro|suburb|capital|城|市|镇|街|都/, [[4.4, 50.9], [-3.7, 40.4], [9.2, 45.5], [16.4, 48.2], [26, 44.4], [23.3, 42.7], [35, 48.5], [-83, 42.3], [-84.4, 33.7], [-96.8, 32.8], [116.4, 39.9], [139.7, 35.7], [77.2, 28.6], [-58.5, -34.6]]],
    [/jungle|forest|wood|swamp|marsh|\brain|tropic|丛林|森林|雨|沼|热带/, [[102, 18], [96, 18], [113, -1], [141, -5], [23, 0], [12, 1], [-5, 6.5], [-84, 13], [-66, 4], [-70, -8], [-56, -7], [79, 12], [-85, 32], [125, 47]]],
    [/mount|\bhill|\bpeak|\bridge|cliff|canyon|valley|highland|山|峰|岭|崖|谷|高地/, [[13, 47], [24, 46.5], [44, 41], [70, 37], [82, 42.5], [92, 28], [100, 29], [-116, 47], [-107, 39], [-79, 38], [-76, -9], [-70, -30], [9, 61.5], [38.5, 11]]],
    [/./, [[3, 47], [10, 52], [19, 47], [25, 50], [31, 54], [40, 51], [56, 53], [-4, 40], [-1, 53], [-88, 40], [-97, 35], [-100, 45], [-84, 34], [-79, 43], [-58, -31], [-50, -20], [30, -20], [36, 0], [110, 34], [115, 29], [127, 44], [146, -36], [78, 23], [105, 22]]],
];
/** Where a battlefield lies on the world. It has no meaning for the game: the map of the menu needs a place for everything that can be chosen. */
export function placeOf({ fileName, uiName = '' }: ListedMap): Place {
    const file = fileName.toLowerCase().replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, ''), name = uiName.startsWith('NOSTR:') ? uiName.slice(6).toLowerCase() : '';
    const number = /^(?:mp|tn)\d\d(?=[a-z]|$)/.exec(file)?.[0];
    const known = byFile.get(number ?? file);
    if (known) {
        return { lon: known[0], lat: known[1] };
    }
    const words = `${name} ${file}`.replace(/[_.-]+/g, ' ');
    for (const [pattern, lon, lat] of NAMES) {
        if (pattern.test(words)) {
            return { lon, lat };
        }
    }
    // Versions of a map share a battlefield: `2_reconcile_le`, `Reconcile (Fixed)`.
    const plain = (name || file.replace(/_/g, ' ')).replace(/\(.*?\)|\[.*?\]|\bby\b.*|\b(le|yr|port|yrport|remake|fixed|v?\d[\d.]*)\b/g, '').replace(/\W+$|^\W+/g, '');
    const [lon, lat] = pick(LANDS.find(([pattern]) => pattern.test(words))![1], plain || file);
    return { lon, lat };
}
/** The same one for the same word, on every computer. */
function pick(spots: readonly Spot[], word: string): Spot {
    let sum = 7;
    for (let i = 0; i < word.length; i++) {
        sum = (sum * 31 + word.charCodeAt(i)) % 1000003;
    }
    return spots[sum % spots.length];
}
