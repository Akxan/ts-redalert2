// What every map is like. `at(degrees, cells)` and (s, t) count from the middle of the map, 0 degrees = right, 90 = down.
import { OLD } from './specs-old.mjs';
import { WEEK1 } from './specs-week1.mjs';
import { WEEK2 } from './specs-week2.mjs';
import { snowValley } from './valley15.mjs';
import { any, at, band, both, box, disc, grown, HOUSES, not, oval, Plan, ring, side, treeNames, wedge } from './plan.mjs';

export const SPECS = {
    arena: { name: 'Arena', players: 4, make(v) {
        const m = new Plan({ size: 85, sym: 'd4', seed: 'arena', variant: v });
        m.start(38, 38);
        m.high(both(disc(0, 0, 27), not(box(0, 0, 14.5, 14.5, 45))), 0.4).low(wedge(0, 12)).way(19, 19, { wide: 3 }).way(10, 10, { wide: 3 });
        m.paint('sand', disc(0, 0, 13)).paint('dirt', ring(27, 31), 2).speckle('lush', 0.22);
        m.ore(23, 47).gems(0, 0, 4.4).ore(0, 45, 4.6, { density: 0.8 });
        m.thing('CABUNK01', 7, 0).thing('CAOILD', 33, 18);
        m.hill(disc(26, 0, 0), 0);
        m.hill(disc(52, 20, 6), 2);
        m.wood(disc(52, 14, 8), 0.4).wood(ring(28, 34), 0.12);
        return m;
    } },
    lostlake: { name: 'Lost Lake', players: 4, naval: true, make(v) {
        const m = new Plan({ size: 91, sym: 'd2', seed: 'lostlake', variant: v });
        m.trees = treeNames('leafy');
        m.sea(oval(0, 0, 36, 32), 3).sea(disc(33, 26, 9)).land(disc(0, 0, 8), 1.5).land(disc(15, -12, 3.4), 1);
        m.start(43, 38, { r: 10.5 });
        m.ore(27, 48).ore(53, 23, 4.6, { density: 0.8 }).gems(0, 46, 3);
        m.high(oval(52, 0, 7, 9), 0.4).way(47, 7, { wide: 1 });
        m.hill(disc(12, 53, 6), 2).hill(disc(40, 55, 5), 1);
        m.thing('CAOILD', 2, 1).thing('CAHOSP', 0, 52, { images: false });
        m.wood(ring(34, 46), 0.34).wood(disc(0, 0, 8), 0.5).wood(disc(15, -12, 4), 0.5).speckle('lush', 0.4).beach(1.6);
        return m;
    } },
    xmas: { name: 'Merry Trail', players: 2, make(v) {
        const m = new Plan({ size: 67, sym: 'r2', theater: 'snow', seed: 'xmas', variant: v });
        m.start(-27, -20);
        m.track([[-8, 2], [-4, 2], [-4, -3], [0, -3], [0, 0]]);
        m.sea(oval(24, -20, 9, 6), 1.2);
        m.ore(-13, -30).ore(-33, -2, 4.6, { density: 0.8 }).gems(-20, 12, 2.8);
        m.town({ p: [-2, 2], q: [-2, 2], kinds: HOUSES.village, fill: 0.8 });
        m.high(oval(-8, 26, 10, 7), 1).way(-8, 18);
        m.hill(disc(-36, 14, 6), 2).hill(disc(8, -30, 5), 2);
        m.wood(band([[-40, 30], [-10, 10], [10, -10]], 9), 0.42).wood(disc(34, -4, 7), 0.4).speckle('lush', 0.2).speckle('sand', 0.08);
        return m;
    } },
};
Object.assign(SPECS, WEEK1, WEEK2, OLD);
// The same land for other rules: 'mw' has oil instead of ore, in 'du' all start in the middle.
const VARIANTS = { mp05mw: 'mp05t4', mp06mw: 'mp06t2', mp08mw: 'mp08t2', mp13mw: 'mp13s4', mp14mw: 'mp14t2', mp16mw: 'mp16s4', mp17mw: 'mp17t6', mp22mw: 'mp22s8', mp23mw: 'mp23t4', mp25mw: 'mp25t6', mp27mw: 'mp27t8', mp29mw: 'mp29u2', mp30mw: 'mp30s6', mp32mw: 'mp32s8', tn01mw: 'tn01t2', tn02mw: 'tn02s4', tn04mw: 'tn04t2',
    mp01du: 'mp01t4', mp05du: 'mp05t4', mp09du: 'mp09t3', mp13du: 'mp13s4', mp17du: 'mp17t6', mp18du: 'mp18s3', mp25du: 'mp25t6', mp27du: 'mp27t8', mp32du: 'mp32s8' };
for (const [id, from] of Object.entries(VARIANTS)) { const variant = id.slice(4); SPECS[id] = { ...SPECS[from], naval: false, variant, ...(variant === 'mw' ? { wells: true, money: false } : { duel: true }) }; }
SPECS.mp24du = { ...SPECS.mp24du, variant: 'du', duel: true };
SPECS.mp18du.players = 4;
SPECS.mp15mw = { name: 'Snow Valley', players: 4, variant: 'mw', wells: true, money: false, make: snowValley };
SPECS.mp15du = { name: 'Snow Valley', players: 4, variant: 'du', duel: true, make: snowValley };
void any; void at; void both; void box; void grown; void not; void side;
