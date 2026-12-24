// Gun tanks: Anvil (heavy, cast dome), Bulwark (assault tank with two guns and rockets), Adder (light) and Thresher (two rotary
// guns), both for the violet side.
import { ARMOUR, CAST, DECK, FINS, G, LOWER, M, NIGHT, PLASMA, RIGHT, RING, S, SHELL, TAU, TEAM, WARHEAD, aerial, barrelled, crewHatch, cutRect, leaning, log, loose, lost, places, searchlight, slope, small, tools, towCable } from './common.mjs';

export function anvil(m) {
    m.part('body');
    m.extrude('y', [[-19, 3.2], [13.4, 3], [19.6, 7], [12.6, 11.2], [-17.4, 11.2], [-20.4, 8.4]], -7.2, 7.2, ARMOUR, { sides: [LOWER, LOWER, ARMOUR, DECK, ARMOUR, LOWER] });
    G.track(m, { x0: -21, x1: 20.6, y: 10.6, w: 6, h: 9.6, wheels: 6, dish: 'holes' });
    m.both((s) => {
        G.fender(m, { x0: -19, x1: 14.4, y0: 7.2, y1: 13.9, z: 10.6, front: 5.4, rear: 2.2, drop: 3, mat: ARMOUR });
        // Four plates that stand out like gills and meet a shell before it meets the belt
        for (let i = 0; i < 4; i++) if (!lost(m, s, i)) leaning(m, 14 - i * 4.7, 14, 0, -0.52, 0, () => {
            m.extrude('y', [[-5, 5.3], [-1.4, 5.3], [0, 6.9], [0, 10.2], [-5, 10.2]], 0, 0.7, TEAM);
            m.detail(() => { m.box(-0.5, -0.5, 8.6, 0.5, 0.9, 9.8, S.steelDark); m.box(-4.5, 0.7, 9.1, -1, 1.05, 9.7, S.steelDark); });
            G.studs(m, [-4.2, 0.7, 6.4], [-1.2, 0.7, 7.4], 2, [0, 1, 0]);
        });
        m.box(-18.6, 13.9, 6.6, -5.4, 14.4, 10.2, ARMOUR);
        loose(m, () => m.detail(() => { m.rod([14, 13.2, 10.8], [14.2, 13.4, 14.4], 0.26, S.pipe, { n: 4 }); m.ball(14.2, 13.4, 14.6, 0.55, S.white, { n: 5, rows: 3 }); }));
        G.mudFlap(m, -21.4, 10.6, 7.7, 5.4, 3.6);
        // Flat fuel cells with caps, joined by a hose
        for (const [x0, x1] of [[-18.4, -12.6], [-12.2, -6.4]]) { m.box(x0, 8.4, 10.6, x1, 13.6, 12.7, s > 0 ? ARMOUR : DECK, { bevel: 0.6 }); m.detail(() => { m.cyl(x0 + 1.4, 12.2, 12.6, 13.2, 0.7, 0.6, S.pipe, { n: 6 }); m.box(x0 + 2.6, 8.2, 10.6, x0 + 3.2, 13.8, 12.9, S.strap); }); }
        G.towHook(m, 17.6, 4, 5.4);
        G.towHook(m, -20, 4.4, 5.6, { side: '-x' });
        G.tailLamp(m, -20.3, 6.2, 8.8);
        slope(m, [12.6, 11.2], [19.6, 7], (l) => {
            G.headlamp(m, l * 0.42, 5.4, 1.9, 1.15);
            m.beam([l * 0.7, 0.2, 0.5], [l * 0.36, 6.8, 0.5], 0.5, 1.3, ARMOUR);
            G.weld(m, [0.2, 7, 0], [l - 0.4, 7, 0]);
        });
    });
    G.hose(m, [[-13, 13, 12.6], [-12.4, 13.4, 13.4], [-11.6, 13, 12.6]]);
    slope(m, [19.6, 7], [13.4, 3], (l) => G.spareLinks(m, 'top', 0.8, 2.7, 0.1, 2, { w: 5.4, pitch: 2.6 }));
    // Driver in the middle, behind the splash boards
    slope(m, [12.6, 11.2], [19.6, 7], () => { m.detail(() => G.hatch(m, 1.9, 0, 0, 1.6)); for (const y of [-1.4, 0, 1.4]) G.periscope(m, 3.9, y, 0, y * 0.3, 0.7); m.detail(() => { for (const [i, y] of [-5.1, -1.7, 1.7, 5.1].entries()) G.plate(m, 6.3, y - 1.5, 0, 8, y + 1.5, 0.8, i % 3 ? ARMOUR : TEAM, { bevel: 0.25, bolts: 2 }); }); });
    // Engine deck, exhaust through the left fender, two drums across the rear, a log below them
    G.engineGrille(m, -17, -6.2, -10.8, -0.6, 11.2);
    G.engineGrille(m, -17, 0.6, -10.8, 6.2, 11.2, { across: 'y' });
    m.detail(() => G.exhaust(m, [[-6, -11, 11.4], [-4.2, -11, 12.2], [1.6, -11, 12.2], [3, -12.8, 12]], 0.95));
    for (const s of [-1, 1]) {
        G.fuelDrum(m, [-22.8, s * 0.7, 11.8], [-22.8, s * 9.7, 11.8], 2.7, { mat: TEAM });
        m.detail(() => { for (const y of [2.4, 8]) m.extrude('y', [[-19.4, 8.8], [-19, 10.2], [-24.6, 9.6], [-24.9, 8.8]], s * y - 0.35, s * y + 0.35, S.steelDark); });
    }
    log(m, [-21.6, -10.4, 7.2], [-21.6, 10.4, 7.2], 1.25);
    tools(m, 'top', 5, 12.6, 10.6, ['shovel', 'pick', 'bar']);
    towCable(m, [[4.6, -9.4, 11], [10, -9.8, 11], [14, -11, 10.9], [14.4, -12.6, 10.8], [10.6, -13.2, 11], [5.4, -13, 11]]);
    places(m, { smoke: [[-14, 0, 12.4]], fire: [[-13, -3, 12], [3, 9, 12]], tow: [[19.4, 4, 5.4], [19.4, -4, 5.4], [-21.8, 4.4, 5.6], [-21.8, -4.4, 5.6]] });

    // Cast dome, longer than wide, with wedges hung in front of it
    m.push().move(-0.6, 0, 11.7);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -0.7, 1.1, 9.2, 9.2, S.gun, { n: 16, bottom: null });
    m.push().scale(1.17, 1, 1).lathe(0, 0, [[8.6, 0.9], [9.4, 2.4], [9, 4.4], [7.4, 6.5], [4.6, 7.8], [0, 8.2]], CAST, { n: 16, smooth: true, open: true, bottom: LOWER }).pop();
    m.both((s) => {
        m.prism([[13, 3], [6.2, 10.8], [1.2, 10.9], [2.4, 7.6], [8.8, 3]], 1.4, 6.4, TEAM, { taper: 0.92, bevel: 0.6 });
        small(m, () => { for (const t of [0.22, 0.5, 0.78]) for (const z of [2.6, 5]) G.studs(m, [13 - 6.8 * t, 3 + 7.8 * t, z], [13 - 6.8 * t, 3 + 7.8 * t, z], 1, [0.75, 0.66, 0.12]); });
        for (const [i, a] of [1.86, 2.2, 2.54].entries()) leaning(m, Math.cos(a) * 10.6, Math.sin(a) * 9.2, 1.5, a - RIGHT, 0.12, () => m.box(-1.75, 0, 0, 1.75, 1.3, 4.2, i === 1 ? TEAM : ARMOUR));
        G.smokeLaunchers(m, 0.4, 10.4, 7, { n: 3, yaw: 0.7, spread: 0.5, r: 0.7 });
        G.handle(m, [-5.6, s * 3.2 + 2.6, 7], [-8, s * 3.2 + 2.2, 5.9]);
    });
    // Commander's cupola with vision blocks, loader's hatch with the machine gun
    m.cyl(-2.4, 3.9, 6, 8, 3.2, 2.9, CAST, { n: 12 });
    crewHatch(m, -2.4, 3.9, 8, 2, { blocks: 6 });
    m.cyl(-2, -4, 5.6, 7.5, 2.9, 2.7, CAST, { n: 10 });
    m.detail(() => G.hatch(m, -2, -4, 7.5, 1.8));
    G.machineGun(m, -2, -4, 7.5, { ring: 2.7, yaw: -0.1, l: 8 });
    m.box(2.6, 1.2, 7.2, 5.4, 3.6, 9, ARMOUR, { bevel: 0.5, side: S.glassDark });
    searchlight(m, 10.6, 4.4, 7.4, 1.6);
    // Snorkel and boxes behind the turret
    m.rod([-11.8, -5.6, 5.6], [-11.8, 6.2, 5.6], 1.25, DECK, { n: 7 });
    small(m, () => { for (const y of [-4, 0, 4]) m.box(-13.3, y - 0.3, 4.2, -9.4, y + 0.3, 5, S.strap); });
    m.box(-14, -4.8, 1.4, -9.6, 4.8, 4.2, ARMOUR, { bevel: 0.4 });
    G.marking(m, '-x', -14.02, 0, 2.7, 2.2, { text: '27', color: 'ink:4' });
    aerial(m, -7.6, 5, 5.6, 14, { lean: 0.12 });

    m.part('barrel', { parent: 'turret', pivot: [8.6, 0, 4] });
    barrelled(m, 8, 0, 4, [[0, 3.5], [1.6, 3.6], [3.2, 2.9], [4.4, 2]], CAST, { smooth: true });
    G.gunBarrel(m, 11, 37, 0, 4, 1.4, { sleeve: 0.36, evacuator: 0.55, brake: 'none' });
    G.coaxGun(m, 10.2, 2.7, 4.8, 2.4);
    m.pop();
}

