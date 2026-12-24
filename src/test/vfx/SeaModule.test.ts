import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { Film } from '@/engine/vfx/core/OpenWater';
import { createSea, createSwimmer, TILE } from './seaFixture';

const count = (slicks: readonly { film: Film }[], film: Film) => slicks.filter((slick) => slick.film === film).length;

describe('animals of the sea', () => {
    test('a dead dolphin bleeds, comes up again and drifts for a while', () => {
        const { ctx, hasFailed, kill, pieces, run, slicks } = createSea();
        const fires: unknown[] = [];
        const blasts: unknown[] = [];
        ctx.signals.fire.on((fire) => fires.push(fire));
        ctx.signals.blast.on((blast) => blasts.push(blast));
        kill(createSwimmer('DLPH', 12, 20));
        run(3);
        expect(count(slicks, Film.Blood)).toBeGreaterThan(5);
        run(5);
        const body = pieces.find(({ views }) => views === 8);
        expect(body?.isFlesh).toBe(true);
        run(90);
        expect(pieces.includes(body!)).toBe(false);
        expect(fires.length + blasts.length).toBe(0);
        expect(hasFailed()).toBe(false);
    });
    test('a dead squid lets its ink go as well', () => {
        const { kill, pieces, run, slicks } = createSea();
        kill(createSwimmer('SQD', 12, 20));
        run(5);
        expect(count(slicks, Film.Ink)).toBeGreaterThan(5);
        expect(count(slicks, Film.Blood)).toBeGreaterThan(2);
        expect(pieces.some(({ views }) => views === 8)).toBe(true);
    });
    test('a wounded one leaves a trail', () => {
        const { hurt, objects, run, slicks } = createSea();
        const dolphin = createSwimmer('DLPH', 6, 20);
        objects.push(dolphin);
        hurt(dolphin, 60, 140);
        run(6, () => {
            dolphin.position.worldPosition.x += 6;
        });
        const places = slicks.map(({ x }) => x);
        expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(3 * TILE);
    });
    test('nothing gives away what the player must not see', () => {
        const { hurt, kill, pieces, run, shroud, slicks } = createSea();
        hurt(createSwimmer('DLPH', 6, 20, { submergibleTrait: { isSubmerged: () => true } }), 60, 140);
        shroud.isHidden = true;
        hurt(createSwimmer('DLPH', 12, 20), 60, 140);
        kill(createSwimmer('DLPH', 12, 20));
        run(8);
        expect(slicks.length + pieces.length).toBe(0);
    });
    test('erased ones and those on land are not ours', () => {
        const { kill, run, slicks } = createSea();
        kill(createSwimmer('DLPH', 12, 20, { deathType: DeathType.Temporal }));
        kill(createSwimmer('CAML', 34, 20));
        run(3);
        expect(slicks.length).toBe(0);
    });
});
describe('without the option for blood', () => {
    test('animals just go down', () => {
        const { hasFailed, kill, pieces, run, settings, slicks } = createSea();
        settings.gore.value = false;
        kill(createSwimmer('DLPH', 12, 20));
        kill(createSwimmer('SQD', 16, 20));
        run(9);
        expect(count(slicks, Film.Blood)).toBe(0);
        expect(pieces.length).toBe(0);
        expect(hasFailed()).toBe(false);
    });
    test('what is there already goes, oil and wood stay', () => {
        const { ctx, drop, kill, pieces, run, settings, slicks } = createSea();
        drop('plank', 3);
        ctx.water.spill(Film.Oil, 8 * TILE, 20 * TILE, 1);
        kill(createSwimmer('DLPH', 12, 20));
        run(9);
        expect(pieces.length).toBeGreaterThan(3);
        settings.gore.value = false;
        run(0.1);
        expect(pieces.map(({ sprite }) => sprite.name)).toEqual(['sea.plank', 'sea.plank', 'sea.plank']);
        expect(count(slicks, Film.Blood)).toBe(0);
        expect(count(slicks, Film.Oil)).toBeGreaterThan(0);
    });
});
test('nothing swims where there is no water', () => {
    const { ctx, drop, pieces, run, slicks } = createSea({ spec: () => ({ terrainType: TerrainType.Clear }) });
    drop('plank', 5);
    expect(ctx.water.spill(Film.Blood, 12 * TILE, 20 * TILE, 1)).toBe(false);
    run(3);
    expect(pieces.length + slicks.length).toBe(0);
});
test('the water carries nothing any more after the match', () => {
    const { ctx, system } = createSea();
    system.dispose();
    expect(ctx.water.spill(Film.Blood, 12 * TILE, 20 * TILE, 1)).toBe(false);
    expect(ctx.bodies.onFloat).toBeUndefined();
});
