type Name = readonly [zh: string, en: string];
/** Buildings and things of the towns. Those of one kind that only differ by a number follow at the end. */
const PLACES: Record<string, Name> = {
    // Tech buildings
    CAOILD: ['油井', 'Oil Derrick'], CAHOSP: ['医院', 'Hospital'], CATECH01: ['通讯中心', 'Communications Center'], CAAIRP: ['科技机场', 'Tech Airport'], CAOUTP: ['科技前哨站', 'Tech Outpost'],
    CALAB: ['爱因斯坦实验室', "Einstein's Lab"], CAARMR: ['民用军械库', 'Civilian Armory'], CABHUT: ['桥梁维修小屋', 'Bridge Repair Hut'], CABUNK01: ['混凝土碉堡 1', 'Concrete Bunker 1'],
    CABUNK02: ['混凝土碉堡 2', 'Concrete Bunker 2'], CAIND01: ['工厂', 'Factory'], CAGAS01: ['加油站', 'Gas Station'], CAMSC10: ['汉堡快餐店', 'Burger Restaurant'],
    // Town blocks
    CITY01: ['康纳利公寓楼', 'Connelly Court Apartments'], CITY02: ['豪华公寓楼', 'Luxury Suites'], CITY03: ['办公大楼', 'Office Tower'], CITY04: ['证券交易所', 'Stock Exchange'], CITY05: ['报社大楼', 'Newspaper Building'],
    CITY06: ['可乐公司大楼', 'Cola Company'], CASWST01: ['西南部大楼', 'Southwest Tower'],
    // Washington
    CAWASH01: ['白宫', 'White House'], CAWASH03: ['华盛顿博物馆 1', 'Washington Museum 1'], CAWASH04: ['华盛顿圆顶大楼', 'Washington Dome Building'], CAWASH05: ['华盛顿政府楼 1', 'Government Building 1'],
    CAWASH06: ['华盛顿博物馆 2', 'Washington Museum 2'], CAWASH07: ['华盛顿砖楼', 'Washington Brick Building'], CAWASH08: ['华盛顿办公大楼', 'Washington Office Building'],
    CAWASH09: ['华盛顿政府楼 2', 'Government Building 2'], CAWASH10: ['华盛顿博物馆 3', 'Washington Museum 3'], CAWASH11: ['华盛顿政府楼 3', 'Government Building 3'], CAWASH13: ['国会大厦', 'Capitol'],
    CAWASH14: ['杰斐逊纪念堂', 'Jefferson Memorial'], CAWASH15: ['林肯纪念堂', 'Lincoln Memorial'], CAWASH16: ['史密森尼城堡', 'Smithsonian Castle'], CAWASH17: ['自然历史博物馆', 'Natural History Museum'],
    CAWASH18: ['白宫喷泉', 'White House Fountain'], CAWASH19: ['硫磺岛纪念碑', 'Iwo Jima Memorial'], CAWSH12: ['华盛顿纪念碑', 'Washington Monument'],
    CAWA2: ['五角大楼', 'Pentagon'], CAWA2A: ['五角大楼（第 1 部分）', 'Pentagon (Part 1)'], CAWA2B: ['五角大楼（第 2 部分）', 'Pentagon (Part 2)'], CAWA2C: ['五角大楼（第 3 部分）', 'Pentagon (Part 3)'],
    CAWA2D: ['五角大楼（第 4 部分）', 'Pentagon (Part 4)'], CACOLO01: ['空军学院礼拜堂', 'Air Force Academy Chapel'],
    CAARMY01: ['野战医院帐篷', 'Field Hospital Tent'], CAARMY02: ['军用帐篷 1', 'Army Tent 1'], CAARMY03: ['军用帐篷 2', 'Army Tent 2'], CAARMY04: ['军用帐篷 3', 'Army Tent 3'],
    // Paris
    CAPARS01: ['埃菲尔铁塔', 'Eiffel Tower'], CAPARS02: ['巴黎庭院大楼 1', 'Paris Courtyard Block 1'], CAPARS08: ['巴黎庭院大楼 2', 'Paris Courtyard Block 2'], CAPARS09: ['巴黎庭院大楼 3', 'Paris Courtyard Block 3'],
    CAPARS04: ['巴黎楼房 1', 'Paris Building 1'], CAPARS05: ['巴黎楼房 2', 'Paris Building 2'], CAPARS06: ['巴黎楼房 3', 'Paris Building 3'], CAPARS10: ['巴黎小酒馆 1', 'Paris Bistro 1'],
    CAPARS13: ['巴黎小酒馆 2', 'Paris Bistro 2'], CAPARS14: ['巴黎小酒馆 3', 'Paris Bistro 3'], CAPRS03: ['卢浮宫', 'Louvre'], CAPARS07: ['电话亭', 'Phone Booth'], CAPARS11: ['凯旋门', 'Arc de Triomphe'],
    CAPARS12: ['巴黎圣母院', 'Notre Dame'], CAEURO05: ['骑马雕像', 'Equestrian Statue'],
    // Moscow
    CARUS01: ['圣瓦西里大教堂', "Saint Basil's Cathedral"], CARUS02A: ['克里姆林宫高塔', 'Kremlin Tower (Tall)'], CARUS02B: ['克里姆林宫矮塔', 'Kremlin Tower (Small)'], CARUS02G: ['克里姆林宫钟楼', 'Kremlin Clock Tower'],
    CARUS02C: ['克里姆林宫城墙（北）', 'Kremlin Rampart (North)'], CARUS02D: ['克里姆林宫城墙（东）', 'Kremlin Rampart (East)'], CARUS02E: ['克里姆林宫城墙（南）', 'Kremlin Rampart (South)'],
    CARUS02F: ['克里姆林宫城墙（西）', 'Kremlin Rampart (West)'], CARUS03: ['克里姆林宫', 'Kremlin Palace'], CARUS04: ['莫斯科大楼 1', 'Moscow Building 1'], CARUS05: ['莫斯科大楼 2', 'Moscow Building 2'],
    CARUS06: ['莫斯科大楼 3', 'Moscow Building 3'], CARUS07: ['红场宣谕台', 'Red Square Platform'], CARUS08: ['古姆商场（转角）', 'GUM Store (Corner)'], CARUS09: ['古姆商场（中段）', 'GUM Store (Middle)'],
    CARUS10: ['古姆商场（侧翼 1）', 'GUM Store (Wing 1)'], CARUS11: ['古姆商场（侧翼 2）', 'GUM Store (Wing 2)'],
    // New York
    CANEWY04: ['自由女神像', 'Statue of Liberty'], CANEWY05: ['世贸中心大楼', 'World Trade Center'], CANEWY20: ['仓库 1', 'Warehouse 1'], CANEWY21: ['仓库 2', 'Warehouse 2'],
    CANEWY06: ['华尔街大厦 1', 'Wall Street Tower 1'], CANEWY07: ['华尔街大厦 2', 'Wall Street Tower 2'], CANEWY08: ['华尔街大厦 3', 'Wall Street Tower 3'],
    // St. Louis and Miami
    CASTL01: ['圣路易斯大楼 1', 'St. Louis Building 1'], CASTL02: ['圣路易斯大楼 2', 'St. Louis Building 2'], CASTL03: ['圣路易斯大楼 3', 'St. Louis Building 3'], CASTL04: ['圣路易斯拱门', 'Gateway Arch'],
    CASTL05: ['布什体育场', 'Busch Stadium'], CASTL05A: ['体育场（第 1 段）', 'Stadium (Part 1)'], CASTL05B: ['体育场（第 2 段）', 'Stadium (Part 2)'], CASTL05C: ['体育场（第 3 段）', 'Stadium (Part 3)'],
    CASTL05D: ['体育场（第 4 段）', 'Stadium (Part 4)'], CASTL05E: ['体育场（第 5 段）', 'Stadium (Part 5)'], CASTL05F: ['体育场（第 6 段）', 'Stadium (Part 6)'], CASTL05G: ['体育场（第 7 段）', 'Stadium (Part 7)'],
    CASTL05H: ['体育场（第 8 段）', 'Stadium (Part 8)'], CAMIAM04: ['海滩救生站', 'Lifeguard Hut'], CAMIAM08: ['亚利桑那号纪念馆', 'Arizona Memorial'],
    // Texas and Chicago
    CATEXS02: ['阿拉莫教堂', 'Alamo'], CACHIG04: ['芝加哥钻石大厦', 'Associates Center'], CACHIG05: ['西尔斯大厦', 'Sears Tower'], CACHIG06: ['芝加哥水塔', 'Chicago Water Tower'],
    // Mexico
    CAMEX01: ['水晶金字塔', 'Mayan Prism Pyramid'], CAMEX02: ['玛雅金字塔', 'Mayan Castillo'], CAMEX03: ['玛雅小神庙', 'Small Mayan Temple'], CAMEX04: ['玛雅大神庙', 'Large Mayan Temple'], CAMEX05: ['玛雅祭台', 'Mayan Platform'],
    // Village
    CAHSE05: ['活动房屋 1', 'Mobile Home 1'], CAHSE06: ['活动房屋 2', 'Mobile Home 2'], CAFRMA: ['农舍', 'Farmhouse'], CAFRMB: ['户外茅厕', 'Outhouse'], CAFARM01: ['谷仓', 'Barn'], CAFARM02: ['筒仓', 'Silo'],
    CAFARM06: ['灯塔', 'Lighthouse'], CABARN02: ['旧谷仓', 'Old Barn'], CATS01: ['双联粮仓', 'Twin Silos'], CAWT01: ['水塔', 'Water Tower'], CAEUR1: ['木筋房 1', 'Half-timbered House 1'],
    CAEUR2: ['木筋房 2', 'Half-timbered House 2'], CAEUR04: ['欧洲客栈', 'European Inn'], CAMSC07: ['酋长茅屋', "Chief's Hut"], CAMSC08: ['茅草屋', 'Thatched Hut'], CAMSC09: ['高脚木屋', 'Hut on Stilts'],
    // Street
    CASTRT05: ['公交站', 'Bus Stop'],
    CAMISC01: ['油桶堆', 'Barrels'], CAMISC02: ['油桶', 'Barrel'], CAMISC03: ['小木屋', 'Small Cabin'], CAMISC04: ['邮筒', 'Mailbox'], CAMISC05: ['管道堆', 'Stack of Pipes'], CAMISC06: ['V3 导弹架', 'V3 Rack'],
    AMMO01: ['弹药箱', 'Ammo Crates'], CAGARD01: ['岗亭', 'Guard Shack'], CAMSC01: ['热狗摊', 'Hot Dog Stand'], CAMSC02: ['沙滩伞 1', 'Beach Umbrellas 1'], CAMSC03: ['沙滩伞 2', 'Beach Umbrellas 2'],
    CAMSC04: ['沙滩巾 1', 'Beach Towels 1'], CAMSC05: ['沙滩巾 2', 'Beach Towels 2'], CAMSC06: ['营火', 'Campfire'], CAMSC11: ['轮胎堆', 'Pile of Tires'], CAMSC12: ['地面靶标', 'Bullseye'], CAMSC13: ['报废坦克', 'Derelict Tank'],
    CAPARK01: ['公园长椅', 'Park Bench'], CAPARK02: ['秋千', 'Swing Set'], CAPARK03: ['旋转木马', 'Merry-go-round'], CAMOV01: ['汽车影院银幕', 'Drive-in Screen'], CAMOV02: ['影院小吃店', 'Drive-in Snack Bar'],
    CAUSFGL: ['美国国旗', 'Flag of the USA'], CARUFGL: ['苏联国旗', 'Soviet Flag'], CAFRFGL: ['法国国旗', 'Flag of France'], CACUFGL: ['古巴国旗', 'Flag of Cuba'], CASKFGL: ['韩国国旗', 'Flag of Korea'],
    CALBFGL: ['利比亚国旗', 'Flag of Libya'], CAGEFGL: ['德国国旗', 'Flag of Germany'], CAUKFGL: ['英国国旗', 'Flag of Great Britain'], CAPOFGL: ['波兰国旗', 'Flag of Poland'],
    HDSTN01: ['墓碑', 'Headstone'], SPKR01: ['汽车影院音箱', 'Drive-in Speaker'], SIGN01: ['高速路牌', 'Highway Sign'], SIGN02: ['警告牌', 'Warning Sign'], SIGN03: ['广告牌', 'Billboard'], SIGN04: ['路标', 'Signpost'],
    SIGN05: ['限速牌', 'Speed Limit Sign'], SIGN06: ['告示牌', 'Notice Board'],
    BOXES01: ['木箱堆 1', 'Stack of Crates 1'], BOXES02: ['木箱 1', 'Wooden Crate 1'], BOXES03: ['木箱堆 2', 'Stack of Crates 2'], BOXES04: ['帆布货物 1', 'Covered Cargo 1'], BOXES05: ['集装箱', 'Container'],
    BOXES06: ['集装箱堆', 'Stacked Containers'], BOXES07: ['军用箱 1', 'Army Boxes 1'], BOXES08: ['木箱和油桶 1', 'Crate and Drums 1'], BOXES09: ['大木箱 1', 'Large Crate 1'],
    CRAT01: ['木箱 2', 'Wooden Crate 2'], CRAT02: ['木箱堆 3', 'Stack of Crates 3'], CRAT03: ['木箱堆 4', 'Stack of Crates 4'], CRAT04: ['木箱和油桶 2', 'Crate and Drums 2'], CRAT0A: ['军用箱 2', 'Army Boxes 2'],
    CRAT0B: ['大木箱 2', 'Large Crate 2'], CRAT0C: ['帆布货物 2', 'Covered Cargo 2'], DRUM01: ['铁桶', 'Drum'], DRUM02: ['铁桶堆', 'Drums'], PALET01: ['空托盘', 'Empty Pallet'], PALET02: ['托盘和木箱', 'Pallet with Crates'],
    PALET03: ['托盘堆', 'Stack of Pallets'], PALET04: ['托盘和油桶', 'Pallet with Drums'],
};
/** The same thing in several places or directions. The number is counted from 1 along the list. */
const ROWS: readonly (readonly [zh: string, en: string, ids: string])[] = [
    ['城市大楼', 'City Tower', 'CACITY01 CACITY02 CACITY03 CACITY04'],
    ['纽约大楼', 'New York Building', 'CANEWY01 CANEWY10 CANEWY11 CANEWY12 CANEWY13 CANEWY14 CANEWY15 CANEWY16 CANEWY17 CANEWY18 CANWY05 CANWY09 CANWY22 CANWY23 CANWY24 CANWY25 CANWY26'],
    ['迈阿密公寓', 'Miami Apartments', 'CAMIAM01 CAMIAM02 CAMIAM03'], ['迈阿密酒店', 'Miami Hotel', 'CAMIAM05 CAMIAM06 CAMIAM07'],
    ['得州大楼', 'Texas Building', 'CATEXS01 CATEXS03 CATEXS04 CATEXS05 CATEXS06 CATEXS07 CATEXS08'], ['芝加哥大楼', 'Chicago Building', 'CACHIG01 CACHIG02 CACHIG03'],
    ['民房', 'House', 'CAHSE01 CAHSE02 CAHSE03 CAHSE04 CAHSE07'],
    ['路灯', 'Street Lamp', 'CALIT01E CALIT01N CALIT01S CALIT01W LT_GEN01 LT_GEN02'], ['双头路灯', 'Double Street Lamp', 'CALIT02L CALIT02R LT_GEN03 LT_GEN04'], ['老式路灯', 'Old Street Lamp', 'CALIT03E CALIT03N CALIT03S CALIT03W LT_EUR01 LT_EUR02'],
    ['带路牌的路灯', 'Street Lamp with Sign', 'LT_SGN01 LT_SGN02 LT_SGN03 LT_SGN04'], ['电线杆', 'Utility Pole', 'CAPOL01E CAPOL01N CAPOL01S CAPOL01W POLE01 POLE02'],
    ['停车标志', 'Stop Sign', 'CASIN01E CASIN01N CASIN01S CASIN01W'], ['红绿灯', 'Traffic Light', 'CASTRT01 CASTRT02 CASTRT03 CASTRT04 TRFF01 TRFF02 TRFF03 TRFF04'],
];
export const PLACE_NAMES: Record<string, Name> = {
    ...PLACES,
    ...Object.fromEntries(ROWS.flatMap(([zh, en, ids]) => ids.split(' ').map((id, i) => [id, [`${zh} ${i + 1}`, `${en} ${i + 1}`]] as const))),
};