// Tube of a rocket rack with its rocket, in a frame whose Z leaves the tube.
function tubes(m, list, r, depth) {
    small(m, () => { for (const [x, y] of list) { m.push().move(x, y, 0); m.lathe(0, 0, [[r + 0.25, -0.2], [r + 0.1, 0.35], [r - 0.12, -depth]], S.gun, { n: 6, ...RING, bands: [S.steelLight, S.dark] }); m.lathe(0, 0, [[r * 0.75, -0.6], [0, 0.9]], WARHEAD, { n: 6, ...RING }); m.pop(); } });
}

export function bulwark(m) {
    m.part('body');
    m.extrude('y', [[-24, 3.6], [15.6, 3.4], [22, 8], [15, 13], [-22, 13], [-25.4, 9]], -9.1, 9.1, ARMOUR, { sides: [LOWER, LOWER, ARMOUR, DECK, LOWER, LOWER] });
    G.track(m, { x0: -26, x1: 23, y: 13, w: 7.2, h: 11.2, wheels: 7, returns: 1, pitch: 3.4, frames: 3 });
    m.both((s) => {
        // Armoured casing over the belt, with a slanted nose and tail
        m.extrude('x', [[9.1, 12], [16.6, 12], [17.6, 13.4], [15.8, 16.4], [9.1, 16.4]], -22, 14, ARMOUR, { sides: [LOWER, TEAM, ARMOUR, DECK, DECK] });
        m.extrude('y', [[14, 11.9], [14, 16.4], [19.8, 13.6], [25.4, 9.4], [24.8, 8.7], [19, 12.3]], 9.1, 17, ARMOUR, { bevel: 0.4 });
        m.extrude('y', [[-22, 11.9], [-22, 16.4], [-25.4, 14.8], [-28, 10.6], [-27.3, 10.1], [-24.8, 12.2]], 9.1, 17, ARMOUR, { bevel: 0.4 });
        slope(m, [14, 16.4], [19.8, 13.6], (l) => m.detail(() => G.plate(m, 0.8, 10.2, 0, l - 0.7, 15, 0.7, ARMOUR, { bolts: 2 })));
        slope(m, [19.8, 13.6], [25.4, 9.4], (l) => m.detail(() => { for (const y of [10.2, 13.2]) G.plate(m, 0.7, y, 0, l - 1.4, y + 2.7, 0.8, ARMOUR, { bolts: 2 }); }));
        G.skirt(m, { x0: -21.4, x1: 13.6, y: 16.7, z0: 7, z1: 12, plates: 5, mats: [TEAM, ARMOUR], lost: (i) => lost(m, s, i) });
        G.studs(m, [-20, 16.6, 15.2], [12, 16.6, 15.2], 8, [0, 0.86, 0.5]);
        G.towHook(m, 19.4, 5.6, 6.2);
        G.towHook(m, -25, 5.6, 6.2, { side: '-x' });
        G.tailLamp(m, -25.2, 7.4, 9.4);
        slope(m, [15, 13], [22, 8], (l) => { G.headlamp(m, l * 0.5, 6.8, 2, 1.3); G.weld(m, [0.4, 8.9, 0], [l - 0.4, 8.9, 0]); G.plate(m, l * 0.14, 2.2, 0, l * 0.36, 8.2, 0.9, ARMOUR, { bolts: 2 }); });
        m.detail(() => G.exhaust(m, [[-14, 11, 17.4], [-25.4, 11, 17.4], [-27.6, 11, 19.8]], 1.25, { shield: false }));
        m.box(-21.4, 0.5, 13, -14, 8.2, 14, DECK, { top: S.grate, bevel: 0.3, edge: DECK });
    });
    loose(m, () => slope(m, [22, 8], [15.6, 3.4], () => G.spareLinks(m, 'top', 1, 5.8, 0.1, 2, { w: 11.6, pitch: 3 })));
    m.detail(() => G.hatch(m, 11.6, 5.2, 13, 1.9));
    for (const [y, yaw] of [[4.2, -0.3], [6.2, 0.3]]) G.periscope(m, 14.2, y, 12.8, yaw, 0.9);
    G.engineGrille(m, -13, 9.8, -4, 13.6, 16.4, { across: 'y' });
    loose(m, () => m.detail(() => { G.stowage(m, 0, 10, 16.4, 9, 14.4, 17.7, { lids: 2, mat: DECK }); G.stowage(m, -7.6, -14.6, 16.4, 2, -10, 17.7, { side: '-y', lids: 2, mat: ARMOUR }); }));
    towCable(m, [[11, 9.6, 16.8], [12.8, 12.8, 16.8], [9, 15, 16.8], [-6, 15.1, 16.8], [-14, 14.8, 16.8]]);
    tools(m, 'top', 4, -14.4, 16.4, ['bar', 'axe', 'shovel']);
    loose(m, () => log(m, [-26.6, -7.6, 11.6], [-26.6, 7.6, 11.6], 1.4));
    G.numberPlate(m, '-x', -24.9, 0, 7.2, '9-44', { h: 2 });
    places(m, { smoke: [[-17, 0, 14.6]], fire: [[-17, 4.4, 15], [4, -12, 17.4], [12, 6, 14]], tow: [[21.4, 5.6, 6.2], [21.4, -5.6, 6.2], [-27, 5.6, 6.2], [-27, -5.6, 6.2]] });

    // Turret on a high ring, broad and flat, with plates on its cheeks and sides
    m.push().move(-2, 0, 14);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -1.2, 4, 8.6, 8.2, S.gun, { n: 14, bottom: null });
    m.prism([[11, -6], [11, 6], [4, 11.6], [-9, 11.6], [-14, 8], [-14, -8], [-9, -11.6], [4, -11.6]], 3.8, 10.4, ARMOUR, { taper: 0.84, ox: -0.8, bevel: 1, top: CAST, bottom: LOWER });
    m.both((s) => {
        leaning(m, 7.5, 8.8, 4, -Math.atan2(5.6, 7), 0.14, () => G.plate(m, -4.4, 0.1, 0, 4.4, 1.5, 5.6, TEAM, { bevel: 0.5 }));
        for (const x of [-6.4, -0.2]) leaning(m, x, 11.6, 4, 0, 0.2, () => G.plate(m, -2.8, 0, 0, 2.9, 1.2, 4.8, x < -1 ? ARMOUR : TEAM));
        // Rocket rack on an arm: six tubes, a lid in the colour of the player, a piston that lifts it
        m.push().move(-9.4, 15.2, 11).rotY(-0.24);
        m.box(-7, -3.5, -2.6, 6, 3.5, 2.8, DECK, { bevel: 0.6 });
        m.box(-6.4, -2.9, 2.7, 5.2, 2.9, 3.4, TEAM);
        m.push().move(6, 0, 0).mul([0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0]);
        tubes(m, [[-2.1, 1.3], [0, 1.3], [2.1, 1.3], [-2.1, -1.1], [0, -1.1], [2.1, -1.1]], 0.85, 2.6);
        m.pop();
        small(m, () => { for (const y of [-2, 0, 2]) for (const z of [-1.1, 1.3]) m.push().move(-7, y, z).rotY(-RIGHT).lathe(0, 0, [[0.8, 0], [0.6, 0.5], [0, 0.5]], S.gun, { n: 6, ...RING }).pop(); });
        G.studs(m, [-5, 3.5, -1.6], [4.6, 3.5, -1.6], 5, [0, 1, 0]);
        m.detail(() => { for (const x of [-5.4, 3.8]) m.box(x, -3.85, -2, x + 0.8, 3.85, 2.2, S.steelDark); });
        G.marking(m, '+y', -0.4, 3.52, 0.4, 2.4, { text: '44', color: 'cream:6' });
        m.pop();
        m.beam([-8.6, 9.6, 8], [-8.6, 13, 9.4], 2.2, 2.4, S.steelDark);
        G.piston(m, [-3.4, 10.8, 7.2], [-5, 14.4, 9.2], 0.65);
        G.smokeLaunchers(m, 5.4, 10, 9.6, { n: 3, yaw: 0.75, spread: 0.6, r: 0.75 });
        G.handle(m, [-2.6, 7.6, 10.3], [1.4, 7.6, 10.3]);
        if (s < 0) aerial(m, -11.6, 5.6, 9.8, 13, { lean: 0.12 });
    });
    // Basket behind the turret with what the crew lives from
    small(m, () => {
        for (const z of [5, 9]) m.pipe([[-13.2, -6.6, z], [-18, -6, z], [-18, 6, z], [-13.2, 6.6, z]], 0.36, S.pipeDark, { n: 4, open: true });
        for (const y of [-6, 0, 6]) m.rod([-18, y, 5], [-18, y, 9], 0.32, S.pipeDark, { n: 4, ...RING });
    });
    m.detail(() => m.box(-18, -6, 4.5, -13.4, 6, 4.9, S.steelDark));
    loose(m, () => { m.detail(() => m.box(-17.4, 0.6, 4.9, -13.8, 5.2, 7.8, S.can, { bevel: 0.3 })); G.tarpaulin(m, [-15.8, -5.6, 6.5], [-15.8, -0.2, 6.5], 1.6); });
    // Tower of the commander with a head that looks around
    m.lathe(-6, 0, [[4, 10], [3.8, 12.2], [3.3, 12.8]], CAST, { n: 10, bottom: null });
    small(m, () => { for (let i = 0; i < 7; i++) m.push().move(-6, 0, 11.3).rotZ((i - 3) * 0.62).box(3.6, -0.8, -0.5, 4.3, 0.8, 0.5, S.steelDark, { side: S.glassDark }).pop(); });
    crewHatch(m, -6.6, 0, 12.8, 2.1);
    m.detail(() => G.hatch(m, 0.4, 5, 10.4, 2));
    G.machineGun(m, 0.2, -5, 10.4, { ring: 2.8, yaw: -0.15, l: 8.6 });
    G.marking(m, 'top', -1.4, 0, 10.4, 3.2, { shape: 'bars' });
    m.part('scope', { parent: 'turret', pivot: [-1.6, 0, 10.4] });
    m.cyl(3, 0, 10.3, 11.4, 1.5, 1.3, S.steelDark, { n: 8 });
    m.box(1.8, -1.2, 11.4, 4.4, 1.2, 13.4, ARMOUR, { bevel: 0.4, side: S.glassDark });
    m.anim('scope', { kind: 'swing', part: 'scope', axis: [0, 0, 1], angle: 0.5, seconds: 9 });

    m.part('barrel', { parent: 'turret', pivot: [9.4, 0, 7] });
    m.extrude('y', [[9, 4.2], [12, 4.2], [14, 5.6], [14, 8.4], [12, 9.9], [9, 9.9]], -5.8, 5.8, ARMOUR, { bevel: 0.7 });
    for (const y of [-3.2, 3.2]) {
        barrelled(m, 13.8, y, 7, [[0, 2.5], [1.2, 2.4], [1.8, 1.9]], S.steelDark, RING);
        G.gunBarrel(m, 14, 35, y, 7, 1.5, { sleeve: 0.36, evacuator: 0, n: 8 });
    }
    G.coaxGun(m, 13.8, 0, 6, 2.4);
    m.box(13.6, -0.9, 7.4, 14.4, 0.9, 8.6, S.steelDark, { side: S.glassDark });
    m.pop();
}

