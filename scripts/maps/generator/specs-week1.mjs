// Maps of the weekly list, first half. (s, t) count from the middle in cells, s to the right and t down on the screen.
import { any, at, band, both, box, disc, HOUSES, not, oval, Plan, ring, side, treeNames, wedge } from './plan.mjs';
import { acre, barrels, city, fields, near, pond, ranch, streets } from './kit.mjs';

export const WEEK1 = {
    amazon01: { name: 'Amazon', players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'r2', seed: 'amazon', variant: v });
        m.trees = treeNames('jungle'); m.loneTrees = 0.03; m.rimTrees = 0.5;
        m.sea(band([[-75, 2], [-46, -4], [-24, 9], [0, 0], [24, -9], [46, 4], [75, -2]], [8, 7, 6, 9, 6, 7, 8]), 1.6).land(disc(0, 0, 4.4), 0.6);
        m.start(-37, -36).start(31, -40);
        fields(m, -37, -36, 95, 5, { r2: 5.4 }); fields(m, 31, -40, 70, 175, { d2: 16.5 });
        m.track([[-9, 4], [6, 4]]).track([[-9, 4], [-13, 4]]).track([[6, 4], [6, 9]]);
        m.gems(-52, -13, 2.8).gems(45, -13, 2.4).thing('CAOILD', 12, -24).thing('CAAIRP', -52, 16);
        m.high(oval(-7, -47, 8, 6), 1).way(-7, -39);
        m.hill(disc(54, -26, 5), 2).hill(disc(12, -52, 5), 2);
        m.wood(band([[-70, -12], [-40, -14], [-20, -6], [4, -12], [28, -20], [70, -10]], 7), 0.5).wood(ring(48, 70), 0.42).wood(disc(-3, -34, 8), 0.45);
        return m.speckle('lush', 0.42).beach(1.4, 'dirt');
    } },
    eb1: { name: 'Besieged Capital', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', theater: 'urban', seed: 'siege', variant: v });
        m.start(40, 0);
        streets(m, [-3, 3], 6); m.road([[3, 0], [10, 0]]).road([[-6, -6], [6, -6], [6, 6]]);
        city(m, 6);
        m.thing('CAHOSP', 0, 0, { images: false });
        fields(m, 40, 0, 100, -60); m.gems(39, 39, 2.6).thing('CAOILD', 31, 20);
        m.high(box(39, 39, 6, 8, 45), 0.4).way(33, 37);
        m.thing('CABUNK01', 26, 5).thing('CABUNK02', 17, 22);
        m.wood(disc(52, 24, 8), 0.35).wood(disc(18, 50, 7), 0.35).hill(disc(54, -14, 5), 1);
        return m.speckle('lush', 0.22);
    } },
    eb2: { name: 'Cesspool', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', coast: 'dirt', seed: 'cesspool', variant: v });
        m.trees = [...treeNames('dead'), ...treeNames('jungle')]; m.loneTrees = 0.03;
        m.start(37, 37);
        pond(m, 0, 0, 7.5, 1.6); pond(m, 24, 3, 6, 1.8); pond(m, 43, 13, 5, 1.4); pond(m, 14, -22, 5, 1.4); pond(m, 51, -8, 4.4, 1.2);
        fields(m, 37, 37, 185, -65); m.gems(12, 12, 2.8).thing('CAOILD', 30, -16).thing('CAMISC01', 24, 14).thing('CAMISC02', 26, 12);
        m.paint('dirt', ring(9, 13), 3).paint('dirt', disc(30, 6, 12), 3);
        m.hill(disc(8, 34, 5), 1);
        m.wood(ring(12, 34), 0.09).wood(disc(54, 14, 7), 0.4);
        return m.speckle('dirt', 0.16).speckle('lush', 0.16);
    } },
    eb3: { name: 'Soviet Heartland', players: 2, make(v) {
        const m = new Plan({ size: 67, sym: 'r2', theater: 'snow', seed: 'heartland', variant: v });
        m.start(3, -29);
        m.road([[-9, 0], [9, 0]]).road([[0, -9], [0, 9]]);
        m.paint('pave', box(-17, 0, 9, 9, 45), 0).town({ p: [-7, -2], q: [2, 7], kinds: HOUSES.works, fill: 0.95, trees: 0 });
        fields(m, 3, -29, 25, 160, { d2: 18 }); m.gems(4, 13, 2.4).ore(-31, -6, 4.4);
        m.thing('CAOILD', 13, -4).thing('CAMISC01', -6, 3, { gap: 0 });
        m.high(oval(33, -10, 6, 7), 0.6).way(27, -10);
        m.wood(disc(-28, -24, 10), 0.4).wood(disc(-36, 6, 6), 0.45).wood(disc(22, -30, 6), 0.4);
        return m.speckle('dirt', 0.12).speckle('lush', 0.15);
    } },
    eb4: { name: 'Country Swing', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', seed: 'country', variant: v });
        m.speckle('lush', 0.35).start(0, 40);
        streets(m, [0], 14, 'track');
        m.town({ p: [-3, 3], q: [-3, 3], kinds: HOUSES.village, fill: 0.8 }).thing('CAGAS01', 6, 0);
        fields(m, 0, 40, -10, 185, { d2: 18.5 }); m.gems(0, 16, 2.6);
        acre(m, 36, 26, 7, 7, 'x'); acre(m, 23, 7, 6, 6, 'y');
        m.thing('CABARN02', 25, 40).thing('CAFARM02', 27, 38).thing('CAFRMA', 20, 38).thing('CAFARM01', 34, 12).thing('CAOILD', 46, 20);
        m.wood(ring(46, 58), 0.3).wood(disc(14, 27, 5), 0.3).hill(disc(50, 6, 5), 2);
        return m;
    } },
    eb5: { name: 'Horse Heaven', players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'd2', seed: 'horses', variant: v });
        m.sea(band([[-80, 2], [-52, -2], [-30, 2], [-12, -2], [0, 0]], 2.8), 0.9);
        m.start(40, 34);
        m.track([[-2, -5], [11, -5]], { images: false }).track([[-11, 5], [2, 5]], { images: false });
        fields(m, 40, 34, 165, -75, { d2: 17 }); m.ore(0, 48, 4.6, { density: 0.8 }).gems(0, 14, 2.6);
        ranch(m, 13, 35, { hx: 6, hy: 6 }); ranch(m, 26, 20, { hx: 5, hy: 5, house: 'CAFRMA', farm: undefined });
        m.thing('CABARN02', 7, 30).thing('CAHOSP', 0, 40, { images: false }).thing('CAOILD', 52, 14);
        m.high(oval(56, 0, 0, 0), 0).hill(disc(28, 52, 5), 2).hill(disc(50, 50, 5), 1);
        m.wood(ring(50, 72), 0.26).wood(disc(30, 18, 5), 0.3);
        return m.speckle('lush', 0.45);
    } },
    invasion: { name: 'Invasion Confirmed', players: 4, make(v) {
        const m = new Plan({ size: 91, sym: 'd2', seed: 'invasion', variant: v });
        m.sea(side(0, 45), 2.4).beach(5);
        m.start(26, 38);
        m.road([[-11, 0], [11, 0]]).road([[0, -11], [0, 11]]);
        m.town({ p: [-4, 4], q: [-4, 4], kinds: [...HOUSES.suburb, 'CACITY03', 'CATEXS01'], fill: 0.8 });
        fields(m, 26, 38, 190, -10, { d1: 19 }); m.gems(0, 24, 2.8).ore(37, 13, 4.4);
        m.thing('CABUNK01', 38, 6).thing('CABUNK02', 38, 22).thing('CABUNK01', 40, 40, { reach: 4 }).thing('CAOILD', 30, 0);
        m.high(box(0, 46, 6, 6, 45), 0.3).way(6, 40, { wide: 1 });
        m.wood(oval(20, 20, 7, 5), 0.35).wood(band([[-24, 56], [24, 56]], 6), 0.35).hill(disc(17, 11, 0), 0);
        return m.speckle('lush', 0.3);
    } },
    barrel: { name: 'Barrel', players: 2, make(v) {
        const m = new Plan({ size: 64, sym: 'r2', seed: 'barrel', variant: v });
        m.start(-26, -14);
        m.road([[-8, 0], [8, 0]]).road([[0, -8], [0, 8]]);
        m.paint('pave', box(0, 0, 10, 10, 45), 0).paint('dirt', ring(10, 17), 3);
        for (const [s, t] of [[14, -8], [6, -22], [21, 3], [-17, 11]]) m.thing('CAOILD', s, t);
        barrels(m, 8, -3, 5); barrels(m, 0, -9, 4); barrels(m, 17, -14, 4); barrels(m, -10, -4, 3);
        m.thing('CAIND01', 0, 13, { reach: 5 });
        fields(m, -26, -14, -25, 100, { d2: 17 }); m.ore(27, -27, 4.8);
        m.high(oval(-8, 28, 8, 6), 0.6).way(-8, 21);
        m.wood(disc(-34, 22, 7), 0.35).wood(disc(10, -33, 6), 0.35);
        return m.speckle('dirt', 0.15).speckle('lush', 0.2);
    } },
    bayopigs: { name: 'Bay of Pigs', players: 6, make(v) {
        const m = new Plan({ size: 109, sym: 'lr', seed: 'bay', variant: v });
        m.trees = [...treeNames('jungle'), ...treeNames('island')];
        m.sea(any(oval(0, 24, 25, 30), side(90, 50), band([[0, 40], [0, 80]], 30)), 2.6).land(disc(0, 20, 5), 1).beach(4.6);
        m.start(29, -41).start(57, -8).start(47, 27);
        m.ore(10, -46, 4.8).ore(46, -48, 4.6).ore(38, -10, 5.5).ore(64, -26, 5.4).ore(31, 20, 5.4).ore(56, 44, 5.2);
        m.road([[-8, 1], [-8, -8], [1, -8]]).town({ p: [-7, -3], q: [-7, -3], kinds: HOUSES.suburb, fill: 0.8 });
        m.gems(0, -13, 3).gems(0, 20, 2.4, { drill: false }).thing('CABUNK01', 28, -8).thing('CABUNK02', 34, 16).thing('CAOILD', 19, -17).thing('CAHOSP', 0, -60, { images: false });
        m.high(oval(64, 18, 5, 6), 0.4).hill(disc(60, -42, 9), 2)
        m.wood(ring(64, 100), 0.34).wood(disc(40, -24, 6), 0.4).wood(disc(16, -56, 7), 0.4);
        return m.speckle('lush', 0.35);
    } },
    bermuda: { name: 'Bermuda Triangle', players: 6, make(v) {
        const m = new Plan({ size: 112, sym: 'r3', seed: 'bermuda', variant: v });
        m.trees = treeNames('island');
        m.sea(() => 30, 0);
        // Three long islands in a triangle, sand banks between them, and a small one in the middle.
        const mid = at(90, 46), end = (deg, r) => at(deg, r);
        m.land(band([end(64, 56), mid, end(116, 56)], [18.5, 16, 18.5]), 2.2).land(disc(0, 0, 9), 1.6);
        m.land(band([end(116, 56), end(150, 48), end(184, 56)], 4), 0.6).land(band([[0, 0], mid], 3.8), 0.5).beach(4);
        m.start(...at(68, 55), { r: 10.5 }).start(...at(112, 55), { r: 10.5 });
        m.ore(...at(90, 59), 5.6).ore(...at(90, 42), 4.8);
        m.ore(...at(49, 57), 4.6).ore(...at(131, 57), 4.6);
        m.gems(0, 0, 4).thing('CAOILD', ...at(90, 32)).thing('CAFARM06', ...at(150, 50), { reach: 5, gap: 0 });
        m.wood(disc(0, 0, 10), 0.25).wood(band([end(58, 66), at(90, 66), end(122, 66)], 7), 0.4);
        return m.speckle('lush', 0.4);
    } },
    break: { name: 'Breakout', players: 3, naval: true, make(v) {
        const m = new Plan({ size: 79, sym: 'r3', seed: 'breakout', variant: v });
        m.start(...at(90, 33), { r: 10.5 });
        m.sea(any(disc(0, 0, 13), ...[0, 120, 240].map((d) => band([at(90 + d, 0), at(90 + d, 14)], 11))), 1.4).land(disc(0, 0, 4.5), 0.6);
        m.ore(...at(120, 40), 5).ore(...at(62, 40), 4.8, { density: 0.8 }).gems(...at(150, 38), 2.8);
        m.fence(...at(150, 27), 5, 5, { id: 241 }).thing('CABUNK01', ...at(128, 27)).thing('CABUNK02', ...at(172, 27)).thing('CAOILD', ...at(150, 27));
        m.thing('SPKR01', ...at(139, 24)).hill(disc(...at(150, 50), 6), 2);
        m.wood(ring(44, 60), 0.4).wood(disc(...at(150, 45), 6), 0.4);
        return m.speckle('lush', 0.3).beach(2);
    } },
    carville: { name: 'Carville Convoy', players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'r2', seed: 'carville', variant: v });
        m.trees = treeNames('leafy');
        m.sea(band([[-80, -24], [-50, -14], [-26, -4], [0, 0], [26, 4], [50, 14], [80, 24]], [8, 7, 6.5, 6.5, 6.5, 7, 8]), 1.6);
        m.start(-38, 26).start(18, 40);
        // The main road runs across the map, with a row of trucks waiting at the bridge.
        m.road([[0, -15], [0, 15]]).road([[-8, 7], [8, 7]]);
        m.town({ p: [-5, 5], q: [5, 10], kinds: HOUSES.suburb, fill: 0.8 });
        fields(m, -38, 26, -45, 60, { d1: 19, d2: 18 }); fields(m, 18, 40, 10, 165, { d1: 18, d2: 18 }); m.gems(-30, 6, 2.6).gems(38, 26, 2.6);
        m.thing('CAGAS01', -24, 20).thing('CAOILD', 32, 16).thing('CAHOSP', 2, 22, { reach: 9 });
        m.high(oval(52, 40, 7, 8), 0.6).way(46, 36).hill(disc(-54, 2, 5), 2);
        m.wood(ring(50, 74), 0.32).wood(band([[-60, 0], [-24, 12]], 4), 0.3).wood(disc(-8, 50, 7), 0.35);
        return m.speckle('lush', 0.35);
    } },
    deadman: { name: "Deadman's Ridge", players: 2, make(v) {
        const m = new Plan({ size: 70, sym: 'r2', seed: 'deadman', variant: v });
        m.trees = [...treeNames('dead'), ...treeNames('firs')];
        m.start(-8, -31);
        m.high(band([[-46, 10], [-20, 5], [0, 0], [20, -5], [46, -10]], 7.5), 0.8).low(band([[-30, -6], [-30, 26]], 5), 0);
        m.way(-12, -5).way(16, -14);
        fields(m, -8, -31, 25, 160, { d1: 19, d2: 18 }); m.gems(0, 0, 3).ore(38, -26, 4.4).thing('CABUNK01', -7, 2).thing('CAOILD', 28, -18);
        m.hill(disc(-38, -14, 6), 2).hill(disc(14, -40, 5), 1);
        m.wood(disc(-38, -28, 9), 0.35).wood(disc(30, -38, 8), 0.35).wood(disc(-34, 22, 6), 0.25);
        return m.speckle('dirt', 0.2).speckle('lush', 0.14);
    } },
    death: { name: "Dead Man's Land", players: 8, make(v) {
        const m = new Plan({ size: 124, sym: 'd4', seed: 'death', variant: v });
        m.trees = treeNames('dead'); m.light = { ambient: 0.92, red: 1.08, blue: 0.94 };
        m.start(...at(22.5, 66));
        m.high(both(disc(0, 0, 32), not(box(0, 0, 13, 13, 45))), 1).low(wedge(0, 8)).way(23, 23, { wide: 3 }).way(9, 9, { wide: 3 });
        m.ore(...at(9, 53), 5.2).ore(...at(39, 60), 5).ore(...at(0, 74), 4.6, { density: 0.8 });
        m.gems(0, 0, 5).gems(...at(45, 46), 3.2).thing('CAOILD', ...at(45, 53)).thing('CABUNK01', ...at(0, 17)).thing('CAAIRP', ...at(0, 42), { reach: 6 });
        m.paint('dirt', disc(0, 0, 13), 1.6).paint('dirt', ring(34, 42), 3).speckle('dirt', 0.18);
        m.hill(disc(...at(45, 73), 9), 2).hill(disc(...at(0, 60), 0), 0);
        return m.wood(disc(...at(45, 72), 11), 0.2).wood(ring(70, 120), 0.1);
    } },
    disaster: { name: "Disaster's Edge", players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'd2', seed: 'edge', variant: v });
        m.start(42, 25, { up: true });
        // Two tablelands with a long cliff, all the riches lie in the valley below.
        m.high(any(box(46, 25, 18, 18, 45), side(0, 42)), 0.4).low(side(90, 47), 0).low(side(-90, 47), 0).way(32, 11).way(31, 40);
        fields(m, 42, 25, -90, 110, { d1: 25, d2: 0 }); m.ore(47, 6, 5).ore(27, 25, 4.2, { density: 0.8 }).ore(26, 0, 4.4);
        m.gems(0, 14, 4).gems(0, 0, 3).ore(0, 36, 5).thing('CAOILD', 9, 26).thing('CAHOSP', 0, 47, { images: false }).thing('CAOILD', 10, 0);
        m.paint('dirt', band([[0, -60], [0, 60]], 9), 3);
        m.wood(band([[14, -58], [14, 58]], 3), 0.22).wood(disc(57, 40, 9), 0.35).wood(disc(58, 0, 4), 0.3);
        return m.speckle('lush', 0.25);
    } },
    dustbowl: { name: 'Dustbowl', players: 2, make(v) {
        const m = new Plan({ size: 67, sym: 'r2', base: 'sand', seed: 'dustbowl', variant: v });
        m.trees = treeNames('dry'); m.rimTrees = 0.06; m.stones = 0.012; m.loneTrees = 0.008; m.light = { ambient: 1.05, red: 1.08, green: 1.02, blue: 0.88 };
        m.start(-28, 12);
        m.high(oval(-6, -20, 9, 7), 1).way(-2, -12).high(oval(26, -28, 7, 6), 0.8).way(20, -25).high(oval(-32, -14, 5, 6), 0.6).way(-28, -20);
        fields(m, -28, 12, -8, 75, { d1: 19, d2: 17.5 }); m.gems(0, 0, 3.6).ore(8, -31, 4.8);
        m.track([[-8, 3], [0, 3], [0, -3], [8, -3]]).town({ p: [-2, 2], q: [-2, 2], kinds: ['CAFRMA', 'CAHSE05', 'CAHSE06', 'CAWT01', 'CABARN02'], fill: 0.6, trees: 0 });
        m.thing('CAOILD', 14, -12).thing('CAGAS01', 7, -9);
        m.paint('dirt', disc(0, 0, 12), 3).hill(disc(-12, 32, 6), 2);
        return m.speckle('dirt', 0.3, 7).wood(disc(-38, 30, 6), 0.12);
    } },
    goldst: { name: 'Gold Street', players: 6, make(v) {
        const m = new Plan({ size: 109, sym: 'd2', theater: 'urban', seed: 'gold', variant: v });
        m.start(55, 0).start(28, 48);
        // The main street of a rich town, with gold in every yard.
        streets(m, [-5, 0, 5], 9);
        city(m, 7);
        m.gems(10, 0, 2.2).gems(0, 11, 2.2).gems(0, 32, 3).gems(20, 28, 2.8).gems(33, 0, 3);
        m.ore(60, 18, 5.4).ore(47, 48, 5.4).ore(9, 52, 5.2);
        m.thing('CAOILD', 40, 17).thing('CAHOSP', 0, 61, { images: false }).thing('CAPARK03', 21, 0);
        m.wood(disc(62, 34, 6), 0.32).wood(disc(44, 30, 4), 0.3).hill(disc(64, 60, 8), 2);
        return m.speckle('lush', 0.25);
    } },
    grinder: { name: 'Grinder', players: 2, make(v) {
        const m = new Plan({ size: [73, 55], sym: 'r2', seed: 'grinder', variant: v });
        m.start(-33, 2);
        // Two tablelands leave only a narrow passage in the middle and a long way round.
        m.high(oval(4, -17, 10, 12), 0.6).way(14, -12).way(-5, -12).low(band([[-60, -34], [60, -34]], 4), 0);
        fields(m, -33, 2, -70, 80, { d1: 18.5, d2: 18 }); m.gems(0, 0, 3).gems(4, -18, 2.6).ore(26, -26, 4.4).thing('CABUNK01', 8, -5, { reach: 4 }).thing('CAOILD', -19, 18);
        m.paint('dirt', band([[-20, 0], [20, 0]], 5), 2);
        m.wood(disc(-42, 24, 7), 0.4).wood(disc(-16, -30, 5), 0.35).wood(disc(-16, 9, 3.5), 0.3).hill(disc(-44, -16, 4), 1);
        return m.speckle('lush', 0.22).speckle('dirt', 0.12);
    } },
    hailmary: { name: 'Hail Mary', players: 2, make(v) {
        const m = new Plan({ size: [100, 58], sym: 'r2', seed: 'hailmary', variant: v });
        m.start(-50, 0);
        // A field of a hundred yards: light and dark strips, the middle line and two end zones.
        for (let k = -3; k <= 3; k++) m.paint('lush', box(k * 14, 0, 3.6, 15, 0), 0.3);
        m.paint('dirt', disc(0, 0, 5), 0.4);
        fields(m, -50, 0, -58, 58, { d1: 19, d2: 19, r1: 5.2, r2: 5.2 }); m.gems(0, 0, 3.2).ore(-16, -24, 4.6).thing('CAOILD', -8, 25).thing('CABUNK01', -20, 6);
        m.high(oval(22, -21, 8, 6), 0.6).way(16, -17).high(oval(-36, 26, 0, 0), 0);
        m.wood(band([[-70, -33], [70, -33]], 6), 0.4).wood(band([[-70, 33], [70, 33]], 6), 0.4).wood(disc(-28, 20, 4), 0.4);
        m.thing('LT_SGN01', -26, -15).thing('LT_SGN01', 0, -16);
        return m;
    } },
    hills: { name: 'Hill Showdown', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', seed: 'hills', variant: v });
        m.start(38, 36);
        for (const [s, t, r, top] of [[0, 0, 11, 3], [26, 6, 8, 3], [12, 34, 7, 2], [48, 12, 6, 2], [44, 54, 5, 2], [16, 20, 5, 2], [30, -18, 5, 1]]) m.hill(disc(s, t, r), top, { slope: 2.6 });
        fields(m, 38, 36, 180, -70); m.gems(26, -6, 2.8).gems(9, -14, 2.4).thing('CAOILD', 20, -32).thing('CAFARM06', 4, 48);
        m.high(box(30, 14, 0, 0, 45), 0);
        m.wood(disc(24, 54, 7), 0.4).wood(disc(54, -4, 6), 0.4).wood(ring(18, 34), 0.1);
        return m.speckle('lush', 0.4);
    } },
};
void wedge; void side; void any; void city;
