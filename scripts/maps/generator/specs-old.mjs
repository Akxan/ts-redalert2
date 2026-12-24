// Maps that were only flat ground with a painted preview. (s, t) count from the middle in cells, s to the right and t down on the screen.
import { any, at, band, cliffs, both, box, disc, HOUSES, not, oval, Plan, ring, side, treeNames, wedge } from './plan.mjs';
import { acre, barrels, city, fields, near, pond, ranch, streets } from './kit.mjs';

export const OLD = {
    mp01t4: { name: 'South Pacific', players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'r4', seed: 'southpacific', variant: v });
        m.trees = [...treeNames('island'), ...treeNames('jungle')];
        // An atoll: four islands around a lagoon, sand banks lead to the one in the middle.
        m.sea(() => 30, 0).land(ring(19, 47), 2.6);
        m.sea(oval(39, 39, 14, 9, 45), 1.4).land(disc(0, 0, 8), 1.2).land(band([[0, 0], [22, 5]], 3.6), 0.4).beach(3.6);
        m.start(37, 4, { r: 10.5 });
        m.ore(32, -14, 5.2).ore(24, 22, 4.8).gems(0, 0, 3.6).thing('CAOILD', 46, 11, { gap: 0 }).thing('CAFARM06', 12, 44, { gap: 0 }).thing('CAHSE05', 44, -10).thing('CAHSE06', 42, -14);
        m.wood(ring(40, 60), 0.3).wood(ring(18, 28), 0.16).wood(disc(0, 0, 9), 0.2);
        return m.speckle('lush', 0.4);
    } },
    mp02t2: { name: 'Island Rivals', players: 2, make(v) {
        const m = new Plan({ size: 73, sym: 'r2', seed: 'rivals', variant: v });
        m.trees = treeNames('island');
        m.sea(() => 30, 0).land(oval(-25, -3, 18, 31, 8), 2.6).land(disc(0, 0, 5.4), 0.6).land(disc(2, -33, 4.6), 0.6).beach(3.4);
        m.start(-27, -4, { r: 10.5 });
        m.road([[-8, 0], [8, 0]]);
        m.ore(-27, -24, 5.2).ore(-23, 16, 5).ore(-13, -14, 3.8, { density: 0.8 }).gems(1, -5, 2.2, { drill: false }).thing('CAOILD', 2, -33, { gap: 0 }).thing('CAOILD', -38, 8, { gap: 0 }).thing('CAFARM06', -20, 28, { gap: 0 });
        m.wood(oval(-38, -6, 6, 24), 0.32).wood(disc(-28, 28, 7), 0.3);
        return m.speckle('lush', 0.36);
    } },
    mp05t4: { name: 'Heartland', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'd2', seed: 'heartland', variant: v });
        m.trees = treeNames('leafy');
        m.speckle('lush', 0.36).start(38, 32);
        // Two country roads meet in a small town between corn fields.
        m.road([[-14, 0], [14, 0]]).road([[0, -14], [0, 14]]);
        if (v !== 'du') m.town({ p: [-4, 4], q: [-4, 4], kinds: HOUSES.suburb, fill: 0.8 }).thing('CATEXS01', 7, 0);
        acre(m, 25, 5, 5, 5, 'x'); acre(m, 14, 34, 6, 5, 'y');
        fields(m, 38, 32, -65, 155, { d1: 19, d2: 18 }); m.gems(0, 24, 3).ore(0, 44, 4.6);
        m.thing('CAFARM02', 33, 5).thing('CAFARM02', 33, 2).thing('CAFARM01', 34, 11).thing('CABARN02', 12, 43).thing('CAOILD', 18, 22).thing('CAHOSP', 0, -36, { images: false, reach: 9 });
        m.hill(disc(53, 0, 6), 2).hill(disc(24, 47, 5), 2).wood(disc(52, 47, 9), 0.36).wood(disc(26, 47, 6), 0.35).wood(disc(48, 2, 6), 0.3);
        return m;
    } },
    mp06t2: { name: 'City Under Siege', players: 2, make(v) {
        const m = new Plan({ size: 70, sym: 'r2', seed: 'citysiege', variant: v });
        m.trees = treeNames('street');
        m.start(-31, 6);
        streets(m, [-4, 0, 4], 5); m.road([[4, 0], [12, 0]]).road([[0, 4], [0, 12]]);
        city(m, 5);
        m.thing('CAHOSP', 0, -29, { reach: 7 }).thing('CABUNK01', -20, 6).thing('CABUNK02', -14, -16).thing('CAOILD', -19, 19);
        fields(m, -31, 6, -75, 78, { d1: 19, d2: 19 }); m.gems(-17, -21, 2.8).ore(12, 35, 4.8);
        m.hill(disc(-40, -26, 6), 2).wood(disc(-38, -28, 9), 0.36).wood(disc(-8, 38, 5), 0.35).wood(disc(18, -36, 5), 0.3);
        return m.speckle('lush', 0.26);
    } },
    mp08t2: { name: 'Lake Clash', players: 2, make(v) {
        const m = new Plan({ size: 70, sym: 'r2', seed: 'lakeclash', variant: v });
        m.trees = treeNames('leafy');
        m.sea(oval(0, 0, 25, 17, -28), 2.4).land(disc(0, 0, 6.4), 0.8);
        m.start(-27, -20);
        m.track([[-9, 0], [9, 0]]);
        m.ore(-9, -30, 5.4).ore(-37, -4, 4.8).gems(0, 0, 2.6, { drill: false, wells: 0 }).ore(-22, 24, 5).thing('CAOILD', -33, 12).thing('CAOILD', 10, -27).thing('CAFARM06', -10, 22, { gap: 0 });
        m.thing('CAHSE05', -25, 3).thing('CAHSE06', -23, 6).thing('CAFRMA', -28, 5);
        m.high(oval(-36, 28, 7, 6), 0.6).way(-30, 24).wood(ring(21, 32), 0.22).wood(disc(-40, 24, 5), 0.3).wood(disc(8, -38, 7), 0.4).hill(disc(-42, -32, 6), 2);
        return m.speckle('lush', 0.42).beach(1.6);
    } },
    mp09t3: { name: 'Island War', players: 3, make(v) {
        const m = new Plan({ size: 82, sym: 'r3', seed: 'islandwar', variant: v });
        m.trees = [...treeNames('island'), ...treeNames('leafy')];
        // Three islands around a fourth one, sand banks between them.
        m.sea(() => 30, 0).land(oval(0, 33, 24, 15.5), 2.2).land(disc(0, 0, 11), 1.6).land(band([[0, 0], [0, 30]], 5), 0.5).land(disc(...at(30, 38), 6), 0.8).land(band([at(66, 34), at(30, 38), at(-6, 34)], 4.6), 0.4).beach(3.4);
        m.start(0, 34, { r: 10.5 });
        m.ore(-17, 31, 5.2).ore(17, 31, 5.2).gems(0, 0, 4).thing('CAOILD', ...at(30, 39), { gap: 0 }).thing('CAOILD', 3, 12, { gap: 0 }).thing('CAFARM06', 21, 40, { gap: 0 });
        m.wood(band([[-20, 44], [0, 47], [20, 44]], 5), 0.4).wood(disc(0, 0, 12), 0.2).wood(disc(...at(30, 38), 6), 0.08);
        return m.speckle('lush', 0.38);
    } },
    mp10s4: { name: 'Depth Charge', players: 4, naval: true, make(v) {
        const m = new Plan({ size: 94, sym: 'r4', theater: 'snow', seed: 'depth', variant: v });
        // A deep sea in the middle and four fjords that cut the coast into four pieces.
        m.sea(disc(0, 0, 32), 3).sea(band([[28, 0], [48, 3], [80, -4]], [8, 4.4, 5]), 1.2).land(disc(0, 0, 5.4), 0.8).land(disc(18, 8, 3.6), 0.6);
        m.start(31, 30, { r: 10.5 });
        m.track([[12, -18], [12, -5]]);
        m.ore(18, 45, 5.2).ore(47, 22, 5.2).gems(45, 45, 2.8).thing('CAOILD', 0, 0, { images: false, gap: 0 }).thing('CAOILD', 53, 31).thing('CAFARM06', 36, 12, { gap: 0, reach: 6 });
        m.hill(disc(54, 50, 7), 2).wood(disc(52, 50, 9), 0.4).wood(ring(34, 60), 0.12);
        for (const [n, s, t] of [['ICE01', 25, 5], ['ICE02', 22, 20], ['ICE03', 9, 24]]) m.thing(n, s, t);
        return m.speckle('lush', 0.2).speckle('sand', 0.08);
    } },
    mp11t2: { name: 'Tight Squeeze', players: 2, make(v) {
        const m = new Plan({ size: 67, sym: 'r2', seed: 'squeeze', variant: v });
        m.trees = [...treeNames('mixed')];
        // The sea leaves only a narrow neck of land.
        m.sea(any(oval(5, -31, 23, 21), side(-90, 40)), 2.2).beach(3.2);
        m.start(-29, 3, { r: 11 });
        m.road([[-8, 0], [8, 0]]);
        m.high(box(-9, -2, 4, 4, 45), 0);
        m.ore(-31, 22, 5).ore(-16, 17, 4.8).ore(-32, -17, 4.8, { density: 0.8 }).gems(0, 0, 3).thing('CABUNK01', -5, 6).thing('CAOILD', -14, -9).thing('CAFARM06', -20, -26, { gap: 0, reach: 6 });
        m.wood(disc(-39, 14, 5), 0.4).wood(disc(-8, 27, 4), 0.3).hill(disc(-41, -6, 4), 1);
        return m.speckle('lush', 0.3);
    } },
    mp12s4: { name: 'Lake Blitzen', players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'r2', theater: 'snow', seed: 'blitzen', variant: v });
        m.sea(any(oval(-12, -4, 24, 13, 15), oval(12, 4, 24, 13, 15)), 2.4).land(disc(0, 0, 7), 1).land(disc(-22, -6, 4), 0.6);
        m.start(-36, 29).start(24, 40);
        m.road([[0, -11], [0, 11]]).track([[-13, 6], [-6, 6]]);
        fields(m, -36, 29, -40, 60, { d1: 20, d2: 18, r2: 5.3 }); fields(m, 24, 40, 10, 170, { d1: 18, d2: 17.5 }); m.gems(0, 0, 2.8).gems(-46, -2, 2.6).gems(42, 24, 2.4);
        m.thing('CAHSE02', -4, 30).thing('CAHSE05', 2, 34).thing('CAFRMA', -7, 27).thing('CAOILD', 12, 27).thing('CAOILD', -22, -6, { gap: 0 }).thing('CAWT01', 3, 29);
        for (const [n, s, t] of [['ICE01', -10, 6], ['ICE04', -30, 2], ['ICE02', 12, -4]]) m.thing(n, s, t);
        m.high(oval(50, 42, 7, 8), 0.6).way(44, 38).wood(ring(28, 40), 0.12).wood(ring(52, 80), 0.32).hill(disc(-6, 50, 6), 2);
        return m.speckle('lush', 0.2).speckle('sand', 0.06);
    } },
    mp13s4: { name: 'Montana DMZ', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'd2', theater: 'snow', seed: 'montana', variant: v });
        m.start(32, 35);
        // A strip that belongs to nobody, between two fences with guarded gates.
        m.fenceLine([[-52, 11], [52, 11]], { id: 241, gates: [12, 52, 92], gate: 4 }).paint('dirt', box(0, 0, 60, 8), 1.6);
        m.thing('CABUNK01', 6, 15).thing('CABUNK02', 46, 15).thing('SPKR01', 8, 9).thing('CAOILD', 24, 0);
        if (v !== 'du') m.thing('CAHOSP', 0, 0, { images: false });
        fields(m, 32, 35, -5, 180, { d1: 19, d2: 19 }); m.gems(43, 0, 2.6).gems(0, 46, 2.8).ore(12, 20, 4.4, { density: 0.8 });
        m.high(oval(0, 33, 7, 6), 0.4).wood(oval(0, 33, 6, 5), 0.3).wood(disc(50, 50, 9), 0.4).wood(disc(18, 50, 6), 0.4).hill(disc(52, 50, 6), 2);
        return m.speckle('lush', 0.2);
    } },
    mp14t2: { name: 'El Dorado', players: 2, make(v) {
        const m = new Plan({ size: 70, sym: 'r2', seed: 'eldorado', variant: v });
        m.trees = treeNames('jungle'); m.loneTrees = 0.03;
        // The golden city lies on a tableland between two arms of the river.
        m.sea(any(band([[-60, 20], [-34, 16], [-12, 21], [6, 28], [14, 60]], [6, 5, 4.6, 5, 7])), 1.4);
        m.start(-31, -8);
        m.high(box(0, 0, 9, 9, 45), 0).way(-6, 6, { wide: 2 }).gems(0, 0, 4.4).gems(-5, -5, 2, { drill: false, wells: 0 });
        m.track([[-4, 7], [-4, 16]]);
        fields(m, -31, -8, -62, 40, { d1: 19, d2: 18 }); m.ore(-26, 32, 5).thing('CAOILD', -11, -22).thing('CATEXS01', 0, 11, { reach: 3 });
        m.wood(ring(15, 25), 0.1).wood(disc(-40, 32, 8), 0.45).wood(disc(-12, -36, 7), 0.45).wood(disc(8, -28, 5), 0.4).hill(disc(-42, -28, 6), 2);
        return m.speckle('lush', 0.42).beach(1.4, 'dirt');
    } },
    mp16s4: { name: 'Snow Life', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', theater: 'snow', seed: 'snowlife', variant: v });
        m.start(38, -33);
        m.sea(oval(24, 3, 7, 5), 1.2).sea(disc(47, 30, 4.8), 1);
        m.track([[0, 0], [15, 0]]);
        m.town({ p: [3, 9], q: [-3, 3], kinds: HOUSES.village, fill: 0.35 });
        fields(m, 38, -33, 85, 185, { d1: 18.5, d2: 18.5 }); m.gems(0, 0, 3.4).gems(12, 28, 2.6).thing('CAOILD', 29, 16).thing('CAFRMA', 10, 36);
        m.high(oval(8, 47, 7, 6), 0.8).way(8, 40).wood(ring(12, 26), 0.16).wood(disc(52, 6, 5), 0.4).wood(disc(50, 50, 10), 0.4).wood(disc(28, 40, 6), 0.36);
        return m.speckle('lush', 0.24).speckle('dirt', 0.1);
    } },
    mp17t6: { name: 'Malibu Cliffs', players: 6, make(v) {
        const m = new Plan({ size: 109, sym: 'd2', seed: 'malibu', variant: v });
        m.trees = [...treeNames('street'), ...treeNames('island')];
        // The land lies high above two long beaches, a canyon opens in its middle.
        m.sea(side(90, 57), 2.4).beach(6);
        m.high(cliffs(36, 26), 0);
        if (v === 'du') { m.isMiddleHigh = true; m.ore(35, 0, 5); }
        else m.low(box(0, 0, 13, 13, 45), 0.4).way(10, 10).thing('CAOILD', 11, 0);
        m.start(54, 0, { up: true }).start(28, 28, { up: true });
        m.way(6, 44).way(45, 44);
        m.ore(66, 14, 4.4, { wells: 3 }).ore(45, 34, 4.6).ore(10, 29, 5.4).gems(0, 0, v === 'du' ? 0 : 4.4).gems(30, 52, 2.6).gems(0, 51, 2.6);
        m.thing('CAHSE01', 20, 51).thing('CAHSE04', 38, 51).thing('CAHSE02', 60, 51).thing('CAFARM06', 68, 52, { gap: 0 }).thing('CAPARK03', 8, 51, { gap: 0 });
        m.wood(disc(64, 34, 6), 0.36).wood(disc(30, 10, 4), 0.3);
        return m.speckle('lush', 0.3);
    } },
    mp18s3: { name: 'Cold War', players: 3, make(v) {
        const m = new Plan({ size: 82, sym: v === 'du' ? 'r4' : 'r3', theater: 'snow', seed: 'coldwar', variant: v });
        if (v === 'du') {
            // Four camps for four, a frozen river between each two of them.
            m.start(...at(45, 42)).sea(band([at(0, 25), at(4, 38), at(-3, 60), at(0, 90)], [4.6, 4.2, 5, 6]), 1.2).road([[-14, -9], [-3, -9]]);
            fields(m, ...at(45, 42), -20, 110, { d1: 18, d2: 18 }); m.gems(...at(45, 23), 2.8).gems(...at(24, 50), 2.4).thing('CAOILD', ...at(66, 27)).thing('CABUNK01', ...at(14, 29)).thing('CAIND01', ...at(68, 51), { reach: 9 });
            return m.wood(ring(50, 70), 0.34).hill(disc(...at(45, 62), 6), 2).speckle('lush', 0.2).speckle('dirt', 0.12);
        }
        m.start(...at(90, 35));
        // Three rivers from one lake part three powers, each has a bridge.
        m.sea(disc(0, 0, 9), 1.4).land(disc(0, 0, 3.6), 0.3);
        m.sea(band([at(30, 6), at(26, 24), at(34, 44), at(29, 80)], [5, 4.4, 5, 6]), 1.2);
        m.road([[-14, -8], [-2, -8]], { images: false }).road([[10, -9], [10, 5]], { images: false }).road([[-9, 10], [5, 10]], { images: false });
        fields(m, ...at(90, 35), 15, 165, { d1: 18, d2: 18 }); m.gems(...at(90, 15), 2.8).gems(...at(66, 47), 2.4).thing('CAOILD', ...at(112, 24)).thing('CABUNK01', ...at(48, 27)).thing('CABUNK02', ...at(12, 27)).thing('CAIND01', ...at(115, 47), { reach: 9 });
        m.wood(ring(46, 66), 0.34).hill(disc(...at(90, 54), 6), 2);
        return m.speckle('lush', 0.2).speckle('dirt', 0.12);
    } },
    mp19t4: { name: 'California Freeway', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r2', seed: 'freeway', variant: v });
        m.trees = [...treeNames('street'), ...treeNames('dry')];
        // Two carriageways from edge to edge, with a crossing and a town at the junction.
        m.road([[-20, 1], [20, 1]]).road([[0, -10], [0, 10]]).road([[-7, 6], [7, 6]]);
        m.start(-38, 18).start(17, 38);
        m.town({ p: [-6, 6], q: [3, 9], kinds: [...HOUSES.suburb, 'CACHIG04'], fill: 0.75 }).thing('CAGAS01', 28, 14).thing('CAGAS01', -13, -5);
        fields(m, -38, 18, -70, 80, { d1: 18.5, d2: 18.5 }); fields(m, 17, 38, 5, 175, { d1: 18, d2: 18 }); m.gems(-24, 2, 2.6).gems(32, 24, 2.6).thing('CAOILD', -20, 26).thing('CAOILD', 40, 14);
        m.high(oval(48, 40, 7, 7), 0.6).way(42, 37).hill(disc(-46, 44, 7), 2).wood(disc(-44, 44, 9), 0.36).wood(disc(-4, 48, 5), 0.3).wood(disc(52, 24, 5), 0.3);
        return m.speckle('lush', 0.22).speckle('sand', 0.08);
    } },
    mp20t6: { name: 'Wild Theatre', players: 6, naval: true, make(v) {
        const m = new Plan({ size: 112, sym: 'd2', seed: 'wild', variant: v });
        m.trees = [...treeNames('jungle'), ...treeNames('mixed')]; m.loneTrees = 0.02;
        // A ragged inland sea that comes close to every camp.
        m.sea(any(oval(0, 0, 40, 25), oval(23, 21, 13, 11)), 3).land(oval(0, 0, 11, 7), 1.4).land(disc(24, 4, 4), 0.8);
        m.start(55, 0, { r: 10.5 }).start(29, 45, { r: 10.5 });
        m.ore(62, 17, 5.6).ore(47, 36, 5).ore(11, 47, 5).gems(0, 36, 2.6).thing('CAOILD', 0, 0, { images: false }).thing('CAAIRP', 0, 47, { reach: 5 }).thing('CAOILD', 51, 20);
        m.high(oval(62, 48, 9, 8), 0.8).way(55, 44).hill(disc(14, 63, 6), 2).wood(ring(40, 60), 0.05).wood(disc(66, 32, 7), 0.4).wood(disc(44, 60, 8), 0.4).wood(disc(0, 0, 11), 0.3);
        return m.speckle('lush', 0.42).speckle('dirt', 0.08).beach(1.8);
    } },
    mp21s2: { name: 'Alaskan Oil Fields', players: 2, naval: true, make(v) {
        const m = new Plan({ size: 73, sym: 'r2', theater: 'snow', seed: 'alaska', variant: v });
        // Two shores of one bay, the oil lies everywhere: on land, on islands and under the ice.
        m.sea(any(oval(0, 0, 27, 13, 50), oval(14, -20, 17, 12)), 1.8).land(disc(0, 0, 5), 0.8).land(disc(15, -22, 4.4), 0.6);
        m.start(-27, -10, { r: 10.5 });
        m.ore(-31, 10, 5).ore(-34, -28, 4.8).gems(-14, 36, 2.6);
        for (const [s, t] of [[-41, -2], [-40, 22], [-20, -30], [-31, 34]]) m.thing('CAOILD', s, t);
        m.thing('CAOILD', 15, -22, { gap: 0 }).thing('CAIND01', -6, -36, { reach: 7 }).thing('ICE01', 7, -18).thing('ICE03', 22, -26).thing('CAHSE05', -39, 6);
        m.wood(disc(-42, 34, 8), 0.4).wood(disc(-44, -16, 5), 0.36).hill(disc(-44, 38, 6), 2);
        return m.speckle('lush', 0.2).speckle('dirt', 0.12);
    } },
    mp22s8: { name: 'Arctic Circle', players: 8, naval: true, make(v) {
        const m = new Plan({ size: 127, sym: 'd4', theater: 'snow', seed: 'arctic', variant: v });
        // The polar sea in the middle, with a wreath of eight camps around it.
        m.sea(disc(0, 0, 46), 3.4).land(disc(0, 0, 10), 1).land(disc(...at(22.5, 27), 4), 0.8).land(disc(...at(0, 38), 3.4), 0.5);
        m.start(...at(22.5, 60), { r: 10.5 });
        m.ore(...at(5, 66), 5).ore(...at(39, 68), 5.2).gems(...at(45, 56), 3).gems(...at(22.5, 80), 2.6).thing('CAOILD', ...at(0, 53), { gap: 0 }).thing('CAOILD', ...at(22.5, 27), { gap: 0 }).thing('CAHOSP', 0, 0, { images: false, gap: 0 });
        m.high(disc(...at(45, 80), 9), 0.8).way(...at(45, 72), { wide: 3 }).wood(disc(...at(45, 82), 10), 0.3).wood(disc(...at(33, 79), 5), 0.4).wood(disc(...at(11, 79), 5), 0.36);
        for (const [n, s, t] of [['ICE01', ...at(12, 18)], ['ICE02', ...at(33, 33)], ['ICE03', ...at(8, 30)]]) m.thing(n, s, t);
        return m.speckle('lush', 0.16);
    } },
    mp23t4: { name: 'Face Down', players: 4, naval: true, make(v) {
        const m = new Plan({ size: 97, sym: 'd2', seed: 'facedown', variant: v });
        m.trees = treeNames('mixed');
        // Two long islands face each other, all roads meet on the one between them.
        m.sea(() => 30, 0).land(any(oval(36, 24, 19, 24), oval(36, -24, 19, 24)), 2.4).land(disc(0, 0, 11), 1.6).beach(3.6);
        m.start(33, 27, { r: 10.5 });
        m.road([[-12, 0], [12, 0]]).road([[0, -12], [0, 12]]);
        m.ore(47, 14, 5).ore(37, 44, 4.8).ore(30, 9, 4.4, { density: 0.8 }).gems(0, 6, 2.8).thing('CAOILD', 52, 34, { gap: 0 }).thing('CABUNK01', 8, 0, { gap: 0 }).thing('CAFARM06', 48, 36, { gap: 0, reach: 6 });
        m.wood(disc(50, 27, 6), 0.35).wood(ring(48, 66), 0.2).wood(disc(0, 0, 12), 0.14).hill(disc(40, 0, 0), 0);
        return m.speckle('lush', 0.34);
    } },
    mp24du: { name: 'Ore Fields', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', seed: 'orefields', variant: v });
        // Four rich valleys around the place where everybody arrives.
        m.start(38, 34);
        m.high(oval(33, -4, 6, 9), 0.8).way(26, -8).way(38, 4);
        fields(m, 38, 34, 180, -70, { d1: 19, d2: 18, r1: 6.6, r2: 6 }); m.ore(47, 47, 5).gems(33, -4, 3).ore(24, 14, 4.6).thing('CAOILD', 20, 32).thing('CAOILD', 50, 8);
        m.paint('dirt', disc(20, 34, 9), 3).paint('dirt', disc(44, 16, 8), 3).hill(disc(52, -20, 5), 2).wood(disc(8, 50, 6), 0.36).wood(disc(54, 34, 5), 0.36).wood(ring(18, 28), 0.08);
        return m.speckle('lush', 0.26).speckle('dirt', 0.1);
    } },
    mp25t6: { name: 'Defence Zone', players: 6, make(v) {
        const m = new Plan({ size: 112, sym: 'd2', seed: 'defence', variant: v });
        m.trees = treeNames('firs');
        // Every camp has its back to a rock wall and a bunker line in front.
        m.start(56, 0).start(28, 47);
        if (v !== 'du') m.high(box(0, 0, 9, 9, 45), 0).way(9, 9, { wide: 1 }).gems(0, 0, 4);
        m.high(oval(31, 21, 8, 5, -30), 0.8).way(26, 16).high(oval(62, 40, 9, 9), 1).way(56, 36).high(oval(0, 57, 8, 6), 0.8).way(6, 50, { wide: 1 });
        m.ore(65, 17, 5.2).ore(47, 50, 5.4).ore(9, 42, 5).gems(31, 21, 2.4).gems(62, 42, 2.8);
        m.thing('CABUNK01', 40, 6).thing('CABUNK02', 17, 33).thing('CABUNK01', 33, 33).thing('CAOILD', 40, 0).thing('CAOILD', 0, 30).thing('CAMISC01', 38, 9, { gap: 0 });
        m.fenceLine([[41, -10], [41, 10]], { id: 203, gates: [0, 10, 20], gate: 2.6 });
        m.wood(ring(70, 100), 0.3).wood(disc(42, 60, 6), 0.35).wood(disc(15, 20, 5), 0.3);
        return m.speckle('lush', 0.24).speckle('dirt', 0.1);
    } },
    mp26s6: { name: 'Bering Strait', players: 6, naval: true, make(v) {
        const m = new Plan({ size: 115, sym: 'd2', theater: 'snow', seed: 'bering', variant: v });
        // Two continents, the strait between them, and one bridge of ice.
        m.sea(() => 30, 0).land(any(oval(46, 0, 22, 32), oval(47, 38, 21, 26)), 2.6).land(band([[-30, 0], [30, 0]], 6.6), 0.8).land(disc(0, 0, 10), 1.2).clearing(14, 0, 5).clearing(22, 0, 5);
        m.start(56, 0, { r: 10.5 }).start(40, 41, { r: 10.5 });
        m.ore(47, 17, 5.2).ore(59, 43, 5).ore(47, 60, 4.6).gems(0, 0, 3.6).gems(36, 0, 2.6).thing('CAOILD', 60, 24).thing('CAIND01', 36, 14, { reach: 6 }).thing('CAFARM06', 30, 30, { gap: 0 });
        m.wood(disc(62, 20, 5), 0.32).wood(disc(31, 58, 6), 0.4);
        for (const [n, s, t] of [['ICE01', 10, 24], ['ICE02', 6, 40], ['ICE03', 14, 56]]) m.thing(n, s, t);
        return m.speckle('lush', 0.18).speckle('sand', 0.06);
    } },
    mp27t8: { name: 'The Long March', players: 8, make(v) {
        const m = new Plan({ size: 124, sym: 'd4', seed: 'longmarch', variant: v });
        m.trees = [...treeNames('firs'), ...treeNames('leafy')];
        // A river bends around the heart of the land. Four chain bridges cross it, four fords, and mountains behind.
        m.start(...at(22.5, 66));
        m.sea(both(ring(27, 34), not(wedge(0, 9))), 1).road([[7, 0], [14, 0]], {}).road([[-7, -7], [7, -7], [7, 7]]);
        if (v !== 'du') m.high(box(0, 0, 9, 9, 45), 0).way(9, 9, { wide: 3 });
        m.gems(0, 0, 4.4).gems(...at(0, 45), 2.8).gems(...at(45, 54), 3);
        m.ore(...at(8, 55), 5.2).ore(...at(38, 60), 5).ore(...at(0, 74), 4.6, { density: 0.8 }).thing('CAOILD', ...at(45, 66)).thing('CAFRMA', ...at(27, 42)).thing('CAFARM01', ...at(18, 43)).thing('CABUNK01', ...at(10, 24));
        m.high(disc(...at(45, 84), 11), 1).way(...at(45, 74), { wide: 3 }).wood(disc(...at(45, 84), 10), 0.24).wood(ring(36, 42), 0.12).wood(disc(...at(33, 78), 6), 0.4).wood(disc(...at(10, 79), 5), 0.36);
        return m.speckle('lush', 0.24);
    } },
    mp29u2: { name: 'Firing Line', players: 2, make(v) {
        const m = new Plan({ size: 70, sym: 'r2', theater: 'urban', seed: 'firingline', variant: v });
        // The front runs along the river through the middle of a town.
        m.sea(band([[-80, 28], [-42, 13], [-18, 8], [0, 0], [18, -8], [42, -13], [80, -28]], [6, 5, 5, 5, 5, 5, 6]), 1);
        m.start(-29, -20);
        m.road([[-7, 0], [7, 0]]).road([[-5, -9], [-5, 4]]).track([[-9, 11], [-2, 11]]);
        m.town({ p: [-7, -2], q: [-9, 4], kinds: HOUSES.city, fill: 0.85 });
        m.ore(-44, -14, 4.6).ore(-34, -2, 4.8).ore(-19, -36, 5.2).gems(8, -34, 2.8).thing('CAOILD', -18, 1).thing('CAOILD', 30, -26).thing('CABUNK01', 4, -12).thing('CAHOSP', 21, -34, { reach: 6 });
        m.wood(disc(-42, -34, 7), 0.35).wood(disc(-42, 2, 5), 0.3).wood(disc(38, -34, 6), 0.35);
        return m.speckle('lush', 0.24);
    } },
    mp30s6: { name: 'Siberian Wastes', players: 6, naval: true, make(v) {
        const m = new Plan({ size: 112, sym: 'd2', theater: 'snow', seed: 'wastes', variant: v });
        // Endless white land with fjords from all sides.
        m.sea(any(not(oval(0, 0, 66, 61)), band([[44, 60], [42, 46], [47, 33]], [11, 7, 3.4]), band([[0, 66], [0, 50]], [12, 6]), band([[30, 6], [21, 4], [0, 0]], [2, 4, 5])), 2.4);
        m.start(51, 0, { r: 10.5 }).start(24, 45, { r: 10.5 });
        m.ore(50, 19, 5.1, { wells: 2 }).ore(37, 31, 4.8).ore(9, 34, 5).gems(20, 18, 3).gems(0, 20, 2.8).thing('CAOILD', 29, 26).thing('CAIND01', 8, 14, { reach: 6 }).thing('CAOILD', 60, 13, { gap: 0 });
        m.wood(oval(30, 18, 6, 4), 0.3).wood(disc(12, 25, 6), 0.35).wood(ring(56, 70), 0.24).hill(disc(20, 30, 5), 2);
        return m.speckle('lush', 0.22).speckle('dirt', 0.12);
    } },
    mp31s2: { name: 'Rescue Operation', players: 2, naval: true, make(v) {
        const m = new Plan({ size: 73, sym: 'r2', theater: 'snow', seed: 'rescue', variant: v });
        // A hospital on an island, in a lake: only boats and helicopters get there.
        m.sea(any(band([[12, -25], [9, -12], [-9, 12], [-12, 25]], [7, 8, 8, 7]), disc(0, 0, 18)), 1.8).land(disc(0, 0, 9), 0.8);
        m.start(-32, -4, { r: 10.5 });
        m.thing('CAHOSP', 0, 0, { images: false, gap: 0 }).thing('CABUNK01', -21, -26).thing('CABUNK02', -25, 20).gems(-6, -30, 2.6).ore(-32, -23, 5.2).ore(-34, 15, 5).ore(-22, 32, 4.6).thing('CAOILD', -40, -30).thing('CAOILD', -18, -34);
        m.wood(disc(-42, 32, 8), 0.4).wood(disc(-46, -12, 4), 0.36).wood(disc(0, 0, 9), 0.16).hill(disc(-44, 34, 6), 2).thing('ICE01', -14, 6).thing('ICE02', 6, -24);
        return m.speckle('lush', 0.2).speckle('sand', 0.06);
    } },
    mp32s8: { name: 'Frozen Land', players: 8, make(v) {
        const m = new Plan({ size: 124, sym: 'd4', theater: 'snow', seed: 'frozen', variant: v });
        m.start(...at(22.5, 66));
        // Woods and frozen ponds, four long tablelands with a view over everything.
        if (v !== 'du') m.sea(disc(0, 0, 10), 1.6).thing('ICE01', 4, 2);
        m.sea(oval(...at(0, 34), 6, 8), 1.2).high(box(...at(45, 39), 7, 13, 45), 0.4).way(...at(45, 47), { wide: 3 }).way(...at(45, 31), { wide: 3 });
        m.gems(...at(45, 39), 3).gems(...at(0, 22), 2.6).gems(...at(22.5, 81), 2.4);
        m.ore(...at(8, 54), 5.2).ore(...at(38, 61), 5).ore(...at(0, 74), 4.6, { density: 0.8 }).thing('CAOILD', ...at(45, 60)).thing('CAHSE02', ...at(14, 40)).thing('CAFRMA', ...at(20, 38)).thing('CABUNK01', ...at(24, 26));
        m.wood(disc(...at(45, 80), 12), 0.4).wood(disc(...at(0, 45), 4), 0.4).wood(ring(14, 26), 0.1).wood(disc(...at(11, 79), 5), 0.36).hill(disc(...at(45, 78), 8), 2);
        return m.speckle('lush', 0.22).speckle('dirt', 0.1);
    } },
    mp34u4: { name: 'DC Uprising', players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'd2', theater: 'urban', seed: 'uprising', variant: v });
        m.start(41, 30);
        // The old centre between two arms of a river, all its streets lead to the hospital in the middle.
        streets(m, [-4, 4], 8); m.road([[2, 0], [13, 0]]);
        city(m, 7, { kinds: [...HOUSES.city, 'CAWASH03', 'CAWASH03'] });
        m.sea(oval(46, 0, 11, 9), 1.6).thing('CAHOSP', 0, 0, { images: false }).thing('CAPARK03', 0, 23);
        m.ore(23, 41, 5.2).ore(54, 17, 5).gems(0, 37, 3).gems(31, 7, 2.4).ore(0, 48, 4.6).thing('CAOILD', 33, 13).thing('CABUNK01', 27, 27).thing('CABUNK02', 30, 24);
        m.wood(disc(54, 48, 8), 0.34).wood(disc(14, 52, 5), 0.3).hill(disc(56, 50, 6), 2);
        return m.speckle('lush', 0.24);
    } },
    tn01t2: { name: 'Tournament A', players: 2, make(v) {
        const m = new Plan({ size: 67, sym: 'r2', seed: 'tourneya', variant: v });
        m.trees = treeNames('mixed');
        m.start(-28, -14);
        m.high(box(4, 18, 6, 9, 45), 0).way(-4, 15).way(10, 26, { wide: 1 }).high(oval(-10, -10, 0, 0), 0);
        fields(m, -28, -14, -8, 92, { d1: 19, d2: 18 }); m.gems(0, 0, 3).gems(3, 18, 2.4).ore(18, -28, 5).thing('CAOILD', -12, 0).thing('CAOILD', -2, -28).thing('CABUNK01', -9, 9);
        m.hill(disc(-38, 22, 6), 2).wood(disc(-36, 24, 8), 0.34).wood(disc(-12, 34, 5), 0.32).wood(disc(-2, -14, 3), 0.3);
        return m.speckle('lush', 0.28);
    } },
    tn04t2: { name: 'Tournament B', players: 2, make(v) {
        const m = new Plan({ size: 67, sym: 'r2', seed: 'tourneyb', variant: v });
        m.trees = treeNames('leafy');
        // One river, one bridge in the middle and a ford at each end.
        m.sea(band([[-30, 9], [-15, 7], [0, 0], [15, -7], [30, -9]], [4.6, 5.6, 5, 5.6, 4.6]), 1);
        m.start(-14, -27);
        m.road([[-6, 0], [6, 0]]);
        m.ore(-32, -21, 5.2).ore(5, -31, 5).gems(-36, 0, 2.8).ore(24, -26, 4.8).thing('CAOILD', -22, -5).thing('CAOILD', 12, -20).thing('CABUNK01', -4, -13);
        m.wood(disc(-38, -34, 6), 0.36).wood(disc(16, -36, 4), 0.3).wood(disc(-28, -8, 3), 0.3);
        return m.speckle('lush', 0.36).beach(1.4);
    } },
    tn02s4: { name: 'Tournament C', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', theater: 'snow', seed: 'tourneyc', variant: v });
        m.start(37, 35);
        m.sea(any(disc(0, 0, 17), band([[10, 8], [28, 9]], [7, 3.6])), 1.4).land(disc(0, 0, 5.4), 0.6);
        fields(m, 37, 35, 185, -78, { d1: 19, d2: 18 }); m.gems(0, 0, 2.6, { drill: false }).gems(30, -3, 2.8).ore(48, 0, 4.4).thing('CAOILD', 24, 24).thing('CABUNK01', 33, 14).thing('ICE01', 9, 6);
        m.high(oval(14, 45, 7, 6), 0.6).way(14, 38, { wide: 1 }).wood(disc(52, 50, 8), 0.4).wood(disc(54, 14, 4), 0.36).wood(ring(20, 28), 0.1);
        return m.speckle('lush', 0.2).speckle('sand', 0.06);
    } },
};
void acre; void barrels; void pond; void ranch; void near;