export function adder(m) {
    m.part('body');
    m.extrude('y', [[-14.4, 3], [9, 2.8], [17, 6], [6.4, 9.2], [-13, 9.2], [-16, 7]], -5.6, 5.6, SHELL, { sides: [NIGHT, NIGHT, SHELL, NIGHT, NIGHT, NIGHT] });
    G.track(m, { x0: -16.4, x1: 15.6, y: 8.5, w: 5, h: 8.2, wheels: 5, returns: 0, disc: 'steel:4.4', dish: 'holes' });
    m.both((s) => {
        // Smooth shell over the belt, drawn down at both ends
        const shell = (x, k) => [[5.7, 8.8], [11.2, 8.4 - k], [11.7, 9.2 - k], [10.4, 10.9 - k * 1.3], [5.7, 11.2 - k * 1.3]].map(([y, z]) => [x, y, z]);
        m.loft([shell(-17.6, 3), shell(-13, 0), shell(8, 0), shell(17, 3.6)], SHELL, { crease: 12 });
        m.box(-11.6, 11.3, 8.5, 7, 11.9, 10, TEAM, { bevel: 0.25 });
        m.detail(() => { for (const x of [-6.6, -1.4, 3.8]) m.box(x - 2.2, 6.6, 10.4, x + 2.2, 9.8, 11.35, SHELL, { bevel: 0.2 }); });
        slope(m, [8, 11], [17, 6.4], (l) => m.detail(() => { m.box(l * 0.12, 6.4, 0, l * 0.46, 9.8, 0.35, SHELL); m.box(l * 0.58, 6.4, 0, l * 0.68, 9.8, 0.5, NIGHT, { top: PLASMA }); }));
        slope(m, [-17.6, 7.1], [-13, 11], (l) => m.detail(() => m.box(1, 6.4, 0, l - 0.8, 9.8, 0.4, NIGHT, { top: S.louvre })));
        small(m, () => { for (const x of [-9.4, -4.8, -0.2, 4.4]) m.box(x, 11.8, 8.9, x + 0.5, 12.1, 9.6, S.steelDark); });
        G.skirt(m, { x0: -12.6, x1: 9, y: 11, z0: 5.8, z1: 8.6, plates: 4, t: 0.5, mats: [NIGHT, SHELL], hinges: false, lost: (i) => lost(m, s, i) });
        G.towHook(m, 15.2, 3.4, 5.4);
        G.tailLamp(m, -15.8, 4.4, 7.4);
        slope(m, [6.4, 9.2], [17, 6], (l) => { m.box(l * 0.62, 2.6, 0, l * 0.82, 5, 0.9, NIGHT, { bevel: 0.3, side: PLASMA }); });
        G.exhaust(m, [[-14, 3.6, 8.2], [-16.6, 3.6, 8.2], [-17.8, 3.6, 9.2]], 0.8, { shield: false });
    });
    for (const s of [-1, 1]) G.headlamp(m, 14.8, s * 4.4, 7.8, 0.8, { guard: false });
    slope(m, [6.4, 9.2], [17, 6], (l) => { G.hatch(m, l * 0.24, 0, 0, 1.6, { mat: SHELL, rim: NIGHT }); G.visionBlock(m, 'top', l * 0.46, 0, 0.1, 2.6, 0.8); G.plate(m, l * 0.62, -2, 0, l * 0.84, 2, 0.6, TEAM); });
    G.engineGrille(m, -12.6, -4.6, -8.2, 4.6, 9.2, { across: 'y', mat: S.steelDark });
    G.numberPlate(m, '-x', -15.8, 0, 6, 'A-12', { h: 1.5 });
    tools(m, 'top', -12, 8.8, 11, ['bar', 'shovel']);
    towCable(m, [[-10, -7.4, 11.2], [-2, -7.6, 11.2], [6, -7.4, 11.1]]);
    places(m, { smoke: [[-10.4, 0, 10.2]], fire: [[-10, 2, 10], [4, 8, 11]], tow: [[17, 3.4, 5.4], [17, -3.4, 5.4], [-16.8, 0, 5]] });

    // Turret in two halves: the lower one turns, the upper one tips with the gun
    m.push().move(-1, 0, 9.9);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -0.9, 1, 6.4, 6.4, S.gun, { n: 14, bottom: null });
    m.lathe(0, 0, [[7, 0.9], [7.3, 2], [5.6, 3.6]], NIGHT, { n: 14 });
    m.both((s) => {
        m.extrude('y', [[-6, 1.6], [4.6, 1.6], [6.6, 3], [3, 7], [-2.4, 7], [-7, 4]], 5.6, 7.4, SHELL, { bevel: 0.7 });
        m.push().move(0, 7.4, 4.4).rotX(-RIGHT).lathe(0, 0, [[1.6, -0.2], [1.5, 0.5], [0, 0.8]], S.steelDark, { n: 8, ...RING }).pop();
        G.plate(m, -5, 7.2, 2, -1.8, 7.9, 3.8, TEAM, { bevel: 0.2 });
        G.smokeLaunchers(m, -4.6, 7.4, 6, { n: 3, yaw: 1.1, spread: 0.5, r: 0.6, l: 2 });
    });
    aerial(m, -5.6, -6, 5, 12, { lean: 0.15 });

    m.part('barrel', { parent: 'turret', pivot: [0, 0, 4.6] });
    m.extrude('y', [[-9.4, 3.2], [-4, 2.4], [6, 2.4], [10.6, 4], [6.4, 7], [-6.8, 8.2], [-10.2, 6.6]], -5.3, 5.3, SHELL, { bevel: 1.1, sides: [NIGHT, NIGHT, NIGHT, SHELL, SHELL, SHELL, NIGHT] });
    m.box(-9, -3.4, 7.4, -4.6, 3.4, 8.6, TEAM, { bevel: 0.5 });
    slope(m, [6.4, 7], [10.6, 4], (l) => m.box(l * 0.34, -4, 0, l * 0.62, 4, 0.35, NIGHT, { top: PLASMA }));
    crewHatch(m, -2, 2.4, 7.7, 1.7, { blocks: 5, mat: SHELL, rim: NIGHT });
    m.detail(() => G.hatch(m, -2, -2.6, 7.7, 1.5, { mat: SHELL, rim: NIGHT }));
    G.machineGun(m, -2, -2.6, 7.7, { ring: 2.4, yaw: -0.12, l: 7 });
    m.detail(() => { m.box(-12.4, -3.6, 3.8, -9.4, 3.6, 6.4, NIGHT, { bevel: 0.4 }); for (const y of [-2, 2]) m.box(-12.7, y - 0.3, 3.7, -9.2, y + 0.3, 6.6, S.strap); });
    m.lathe(3.4, 2.8, [[1.2, 7], [1.1, 8.2], [0.7, 8.9], [0, 9.1]], NIGHT, { n: 8, smooth: true, open: true });
    small(m, () => { m.box(4.1, 2.2, 7.7, 4.7, 3.4, 8.4, PLASMA); G.studs(m, [-8.6, 4.4, 6.9], [4, 4.4, 7.5], 5, [0, 0, 1]); G.studs(m, [-8.6, -4.4, 6.9], [4, -4.4, 7.5], 5, [0, 0, 1]); });
    barrelled(m, 8.6, 0, 4.6, [[0, 2.1], [2, 1.9], [3.4, 1.3]], NIGHT, { n: 10 });
    G.gunBarrel(m, 11, 29, 0, 4.6, 0.95, { sleeve: 0.24, evacuator: 0.5, brake: 'double' });
    G.coaxGun(m, 9.4, 2.4, 4.8, 2);
    m.pop();
}

