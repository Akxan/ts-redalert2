import { afterEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Color } from '@/util/Color';
import { BodyType } from '@/engine/vfx/core/BodyPool';
import type { WreckTools } from '@/engine/vfx/wreck/WreckTools';
import { startExposure } from './exposureFixture';
import { placeAt } from './motionFixture';
import { boxCorners, createModel, createPlaces } from './pieceFixture';
import { FAST, Stillness, WARM } from './stillness';
import { createHouse, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

// On a screen that shows 120 or 144 pictures a second only small things save steps, and one must not see that: whatever moves is in another place in
// each picture. Aircraft, people and ships are tested together with their deaths.
afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const BLUE = new Color(0, 0, 200);
const TANK = { imageName: 'tank', isVoxel: true, remapable: true, turretName: 'tanktur', barrelName: 'tankbarl' };
const expectSmooth = (seen: Stillness, least: number, share = 0.05) => {
    const { moved, still, short } = seen.count();
    expect(moved).toBeGreaterThan(least);
    expect(still).toBe(0);
    expect(short).toBeLessThanOrEqual(share * moved);
};

describe.each([FAST, 144])('at %i pictures a second', (rate) => {
    test('a turret that is blown off flies and turns over in each of them', () => {
        const scene = createWreckScene(), { art, turrets } = scene.tools as WreckTools, seen = new Stillness();
        const { turret } = art.getVehicle(TANK)!;
        scene.run(WARM, rate);
        for (let i = 0; i < 6; i++) {
            turrets.throwOff({ art: turret!, row: art.getRow(TANK, BLUE)!, x: (8 + i) * TILE, y: 60, z: 12 * TILE, vx: 60 * i, vy: 540, vz: 0, direction: 30 * i });
        }
        for (let frame = 0; frame < 1.5 * rate; frame++) {
            scene.run(1 / rate, rate);
            scene.tools.turrets.flights.forEach((flight: any) => seen.note(flight, [flight.x, flight.y, flight.z, flight.flip * 100]));
        }
        expectSmooth(seen, rate);
    });

    test('the blocks and slabs of a building that falls', () => {
        const scene = createWreckScene(), seen = new Stillness(), { solids, slabs } = scene.tools as any;
        scene.run(WARM, rate);
        const house = createHouse(12, 12);
        scene.objects.push(house as any);
        scene.kill(house);
        for (let frame = 0; frame < 4 * rate; frame++) {
            scene.run(1 / rate, rate);
            for (const { body } of solids.pieces) {
                if (!body.isAsleep) {
                    seen.note(body, [body.x, body.y, body.z, ...Array.from<number>(body.rotation).map((value) => value * 100)]);
                }
            }
            for (const slab of slabs.slabs) {
                if (slab.delay <= 0) {
                    seen.note(slab, [slab.x, slab.y, slab.z, slab.lean * 100, slab.turn * 100]);
                }
            }
        }
        expectSmooth(seen, rate, 0.1);
    });

    test('small debris that takes turns, in its place and in its turn', () => {
        const { ctx, run } = startExposure([]), middle = placeAt(12, 12), places = new Stillness(), turns = new Stillness();
        const { source, places: { source: models } } = createPlaces({ PLANK: createModel('PLANK', boxCorners({ half: [50, 3.2, 10] })) });
        ctx.models.source = models;
        run(WARM, rate);
        const type = new BodyType({ sprite: ctx.kit.sprites.chip, palette: ctx.palette.row('master'), radius: 20, weight: 1.5, bounce: 0.3, rest: 60, models: ['PLANK'] });
        for (let i = 0; i < 8; i++) {
            ctx.bodies.spawn(type, middle.x + i * 90, 200, middle.z, 80 * i - 200, 500, 60);
        }
        run(1, rate, () => source.figures.forEach((figure) => {
            places.note(figure, figure.place.toArray());
            turns.note(figure, figure.turn.toArray());
        }));
        expectSmooth(places, 4 * rate);
        expectSmooth(turns, 4 * rate);
    });

    test('a pallet that a gale drives along', () => {
        const { ctx, run, blow, exposure } = startExposure([]), middle = placeAt(8, 12), seen = new Stillness();
        const { source, places: { source: models } } = createPlaces({ PC_PALLET: createModel('PC_PALLET', boxCorners({ half: [22, 14, 18] })) });
        ctx.models.source = models;
        run(WARM, rate);
        const type = new BodyType({ sprite: ctx.kit.sprites.chip, palette: ctx.palette.row('master'), radius: 15, weight: 0.3, bounce: 0.2, rest: 0.3, models: ['PC_PALLET'] });
        ctx.bodies.spawn(type, middle.x, 30, middle.z, 0, 0, 0);
        run(6, rate);
        const [pallet] = source.figures, start = pallet.place.clone();
        blow(2600, 0);
        run(2, rate, () => (exposure as any).things.count && seen.noteFigure(pallet));
        expect(pallet.place.distanceTo(start)).toBeGreaterThan(300);
        expectSmooth(seen, rate);
    });
});

test('what rests is not moved by that', () => {
    const { ctx, run } = startExposure([]), middle = placeAt(12, 12);
    const { source, places: { source: models } } = createPlaces({ PLANK: createModel('PLANK', boxCorners({ half: [50, 3.2, 10] })) });
    ctx.models.source = models;
    run(WARM, FAST);
    ctx.bodies.spawn(new BodyType({ sprite: ctx.kit.sprites.chip, palette: 0, radius: 20, weight: 1.5, bounce: 0.3, rest: 60, models: ['PLANK'] }), middle.x, 60, middle.z, 0, 0, 0);
    run(10, FAST);
    const [plank] = source.figures, place = plank.place.clone(), turn = new THREE.Quaternion().copy(plank.turn);
    run(1, FAST, () => expect([plank.place.distanceTo(place), plank.turn.angleTo(turn)].every((way) => way < 1e-3)).toBe(true));
});
