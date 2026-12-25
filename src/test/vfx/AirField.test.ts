import { describe, expect, test } from 'bun:test';
import { AirKind } from '@/engine/vfx/air/AirField';
import { getPush } from '@/engine/vfx/air/front';
import { getDiscSpeed, getGroundShare, getInflow, getOutflow } from '@/engine/vfx/air/rotor';
import { createAir, METER, STEP } from './airFixture';

const { hypot, max, abs } = Math;
/** A helicopter that hovers above the middle of the world. */
const hover = (height: number, x = 0, z = 0) => ({ x, y: height, z, floor: 0, radius: 185, power: 1, speed: getDiscSpeed(8.5, 8.2) });

/** The largest change of the air between neighbours along a line, in units per second for each unit of way. */
function findSteepest(read: (way: number) => { x: number; y: number; z: number }, from: number, to: number, step = 1): number {
    let steepest = 0, before = read(from);
    for (let way = from + step; way <= to; way += step) {
        const now = { ...read(way) };
        steepest = max(steepest, hypot(now.x - before.x, now.y - before.y, now.z - before.z) / step);
        before = now;
    }
    return steepest;
}

describe('Rotor', () => {
    test('the weight of the machine decides how fast the air goes through the blades', () => {
        expect(getDiscSpeed(8.5, 8.2) / METER).toBeCloseTo(12.7, 0);
        expect(getDiscSpeed(11.5, 8.7) / METER).toBeCloseTo(14, 0);
        expect(getDiscSpeed(21.5, 5.8, 2) / METER).toBeCloseTo(20.2, 0);
    });
    test('needs less of it in flight, and nothing arrives on the ground from high above', () => {
        expect(getInflow(0)).toBe(1);
        expect(getInflow(1)).toBeCloseTo(0.786, 2);
        expect(getInflow(4)).toBeLessThan(0.27);
        expect(getGroundShare(0, 185)).toBe(1);
        expect(getGroundShare(500, 185)).toBeGreaterThan(0.8);
        expect(getGroundShare(5 * 185, 185)).toBeGreaterThan(0.35);
        expect(getGroundShare(5 * 185, 185)).toBeLessThan(0.6);
        expect(getGroundShare(1900, 185)).toBe(0);
    });
    test('blows down below the blades and outwards over the ground, hardest at the edge of the disc', () => {
        const { air, run, blow } = createAir(), key = {};
        run(4, () => air.wash(key, hover(500)));
        const below = blow(0, 300, 0), edge = blow(190, 10, 0), further = blow(500, 10, 0), away = blow(1100, 10, 0);
        expect(below.y / METER).toBeLessThan(-14);
        expect(hypot(below.x, below.z)).toBeLessThan(40);
        expect(edge.x / METER).toBeGreaterThan(16);
        expect(edge.x / METER).toBeLessThan(36);
        expect(edge.x).toBeGreaterThan(further.x * 1.5);
        expect(further.x / METER).toBeGreaterThan(4);
        expect(away.isFelt).toBeFalse();
        // The same to all sides.
        expect(blow(-190, 10, 0).x).toBeCloseTo(-edge.x, 3);
        expect(blow(0, 10, -190).z).toBeCloseTo(-edge.x, 3);
    });
    test('closes its circle: up at the outer edge, and back in above the blades', () => {
        const { air, run, blow } = createAir(), key = {};
        run(4, () => air.wash(key, hover(400)));
        expect(blow(520, 250, 0).y).toBeGreaterThan(60);
        expect(blow(300, 540, 0).x).toBeLessThan(-60);
        expect(blow(0, 440, 0).y).toBeLessThan(-300);
        expect(blow(0, 900, 0).isFelt).toBeFalse();
    });
    test('has no steps anywhere in space', () => {
        const { air, run, blow } = createAir(), key = {};
        run(4, () => air.wash(key, hover(400)));
        for (const height of [0, 20, 100, 250, 390, 410, 600]) {
            expect(findSteepest((way) => blow(way, height, 7), -1200, 1200)).toBeLessThan(70);
        }
        for (const x of [0, 60, 150, 190, 300, 520, 800]) {
            expect(findSteepest((way) => blow(x, way, 11), 0, 1000)).toBeLessThan(40);
        }
    });
    test('trails behind a machine that flies, and is left behind by a fast one', () => {
        const slow = createAir(), key = {};
        slow.run(3, (time) => slow.air.wash(key, hover(500, 300 * time)));
        const at = 300 * 3;
        slow.air.forEachSource((x) => expect(x).toBeLessThan(at - 80));
        const strongest = (scene: ReturnType<typeof createAir>, middle: number) => {
            let most = 0;
            for (let x = middle - 2500; x < middle + 1000; x += 40) {
                most = max(most, hypot(scene.blow(x, 5, 60).x, scene.blow(x, 5, 60).z));
            }
            return most;
        };
        const fast = createAir();
        fast.run(3, (time) => fast.air.wash(key, hover(500, 2000 * time)));
        expect(strongest(fast, 6000)).toBeLessThan(strongest(slow, at) * 0.2);
    });
    test('builds up, dies down to exactly nothing, and never jumps in between', () => {
        const { air, run, blow } = createAir(), key = {};
        let before = 0, largest = 0;
        const watch = () => {
            const { speed } = blow(200, 10, 40);
            largest = max(largest, abs(speed - before));
            before = speed;
        };
        run(3, () => {
            air.wash(key, hover(300));
            watch();
        });
        expect(before).toBeGreaterThan(700);
        run(8, watch);
        // The gusts in it come and go four times a second.
        expect(largest).toBeLessThan(170);
        expect(blow(200, 10, 40)).toMatchObject({ x: 0, y: 0, z: 0, isFelt: false });
        expect(air.isCalm(200, 40)).toBeTrue();
        expect(air.hasWash).toBeFalse();
    });
    test('the speed along the ground is the same in the shaders', () => {
        expect(getOutflow(0)).toBe(0);
        expect(getOutflow(1)).toBeCloseTo(0, 6);
        // Roots and powers are taken of it: a hair below zero spreads as black patches.
        expect(Math.min(...Array.from({ length: 5000 }, (_, i) => getOutflow(0.95 + i / 90000)))).toBeGreaterThanOrEqual(0);
        expect(max(...Array.from({ length: 200 }, (_, i) => getOutflow(i / 200)))).toBeCloseTo(1, 2);
    });
});