const ROUNDS = M.make((o, s, t) => { const v = M.mod(t, 1.1); M.set(o, v < 0.4 ? 'ink:3' : v < 0.8 ? 'gold:5' : 'gold:3'); }, { edge: 0.5, kind: 'metal' });
// Six barrels around a shaft along +X, from x = 0 to l, held by three plates; a part of its own, because it turns while it fires.
function cluster(m, name, y, l, axis) {
    m.part(name, { parent: 'barrel', pivot: [0, y, 0] });
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6, p = [y + Math.cos(a) * 1.5, Math.sin(a) * 1.5]; m.rod([0, ...p], [l, ...p], 0.64, S.gun, { n: 4, top: S.dark, bottom: null }); }
    const plate = (u, mat) => barrelled(m, 0, y, 0, [[l * u - 0.5, 2.35], [l * u + 0.5, 2.35]], mat, { n: 9 });
    plate(0.95, S.steelLight);
    small(m, () => {
        for (const u of [0.3, 0.64]) plate(u, S.steelDark);
        m.rod([l * 0.95, y, 0], [l + 0.5, y, 0], 0.6, S.brass, { n: 5 });
        for (let i = 0; i < 3; i++) { const a = ((i + 0.5) * TAU) / 3, p = [y + Math.cos(a) * 2.3, Math.sin(a) * 2.3]; for (const u of [0.3, 0.64]) m.rod([l * u - 0.8, ...p], [l * u + 0.8, ...p], 0.32, i ? S.pipe : S.brass, { n: 4 }); }
    });
    m.anim(name, { kind: 'spin', part: name, axis, turnsPerSecond: 3 });
    m.part('barrel');
}

