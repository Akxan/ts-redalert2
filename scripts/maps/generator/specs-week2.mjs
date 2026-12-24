// Maps of the weekly list, second half. (s, t) count from the middle in cells, s to the right and t down on the screen.
import { any, at, band, both, box, disc, HOUSES, not, oval, Plan, ring, side, treeNames, wedge } from './plan.mjs';
import { acre, barrels, city, fields, near, pond, ranch, streets } from './kit.mjs';

export const WEEK2 = {
    kaliforn: { name: 'California Dreaming', players: 6, make(v) {
        const m = new Plan({ size: 109, sym: 'mx', seed: 'california', variant: v });
        m.trees = [...treeNames('street'), ...treeNames('island')];
        // The coast lies down on the left, a freeway runs along it from edge to edge.
        m.sea(side(135, 45), 3).beach(5);
        const from = (across, inland) => { const [a, b] = at(45, across), [c, d] = at(-45, inland); return [a + c, b + d]; };
        m.start(...from(30, -19)).start(...from(52, 15)).start(...from(25, 42));
        m.road([[-26, -1], [26, -1]]).road([[0, -1], [0, 9]]).road([[0, -1], [0, -12]]).road([[-9, 5], [9, 5]]);
        m.town({ p: [-4, 4], q: [1, 9], kinds: [...HOUSES.suburb, 'CATEXS01', 'CANEWY16'], fill: 0.8 }).town({ p: [-6, 6], q: [-8, -3], kinds: HOUSES.suburb, fill: 0.7 });
        m.ore(...from(31, -36), 5.4).ore(...from(30, -1), 5).ore(...from(68, 5), 5.2).ore(...from(60, 32), 5.2).ore(...from(41, 51), 5).ore(...from(8, 49), 5);
        m.gems(...from(0, 34), 3).gems(...from(14, -36), 2.6).thing('CAOILD', ...from(15, 25)).thing('CAPARK03', ...from(7, -33), { reach: 5 }).thing('CAFARM06', ...from(44, -38), { reach: 6 });
        m.high(box(...from(0, 60), 9, 6, 45), 0.4).way(...from(0, 53), { wide: 3 }).hill(disc(...from(66, 52), 7), 3).hill(disc(...from(40, 62), 6), 2);
        m.wood(side(-45, 52), 0.35).wood(disc(...from(66, -14), 7), 0.3);
        return m.speckle('lush', 0.28);
    } },
    killer: { name: 'Killer Instinct', players: 3, make(v) {
        const m = new Plan({ size: 76, sym: 'r3', seed: 'killer', variant: v });
        m.trees = treeNames('firs');
        m.start(...at(90, 33));
        for (const d of [0, 120, 240]) m.high(both(ring(12, 26), wedge(150 + d, 27)), 0.8, { images: false });
        m.way(...at(150, 27)).way(...at(150, 12));
        m.gems(0, 0, 3).gems(...at(150, 19), 2, { density: 0.7 });
        m.ore(...at(62, 39), 5.2).ore(...at(119, 39), 5).ore(...at(150, 40), 4.4, { density: 0.8 });
        m.thing('CAOILD', ...at(90, 15)).thing('CABUNK01', ...at(125, 9)).thing('CAMSC10', ...at(135, 48), { reach: 12, gap: 0 });
        m.paint('dirt', disc(0, 0, 11), 2).wood(ring(42, 60), 0.36).wood(disc(...at(165, 32), 4), 0.4).hill(disc(...at(150, 52), 6), 2);
        return m.speckle('lush', 0.25);
    } },
    newhghts: { name: 'New Heights', players: 2, make(v) {
        const m = new Plan({ size: 70, sym: 'r2', seed: 'heights', variant: v });
        m.trees = treeNames('firs');
        m.start(-26, -12, { up: true, r: 12.5 });
        // Both bases stand on a tableland with two ways down, a third one with gems lies between them.
        m.high(any(box(-28, -12, 15, 14, 45), box(-14, -26, 6, 8, 45)), 0.6).way(-14, -4).way(-34, 9);
        m.high(box(0, 0, 4.4, 4.4, 45), 0).way(0, 7);
        fields(m, -26, -12, 72, undefined, { d1: 27 }); m.ore(-11, -27, 4.6).ore(-42, -12, 4, { density: 0.8 }).ore(-31, 24, 5).gems(0, 0, 2.6).ore(10, -22, 4.6).thing('CAOILD', 4, -14).thing('CABUNK01', -6, 16);
        m.track([[-6, 5], [2, 5], [2, 9]]);
        m.wood(disc(-10, 34, 9), 0.42).wood(disc(-22, 14, 4), 0.3).hill(disc(-40, 34, 5), 1);
        return m.speckle('lush', 0.3).speckle('dirt', 0.08);
    } },
    oceansid: { name: 'Oceanside', players: 4, naval: true, make(v) {
        const m = new Plan({ size: 91, sym: 'd2', seed: 'oceanside', variant: v });
        m.trees = [...treeNames('street'), ...treeNames('island')];
        m.sea(any(side(0, 47), side(42, 58), side(90, 49.5), band([[-80, 0], [80, 0]], 5.5)), 2.4).beach(4.4);
        m.start(33, 30, { r: 10.5 });
        // Two bridges over the inlet, one for each side of the town.
        m.road([[-12, 4], [10, 4]], { images: false }).road([[-10, -4], [12, -4]], { images: false });
        m.town({ p: [2, 8], q: [6, 10], kinds: [...HOUSES.suburb, 'CACHIG04'], fill: 0.8 });
        m.ore(17, 38, 5).ore(17, 20, 4.8).gems(0, 40, 3.2).thing('CAOILD', 14, 43).thing('CAFARM06', 43, 11, { reach: 6 }).thing('CAPARK03', 8, 22, { reach: 6 });
        m.wood(disc(38, 46, 6), 0.35).wood(disc(24, 14, 4), 0.35);
        return m.speckle('lush', 0.3);
    } },
    pacific: { name: 'Pacific Heights', players: 4, naval: true, make(v) {
        const m = new Plan({ size: 97, sym: 'r4', seed: 'pacific', variant: v });
        m.trees = treeNames('island');
        m.sea(() => 30, 0);
        m.land(oval(38, -3, 17.5, 18), 1.6).land(box(0, 0, 11, 11, 45), 1.2).land(disc(19, 19, 6), 0.8).beach(2.4);
        m.start(39, 4, { r: 10.5 });
        // Bridges from island to island, along the four sides of a square, with a small one half way.
        m.road([[9, -13], [9, 13]]).track([[0, 0], [9, 0]]);
        m.ore(24, -9, 4.4).ore(43, -14, 5.2).gems(0, 0, 3.8).thing('CAOILD', 12, 0, { reach: 5 }).thing('CAFARM06', 52, -8, { gap: 0 });
        m.wood(ring(44, 70), 0.3).wood(ring(5, 14), 0.25).wood(disc(19, 19, 7), 0.25);
        return m.speckle('lush', 0.35);
    } },
    potomac: { name: 'Army of the Potomac', players: 6, make(v) {
        const m = new Plan({ size: 109, sym: 'r2', theater: 'urban', seed: 'potomac', variant: v });
        m.sea(band([[-100, 14], [-62, 8], [-36, -5], [0, 0], [36, 5], [62, -8], [100, -14]], [11, 9, 7, 8, 7, 9, 11]), 1.8);
        m.start(-50, 42).start(-2, 48).start(48, 36);
        // Three bridges: the one in the middle leads through the old town.
        m.road([[0, -14], [0, 14]]).road([[-17, 12], [6, 12]]).road([[-6, 7], [7, 7]]);
        m.town({ p: [-6, 6], q: [5, 12], kinds: [...HOUSES.city, 'CAWASH03', 'CAHSE07'], fill: 0.85 });
        fields(m, -50, 42, -65, 25, { d1: 19, d2: 18.5, r2: 5.2 }); fields(m, -2, 48, 35, 170, { d1: 18.5, d2: 19 }); fields(m, 48, 36, -20, 95, { d1: 18, d2: 18 });
        m.gems(24, 19, 2.8).gems(-28, 11, 2.8).thing('CAOILD', 34, 20).thing('CAHOSP', 62, 8, { reach: 9 }).thing('CABUNK01', -8, 14).thing('CABUNK02', 14, 14);
        m.wood(ring(66, 95), 0.3).wood(band([[-60, 24], [-30, 0]], 3), 0.25).wood(disc(22, 60, 6), 0.35).hill(disc(-28, 62, 6), 2);
        return m.speckle('lush', 0.26);
    } },
    powdrkeg: { name: 'Powder Keg', players: 8, make(v) {
        const m = new Plan({ size: 124, sym: 'd4', theater: 'snow', seed: 'powder', variant: v });
        m.start(...at(22.5, 66));
        streets(m, [0], 17); streets(m, [-6, 6], 9);
        m.paint('pave', box(0, 0, 19, 19, 45), 0).town({ p: [-9, 9], q: [-9, 9], kinds: ['CAIND01', 'CAMISC01', 'CAMISC02', 'CAMISC01', 'CATEXS01', 'CABUNK01'], fill: 0.9, trees: 0.03 });
        m.ore(...at(9, 53), 5.2).ore(...at(39, 60), 5).ore(...at(0, 74), 4.6, { density: 0.8 }).gems(...at(45, 44), 3.2).gems(...at(0, 33), 3);
        barrels(m, ...at(22, 44), 4); barrels(m, ...at(30, 32), 3); barrels(m, ...at(45, 55), 3); m.thing('CAOILD', ...at(30, 48));
        m.wood(disc(...at(45, 75), 11), 0.36).wood(disc(...at(0, 62), 4), 0.4).wood(disc(...at(0, 44), 4), 0.35).hill(disc(...at(45, 74), 7), 2);
        return m.speckle('dirt', 0.18).speckle('lush', 0.12);
    } },
    rockets: { name: "Rocket's Red Glare", players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', seed: 'rockets', variant: v });
        m.light = { ambient: 0.94, red: 1.1, blue: 0.96 };
        m.start(38, 36);
        // Launching sites: paved squares behind fences on a tableland, one for every player and a big one in the middle.
        m.high(box(0, 0, 15, 15, 45), 0).way(12, 12, { wide: 2 });
        m.paint('pave', box(0, 0, 10, 10, 45), 0);
        for (const [s, t] of [[8, 0], [0, 0]]) m.thing(s ? 'CAWT01' : 'CAIND01', s, t, { images: !!s });
        m.paint('pave', box(47, 0, 6, 6, 45), 0).fence(47, 0, 7, 7, { id: 241 }).thing('CAIND01', 47, 0, { reach: 3 }).thing('CAWT01', 41, 0, { reach: 4 }).thing('SPKR01', 47, 6);
        fields(m, 38, 36, 185, -78, { d1: 19, d2: 17.5 }); m.gems(24, 6, 2.6).gems(4, 27, 2.6).thing('CAOILD', 26, 22);
        m.track([[5, 0], [14, 0]]);
        m.wood(disc(54, 20, 6), 0.4).wood(disc(18, 52, 8), 0.36).wood(ring(24, 34), 0.1).hill(disc(16, 45, 5), 2);
        return m.speckle('lush', 0.24).speckle('dirt', 0.12);
    } },
    roulette: { name: 'Russian Roulette', players: 8, make(v) {
        const m = new Plan({ size: 124, sym: 'd4', theater: 'snow', seed: 'roulette', variant: v });
        m.start(...at(22.5, 66));
        // A wheel: eight spokes of wood and rock, one chamber for each player, the hub in the middle.
        m.high(disc(0, 0, 17), 0.6).way(12, 12, { wide: 1 }).way(...at(68, 17), { wide: 1 });
        m.high(both(wedge(0, 7), ring(36, 60)), 0.5).high(both(wedge(45, 7), ring(38, 62)), 0.5).way(...at(0, 60), { wide: 1 }).way(...at(45, 62), { wide: 1 });
        m.ore(...at(12, 48), 4.8).ore(...at(33, 48), 4.8).ore(...at(9, 74), 4.6, { density: 0.8 });
        m.gems(0, 0, 5).gems(...at(22.5, 32), 2.8).gems(...at(0, 50), 2.4).thing('CAOILD', ...at(22.5, 44)).thing('CABUNK01', ...at(22.5, 24));
        m.wood(both(wedge(0, 5), ring(62, 90)), 0.4).wood(both(wedge(45, 5), ring(64, 110)), 0.4).wood(ring(20, 28), 0.12);
        return m.speckle('lush', 0.16).speckle('sand', 0.08);
    } },
    round: { name: 'Roundhouse', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', seed: 'roundhouse', variant: v });
        m.trees = treeNames('leafy');
        // A round moat with four bridges and a green island.
        m.sea(ring(17, 26), 0.8).beach(1.6);
        m.start(42, 0);
        m.road([[2, 0], [13, 0]]).road([[-2, -2], [2, -2], [2, 2]]);
        m.gems(0, 0, 4.2).thing('CAOILD', 0, 12).thing('CABUNK01', 12, 3, { reach: 5 });
        fields(m, 42, 0, 100, -80, { d1: 19, d2: 18.5 }); m.ore(33, 33, 4.6, { density: 0.8 });
        m.thing('CAHSE01', 27, 12).thing('CAHSE02', 25, 17).thing('CAGAS01', 33, 25).thing('CAHSE04', 38, 38);
        m.high(oval(4, 54, 0, 0), 0).hill(disc(42, 42, 6), 2).wood(disc(44, 43, 9), 0.36).wood(ring(8, 15), 0.2).wood(ring(27, 32), 0.14).wood(disc(54, 18, 5), 0.35);
        return m.speckle('lush', 0.4);
    } },
    seaofiso: { name: 'Sea of Isolation', players: 4, make(v) {
        const m = new Plan({ size: 91, sym: 'r2', seed: 'isolation', variant: v });
        m.trees = treeNames('island');
        m.sea(() => 30, 0);
        m.land(oval(-37, -29, 22, 20, 20), 2.6).land(oval(37, -32, 21, 20, -25), 2.6).land(oval(0, 0, 15, 12, 15), 2).land(disc(-51, 6, 5.6), 0.6).land(disc(2, -45, 5.2), 0.6).beach(3.4);
        m.start(-37, -29, { r: 10.5 }).start(37, -31, { r: 10.5 });
        // Everybody lives alone. Only long wooden bridges lead to the island in the middle.
        m.track([[-12, 1], [12, 1]], { images: false }).track([[-1, -12], [-1, 12]], { images: false });
        m.ore(-48, -17, 5).ore(-23, -39, 5).ore(51, -23, 5).ore(27, -43, 5.6).ore(-29, -15, 4, { density: 0.8 }).ore(28, -17, 4.6, { density: 0.8 });
        m.gems(0, 6, 3.4).thing('CAOILD', 11, 0, { gap: 0 }).thing('CAOILD', -51, 6, { reach: 4, gap: 0 }).thing('CAFARM06', 2, -45, { reach: 4, gap: 0 });
        m.wood(ring(40, 66), 0.24).wood(disc(0, 0, 13), 0.16);
        return m.speckle('lush', 0.35);
    } },
    shrapnel: { name: 'Shrapnel Mountain', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', theater: 'snow', seed: 'shrapnel', variant: v });
        m.start(39, 34);
        // A blown up mountain: a stump in the middle and its splinters all around.
        m.high(disc(0, 0, 13), 2).way(9, 9).high(oval(27, 4, 6, 8, 30), 1).way(24, 10).high(oval(8, 40, 7, 6, -20), 1).way(8, 33).high(oval(50, -6, 5, 6), 0.8);
        m.gems(0, 0, 3.6).gems(27, 5, 2).gems(16, 21, 2.6); fields(m, 39, 34, 190, 100, { d1: 18.5, d2: 17 }); m.thing('CAOILD', 32, 17).thing('CABUNK02', 5, 21);
        m.paint('dirt', ring(14, 24), 4).hill(disc(20, 48, 5), 2).hill(disc(52, 14, 4), 1);
        m.wood(disc(52, 50, 8), 0.4).wood(disc(22, 52, 5), 0.35).wood(ring(28, 40), 0.1); m.stones = 0.02;
        return m.speckle('dirt', 0.2).speckle('lush', 0.12);
    } },
    tanyas: { name: "Tanya's Training Grounds", players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', seed: 'training', variant: v });
        m.trees = treeNames('firs');
        m.start(0, 40);
        // The camp in the middle: barracks, a parade ground, shooting ranges with targets and an obstacle course.
        m.road([[-4, -4], [4, -4], [4, 4]]).track([[4, 0], [14, 0]]).paint('pave', box(0, 0, 7, 7, 45), 0);
        m.town({ p: [-3, 3], q: [-3, 3], kinds: HOUSES.camp, fill: 0.8, trees: 0 }).fence(0, 0, 17, 17, { id: 241, gate: 3 });
        for (let k = 0; k < 4; k++) { const [s, t] = near(27, 6, 45, k * 4 - 4); m.thing(k % 2 ? 'BOXES0' + (k + 2) : 'CAMISC02', s + 4, t - 4, { gap: 0, reach: 3 }); }
        m.paint('dirt', box(31, 0, 4, 12, 45), 0).thing('CABUNK02', 40, 6).thing('SPKR01', 14, 10).thing('LT_GEN03', 10, 14);
        fields(m, 0, 40, 10, 170, { d1: 18, d2: 18 }); m.gems(24, 24, 2.8).thing('CAOILD', 15, 27).ore(34, 34, 4.6, { density: 0.8 });
        m.high(box(44, 44, 0, 0, 45), 0).hill(disc(44, 44, 7), 2).wood(ring(46, 80), 0.36).wood(disc(18, 18, 4), 0.35);
        return m.speckle('lush', 0.25).speckle('dirt', 0.1);
    } },
    tower: { name: 'Tower of Power', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'r4', theater: 'urban', seed: 'tower', variant: v });
        m.start(38, -34);
        // The power station on its hill, and rows of poles that carry its lines to every corner.
        m.high(box(0, 0, 12, 12, 45), 0).way(10, 10, { wide: 2 }).paint('pave', box(0, 0, 8.6, 8.6, 45), 0);
        m.thing('CAIND01', 0, 0, { images: false, reach: 3 }).thing('CAWT01', 6, 6, { reach: 3 }).thing('CATEXS01', 0, 9, { reach: 3 });
        for (let r = 19; r < 48; r += 5) m.thing('POLE01', ...near(...at(45, r), 135, 4), { gap: 0, reach: 2 });
        m.road([[5, 0], [18, 0]]).road([[9, 0], [9, 5]]).town({ p: [6, 12], q: [1, 5], kinds: HOUSES.city, fill: 0.7 });
        fields(m, 38, -34, 175, 85, { d1: 18, d2: 18 }); m.gems(0, 26, 3).gems(26, 0, 2.4).thing('CAOILD', 20, -18);
        m.wood(disc(52, 52, 11), 0.35).wood(disc(0, 48, 7), 0.32).hill(disc(54, 6, 5), 1);
        return m.speckle('lush', 0.24);
    } },
    tsunami: { name: 'Tsunami', players: 4, naval: true, make(v) {
        const m = new Plan({ size: 94, sym: 'r4', seed: 'tsunami', variant: v });
        m.trees = [...treeNames('island'), ...treeNames('jungle')];
        // The sea has broken in from all four sides, its arms curl towards the middle.
        m.sea(any(not(disc(0, 0, 56)), band([[8, 62], [16, 48], [26, 34], [28, 20], [21, 9]], [13, 10, 8, 5.5, 3.5])), 1.8).beach(4.4, 'sand').paint('dirt', disc(0, 0, 8), 2);
        m.start(4, 38, { r: 10.5 });
        m.ore(-13, 45, 5).ore(-8, 24, 4.8).ore(9, 23, 4, { density: 0.8 }).gems(0, 0, 4).thing('CAOILD', 12, 12, { reach: 5 }).thing('CAFARM06', -20, 50, { reach: 6 });
        m.thing('CAHSE05', -20, 36).thing('CAHSE06', -17, 33).thing('CAHSE02', -24, 38);
        m.wood(ring(40, 60), 0.26).wood(disc(-26, 40, 6), 0.35).wood(ring(8, 16), 0.12);
        return m.speckle('lush', 0.35);
    } },
    valley: { name: 'Valley of Gems', players: 4, make(v) {
        const m = new Plan({ size: 88, sym: 'd2', seed: 'gemvalley', variant: v });
        m.start(41, 32);
        // Tablelands to both sides of a long valley that glitters from end to end.
        m.high(any(box(0, 28, 11, 11, 45), box(16, 28, 7, 7, 45)), 0.8).way(16, 14).way(25, 36);
        m.gems(0, 0, 4.4).gems(13, 3, 3).gems(26, -4, 3).gems(38, 2, 2.8).gems(0, 24, 3).gems(52, -5, 2.4);
        fields(m, 41, 32, 90, 160, { d1: 18, d2: 0 }); m.ore(27, 45, 5).ore(55, 20, 4.6, { density: 0.8 }).thing('CAOILD', 7, 14).thing('CAHOSP', 0, 47, { images: false }).thing('CABUNK01', 20, 0);
        m.paint('dirt', band([[-46, 0], [46, 0]], 7), 3).wood(disc(0, 52, 9), 0.35).wood(disc(56, 48, 8), 0.35).wood(disc(30, 14, 4), 0.3).hill(disc(56, 0, 0), 0);
        return m.speckle('lush', 0.3);
    } },
    yuriplot: { name: "Yuri's Plot", players: 3, make(v) {
        const m = new Plan({ size: 79, sym: 'r3', seed: 'yuri', variant: v });
        m.trees = [...treeNames('autumn'), ...treeNames('dead')]; m.light = { ambient: 0.9, red: 1.02, green: 0.96, blue: 1.12 };
        m.start(...at(90, 34));
        // Signs in the corn that nobody has drawn: rings around rings, all looking at the middle.
        m.speckle('lush', 0.2).paint('lush', disc(0, 0, 25), 1.6).paint('grass', ring(5, 23), 0).paint('dirt', ring(20, 22.6), 0).paint('dirt', ring(13, 15.6), 0).paint('dirt', disc(0, 0, 4), 0);
        for (const d of [0, 120, 240]) m.paint('dirt', band([at(30 + d, 14), at(30 + d, 30)], 1.4), 0).paint('grass', disc(...at(30 + d, 35), 7.4), 0).paint('dirt', both(disc(...at(30 + d, 35), 6.4), not(disc(...at(30 + d, 35), 3.6))), 0);
        m.gems(0, 0, 3.4, { drill: false }).gems(...at(30, 35), 2.4).thing('HDSTN01', ...at(60, 10)).thing('HDSTN01', ...at(0, 10)).thing('HDSTN01', ...at(30, 25), { reach: 3 });
        m.ore(...at(62, 41), 5.2).ore(...at(119, 40), 5).thing('CAOILD', ...at(90, 17)).thing('CAFRMA', ...at(150, 42)).thing('CABARN02', ...at(156, 46)).thing('CAFARM02', ...at(146, 46));
        m.hill(disc(...at(30, 54), 6), 2).wood(ring(47, 64), 0.4).wood(disc(...at(72, 24), 4), 0.35);
        return m;
    } },
};
void city; void acre; void pond; void ranch;