describe('Explosion', () => {
    test('throws outwards when its front arrives, pulls back later, and is over then', () => {
        const { air, run, blow } = createAir();
        air.blast(0, 20, 0, 250);
        const felt: number[] = [];
        run(3, () => felt.push(blow(700, 20, 0).x));
        const push = max(...felt), pull = Math.min(...felt);
        expect(felt[2]).toBe(0);
        expect(push).toBeGreaterThan(500);
        expect(pull).toBeLessThan(-0.1 * push);
        expect(pull).toBeGreaterThan(-0.4 * push);
        expect(felt.indexOf(pull)).toBeGreaterThan(felt.indexOf(push));
        expect(felt[felt.length - 1]).toBe(0);
        expect(air.isCalm(0, 0)).toBeTrue();
    });
    test('gets weaker with the distance and does not reach further than seven fireballs', () => {
        const { air, run, blow } = createAir();
        air.blast(0, 20, 0, 90);
        const most = [90, 200, 400, 600, 640].map(() => 0);
        run(2, () => [90, 200, 400, 600, 640].forEach((x, i) => (most[i] = max(most[i], blow(x, 20, 0).x))));
        expect(most[0]).toBeGreaterThan(most[1]);
        expect(most[1]).toBeGreaterThan(most[2]);
        expect(most[2]).toBeGreaterThan(most[3]);
        expect(most[4]).toBe(0);
    });
    test('a house keeps most of it away from what is behind it', () => {
        const isHouse = (x: number, z: number) => x > 300 && x < 700 && abs(z) < 300;
        const strongest = (roof: number) => {
            const { air, run, blow } = createAir((x, z) => (isHouse(x, z) ? roof : -1e6));
            let behind = 0, beside = 0, above = 0, far = 0;
            air.blast(0, 40, 0, 250);
            run(2.5, () => {
                behind = max(behind, blow(800, 40, 0).x);
                beside = max(beside, blow(0, 40, 800).z);
                above = max(above, blow(600, 1000, 0).x);
                far = max(far, blow(1500, 40, 0).x);
            });
            return { behind, beside, above, far };
        };
        const open = strongest(-1e6), covered = strongest(400);
        expect(covered.behind).toBeLessThan(open.behind * 0.45);
        expect(covered.beside).toBeCloseTo(open.beside, 5);
        expect(covered.above).toBeGreaterThan(open.above * 0.8);
        expect(covered.far / open.far).toBeGreaterThan(covered.behind / open.behind);
    });
    test('a nuclear one pulls back for a long time', () => {
        const { air, run, blow } = createAir();
        air.blast(0, 20, 0, 1500);
        let pulled = 0;
        run(12, () => (pulled += blow(2000, 20, 0).x < -20 ? STEP : 0));
        expect(pulled).toBeGreaterThan(2);
        expect(blow(2000, 20, 0).isFelt).toBeFalse();
    });
    test('its front is felt once at every place and told to who sleeps', () => {
        const { air, run } = createAir(), swept: number[] = [];
        air.blast(0, 0, 0, 250);
        let shocks = 0;
        run(3, () => {
            shocks = max(shocks, air.shockAt(600, 0, 0));
            air.forEachSource((_x, _z, reach, _strength, kind, before) => {
                expect(kind).toBe(AirKind.Blast);
                swept.push(before < 600 && reach >= 600 ? 1 : 0);
            });
        });
        expect(swept.reduce((sum, one) => sum + one)).toBe(1);
        expect(shocks).toBeGreaterThan(0.3);
    });
    test('push and pull have no steps', () => {
        for (const pull of [1, 3.2]) {
            let before = getPush(-1, pull);
            for (let behind = -1; behind < 8; behind += 0.01) {
                const now = getPush(behind, pull);
                expect(abs(now - before)).toBeLessThan(0.05);
                before = now;
            }
            expect(before).toBe(0);
        }
    });
});