export function thresher(m) {
    m.part('body');
    m.extrude('y', [[-17, 3], [11, 3], [18.8, 6.6], [9, 10.6], [-15.6, 10.6], [-18.4, 8]], -6.9, 6.9, NIGHT, { sides: [NIGHT, NIGHT, SHELL, NIGHT, NIGHT, NIGHT] });
    G.track(m, { x0: -19.6, x1: 18.6, y: 9.9, w: 5.8, h: 9, wheels: 5, returns: 2, dish: 'spokes', disc: 'steel:4.4' });
    m.both((s) => {
        G.fender(m, { x0: -17.6, x1: 12.4, y0: 6.9, y1: 13.2, z: 10, front: 5.6, rear: 2.4, drop: 3.4, mat: SHELL });
        // Plates over the belt whose lower edge rises and falls like the teeth of a saw
        for (const [i, x] of [-13.8, -7.4, -1, 5.4].entries()) {
            if (lost(m, s, i)) continue;
            m.extrude('y', [[x - 3, 9.8], [x - 3, 7.4], [x - 1.4, 5.2], [x + 1.4, 5.2], [x + 3, 7.4], [x + 3, 9.8]], 13, 13.8, i & 1 ? SHELL : TEAM);
            m.detail(() => m.box(x - 1.5, 12.6, 9.2, x + 1.5, 14, 10.1, S.steelDark));
        }
        // Radiators for the guns lean on the rear of the fender, boxes of rounds stand on its front
        leaning(m, -11.4, 13.4, 10.5, 0, 0.62, () => { m.box(-5, -0.9, 0, 5, 0, 5.4, NIGHT, { front: FINS }); m.box(-5.4, -1.1, 5.1, 5.4, 0.3, 5.9, TEAM, { bevel: 0.2 }); });
        m.box(-16.2, 7, 10.4, -6.6, 9.8, 14.4, NIGHT);
        m.detail(() => G.stowage(m, 2.4, 8.6, 10.6, 8.6, 12.8, 12.4, { lids: 2, mat: SHELL }));
        G.towHook(m, 16.4, 4, 5.6);
        G.towHook(m, -18.2, 4, 5.4, { side: '-x' });
        G.tailLamp(m, -18.2, 5.8, 8.6);
        slope(m, [9, 10.6], [18.8, 6.6], (l) => { m.detail(() => G.headlamp(m, l * 0.6, 5.4, 1.5, 1)); m.box(l * 0.76, 1.4, 0, l * 0.9, 4.4, 0.8, NIGHT, { bevel: 0.2, side: PLASMA }); });
        m.detail(() => G.exhaust(m, [[-16, 2.4, 10.4], [-16, 2.4, 13], [-17.4, 2.4, 14.4]], 0.9, { shield: false }));
        G.hose(m, [[-7, 7.6, 13.4], [-5.4, 7, 12.6], [-5, 5.8, 11.4]], 0.45, S.copper);
    });
    slope(m, [9, 10.6], [18.8, 6.6], (l) => { m.detail(() => G.hatch(m, l * 0.26, 0, 0, 1.7, { mat: SHELL, rim: NIGHT })); for (const y of [-1.3, 0, 1.3]) G.periscope(m, l * 0.48, y, 0, y * 0.3, 0.7); G.plate(m, l * 0.62, -1, 0, l * 0.92, 1, 0.5, TEAM); });
    G.engineGrille(m, -14, -6.4, -9.4, 6.4, 10.6, { across: 'y', mat: S.steelDark });
    G.numberPlate(m, '-x', -18, 0, 6.4, 'T-66', { h: 1.5 });
    tools(m, 'top', -4, 11.6, 10.6, ['bar', 'shovel']);
    towCable(m, [[-5, -7.8, 10.8], [1, -8, 10.8], [2, -11, 10.8], [-3, -12.2, 10.8], [-5.4, -11, 10.8]]);
    places(m, { smoke: [[-12, 0, 11.4]], fire: [[-12, 3, 11], [5, 10, 13]], tow: [[17.8, 4, 5.6], [17.8, -4, 5.6], [-19.8, 4, 5.4], [-19.8, -4, 5.4]] });

    // Turret: a booth for the gunner in the middle, a gun on each side of it, two drums of rounds behind
    m.push().move(0, 0, 10.6);
    m.part('turret', { pivot: [0, 0, 0] });
    m.cyl(0, 0, -0.2, 1, 7.4, 7.2, S.gun, { n: 11, bottom: null });
    m.prism(cutRect(-9, -5.6, 6, 5.6, 2), 1, 3.6, NIGHT, { taper: 0.94 });
    m.extrude('y', [[-5, 3.4], [4.8, 3.4], [7.8, 5.6], [4.8, 10.8], [-5, 10.8]], -3.5, 3.5, SHELL, { bevel: 0.7 });
    slope(m, [4.8, 10.8], [7.8, 5.6], (l) => { m.box(0.7, -2.7, 0, l - 0.5, 2.7, 0.14, NIGHT, { top: M.glass('violet:3', { px: 2.7, py: 9, frame: 'ink:4' }) }); m.detail(() => m.box(-0.3, -3.1, 0, 0.5, 3.1, 1, NIGHT, { bevel: 0.2 })); });
    for (const side of ['+y', '-y']) G.visionBlock(m, side, 1.6, side === '+y' ? 3.5 : -3.5, 8.2, 3.2, 2);
    m.box(-5.4, -3.8, 10.6, 4.4, 3.8, 11.4, TEAM);
    m.detail(() => crewHatch(m, 0.6, 0, 11.4, 1.8, { blocks: 5, mat: SHELL, rim: NIGHT }));
    m.both((s) => {
        G.smokeLaunchers(m, 6, 4, 3.4, { n: 3, yaw: 0.5, spread: 0.6, r: 0.65 });
        // Drum with its axle across, a belt of rounds that runs from it into the gun
        m.detail(() => m.beam([-6.6, 5, 2.6], [-10.6, 5, 7.6], 1.6, 1.8, S.steelDark));
        m.push().move(-10.8, 0.9, 8.6).rotX(-RIGHT);
        m.lathe(0, 0, [[3.2, 0], [4, 0.7], [4, 7.4], [3.2, 8.2]], NIGHT, { n: 10, bands: [S.steelDark, M.bands(SHELL, [[2.2, 4.6, TEAM]]), S.steelDark], top: DECK });
        small(m, () => { m.lathe(0, 0, [[1.7, 8.1], [1.5, 8.9], [0, 9.1]], S.steelDark, { n: 8, ...RING }); for (let i = 0; i < 5; i++) m.push().rotZ((i * TAU) / 5).box(1.6, -0.35, 8.1, 3, 0.35, 8.6, S.pipe).pop(); });
        m.pop();
        m.pipe([[-10.2, 6, 12.4], [-7.4, 6.6, 13.4], [-4.2, 7.2, 12.4], [-1.6, 7.6, 9.8]], 1.05, ROUNDS, { n: 4 });
        if (s < 0) aerial(m, -4.6, 2.6, 11.2, 12, { lean: 0.12 });
    });
    m.part('radar', { parent: 'turret', pivot: [-3.4, 0, 11.4] });
    m.cyl(-3.4, 0, 11.3, 13, 0.8, 0.6, S.steelDark, { n: 5, top: null, bottom: null });
    m.extrude('x', [[-2.8, 13], [2.8, 13], [2.2, 15.2], [-2.2, 15.2]], -4, -2.9, SHELL, { bevel: 0.2 });
    m.detail(() => m.box(-2.95, -1.8, 13.4, -2.7, 1.8, 14.8, PLASMA));
    m.anim('radar', { kind: 'spin', part: 'radar', axis: [0, 0, 1], turnsPerSecond: 0.6 });

    const tilt = 0.2, axis = [Math.cos(tilt), 0, Math.sin(tilt)];
    m.part('barrel', { parent: 'turret', pivot: [0.6, 0, 6.8] });
    m.push().move(0.6, 0, 6.8).rotY(-tilt);
    m.push().rotX(-RIGHT).cyl(0, 0, -5, 5, 1.7, 1.7, S.steelDark, { n: 8, top: null, bottom: null }).pop();
    m.both(() => {
        // Housing with the motor on its back, a trough for spent cases, a ring in which the barrels run
        barrelled(m, 0, 7.6, 0, [[-6.6, 1.5], [-5.8, 2.6], [-2, 3], [3, 3.2], [4.4, 2.6]], SHELL, { n: 9, bands: [S.steelDark, SHELL, TEAM, S.steelDark] });
        m.detail(() => barrelled(m, -1.6, 9.8, 2.6, [[-3, 1.1], [2.2, 1.1], [3, 0.7]], S.steelDark, { n: 7 }));
        m.box(-1.8, 6.4, -4.4, 1.6, 8.8, -2.6, S.steelDark);
        m.beam([3.4, 7.6, -3], [10.4, 7.6, -3], 1.8, 0.8, S.steelDark);
        small(m, () => {
            barrelled(m, 0, 7.6, 0, [[9.4, 2.5], [9.4, 3.3], [10.8, 3.3], [10.8, 2.5]], S.steelLight, { n: 12, ...RING });
            for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; m.rod([4.2, 7.6 + Math.cos(a) * 2.7, Math.sin(a) * 2.7], [4.8, 7.6 + Math.cos(a) * 2.7, Math.sin(a) * 2.7], 0.34, S.pipe, { n: 5 }); }
        });
        m.point('muzzle', 24.4, 7.6, 0);
    });
    cluster(m, 'barrelsR', 7.6, 23.6, axis);
    cluster(m, 'barrelsL', -7.6, 23.6, axis);
    m.pop();
    m.pop();
}