describe('Jets, trails and fires', () => {
    test('a jet blows to one side only, wider and slower with the distance', () => {
        const { air, run, blow } = createAir(), key = {};
        run(1, () => air.jet(key, 0, 50, 0, -1, 0, 0, 3000, 12));
        const near = blow(-80, 50, 0).x, far = blow(-600, 50, 0).x;
        expect(near).toBeLessThan(-2500);
        expect(far).toBeLessThan(-300);
        expect(far).toBeGreaterThan(-900);
        expect(blow(80, 50, 0).isFelt).toBeFalse();
        expect(blow(-80, 50, 60).x).toBeGreaterThan(near * 0.05);
        expect(abs(blow(-600, 50, 60).x)).toBeGreaterThan(abs(far) * 0.3);
        run(2);
        expect(blow(-80, 50, 0).isFelt).toBeFalse();
    });
    test('what passes drags the air along, and that comes to rest', () => {
        const { air, run, blow } = createAir(), key = {};
        run(1, (time) => air.pass(key, 600 * time, 30, 0, 600, 0, 0, 60));
        expect(blow(520, 30, 0).x).toBeGreaterThan(60);
        expect(blow(520, 30, 0).x).toBeLessThan(300);
        expect(blow(900, 30, 0).isFelt).toBeFalse();
        run(2);
        expect(blow(520, 30, 0).isFelt).toBeFalse();
        expect(air.isCalm(520, 0)).toBeTrue();
    });
    test('behind wings the air turns: down in the middle and up outside', () => {
        const { air, run, blow } = createAir(), key = {}, height = 900, span = 300;
        run(1, (time) => air.pass(key, 900 * time, height, 0, 900, 0, 0, 60, span, 300_000));
        const sunk = (300_000 / (2 * Math.PI * span)) * 0.4;
        const middle = blow(900 - 360, height - sunk, 0), left = blow(900 - 360, height - sunk, -260), right = blow(900 - 360, height - sunk, 260);
        expect(middle.y).toBeLessThan(-150);
        expect(left.y).toBeGreaterThan(80);
        expect(right.y).toBeCloseTo(left.y, 1);
    });
    test('near the ground its two whirls run apart and are felt beside its way until they are over', () => {
        const { air, run, blow } = createAir(), key = {}, span = 236;
        let x = -1000;
        run(5 / 3, () => air.pass(key, (x += 1100 * STEP), 260, 0, 1100, 0, 0, 50, span, 470_000));
        const outwards = (z: number) => blow(-300, 15, z).z * Math.sign(z);
        // Where the air runs outwards fastest is right below a whirl.
        const find = () => Array.from({ length: 60 }, (_, i) => i * 10 + 5).reduce((best, z) => (outwards(z) > outwards(best) ? z : best));
        const first = find();
        run(1, () => air.pass(key, (x += 1100 * STEP), 260, 0, 1100, 0, 0, 50, span, 470_000));
        const later = find();
        expect(later).toBeGreaterThan(first + 40);
        expect(later).toBeLessThan(2 * span);
        expect(outwards(later)).toBeGreaterThan(80);
        expect(outwards(-later)).toBeCloseTo(outwards(later), 1);
        run(3);
        expect(blow(-300, 15, later).isFelt).toBeFalse();
    });
    test('air rises above a fire and comes in along the ground', () => {
        const { air, run, blow } = createAir(), key = {};
        run(4, () => air.heat(key, 0, 0, 0, 60, 0.15));
        expect(blow(0, 200, 0).y / METER).toBeGreaterThan(6);
        expect(blow(0, 200, 0).y / METER).toBeLessThan(12);
        expect(blow(90, 10, 0).x).toBeLessThan(-30);
        expect(blow(0, 10, -90).z).toBeGreaterThan(30);
        run(8);
        expect(blow(0, 200, 0).isFelt).toBeFalse();
    });
    test('a small whirl turns around its middle', () => {
        const { air, run, blow } = createAir(), key = {};
        run(3, () => air.whirl(key, 0, 0, 0, 200, 500));
        expect(blow(90, 10, 0).z).toBeLessThan(-300);
        expect(blow(-90, 10, 0).z).toBeGreaterThan(300);
        expect(blow(0, 10, 90).x).toBeGreaterThan(300);
        expect(blow(230, 10, 0).isFelt).toBeFalse();
    });
    test('nonsense is not heard', () => {
        const { air, run, blow } = createAir();
        run(0.5, () => {
            air.blast(NaN, 0, 0, 100);
            air.blast(0, 0, 0, NaN);
            air.jet({}, 0, 0, 0, NaN, 0, 0, 100, 10);
            air.wash({}, { ...hover(100), y: Infinity });
            air.pass({}, 0, 0, NaN, 0, 0, 0, 10);
        });
        expect(blow(10, 10, 10)).toMatchObject({ x: 0, y: 0, z: 0, isFelt: false });
    });
    test('hundreds of sources are neither lost nor kept', () => {
        const { air, run, blow } = createAir();
        for (let round = 0; round < 5; round++) {
            for (let i = 0; i < 300; i++) {
                air.blast(i * 20, 0, 0, 40);
                air.heat({}, i * 20, 0, 0, 40, 0.1);
            }
            run(0.1);
        }
        expect(blow(200, 60, 0).isFelt).toBeTrue();
        run(9);
        let count = 0;
        air.forEachSource(() => count++);
        expect(count).toBe(0);
    });
});

describe('Bounds of the sources', () => {
    test('nobody misses anything: the air is the same as when every source is asked', () => {
        const { air, wind, run } = createAir(), keys = Array.from({ length: 12 }, () => ({})), { sin, cos } = Math;
        wind.x = 160;
        wind.z = -90;
        run(1.2, (time) => {
            keys.forEach((key, i) => {
                const x = sin(i * 2.4) * 900, z = cos(i * 1.7) * 900, turn = i * 0.9;
                if (i < 4) {
                    air.heat(key, x, 0, z, 40 + 30 * i, 0.3 + i);
                }
                else if (i < 7) {
                    air.jet(key, x, 60, z, cos(turn), 0.3 * sin(turn), sin(turn), 2500, 8 + i);
                }
                else if (i < 9) {
                    air.wash(key, { ...hover(300, x + time * 300, z), radius: 150 });
                }
                else {
                    air.pass(key, x + time * 700 * cos(turn), 80 * (i - 8), z + time * 700 * sin(turn), 700 * cos(turn), 0, 700 * sin(turn), 50, i > 9 ? 460 : 0, 150000);
                }
            });
            if (time > 0.8 && time < 0.8 + STEP) {
                air.blast(200, 20, -300, 300);
            }
        });
        const { bounds } = air as unknown as { bounds: Float64Array }, flow = { x: 0, y: 0, z: 0 }, places: number[][] = [];
        for (let x = -1500; x <= 1500; x += 75) {
            for (let z = -1500; z <= 1500; z += 75) {
                places.push([x, 5, z], [x, 140, z], [x, 420, z]);
            }
        }
        const ask = () => places.map(([x, y, z]) => {
            flow.x = flow.y = flow.z = 0;
            return [air.sourcesAt(x, y, z, flow), flow.x, flow.y, flow.z];
        });
        const quick = ask();
        for (let at = 0; at < bounds.length; at += 9) {
            bounds.set([Infinity, -Infinity, Infinity], at + 6);
        }
        const whole = ask();
        expect(quick).toEqual(whole);
        expect(whole.filter(([isFelt]) => isFelt).length).toBeGreaterThan(500);
    });
});
