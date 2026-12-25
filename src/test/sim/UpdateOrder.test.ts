import { describe, expect, test } from 'bun:test';
import { NotifyTick } from '@/game/gameobject/trait/interface/NotifyTick';
import { HealthTrait } from '@/game/gameobject/trait/HealthTrait';
import { UpdateOrder } from '@/game/UpdateOrder';

/** A source of numbers of its own, so that a run can be repeated. */
function createRandom(seed: number) {
    return (count: number) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        return (seed >> 8) % count;
    };
}
interface Thing {
    id: number;
    isSpawned: boolean;
    [key: string]: any;
}
type Visit = (thing: Thing) => void;
const world: any = { currentTick: 0, traits: { filter: () => [] }, events: { dispatch() { } } };

function createThing(id: number, isTree: boolean, onVisit: Visit): Thing {
    const thing: Thing = {
        id,
        isSpawned: true,
        traits: { filter: () => [] },
        cachedTraits: { tick: [] },
        isTerrain: () => isTree,
        update(game: any) {
            onVisit(thing);
            for (const trait of thing.cachedTraits.tick) {
                trait[NotifyTick.onTick](thing, game);
            }
        },
    };
    thing.healthTrait = new HealthTrait(100, thing as any, 0.5, 0.25);
    thing.cachedTraits.tick.push(thing.healthTrait);
    return thing;
}
/** The plain way: everybody has a turn in every tick. */
class EverybodyOrder {
    private things = new Set<Thing>();
    add(thing: Thing) {
        this.things.add(thing);
    }
    delete(thing: Thing) {
        this.things.delete(thing);
    }
    wake() { }
    run(game: any) {
        for (const thing of [...this.things]) {
            if (thing.isSpawned) {
                thing.update(game);
            }
        }
    }
}
/** Trees and others that hurt, remove, bring back and add each other in the middle of the ticks. Returns all that can be seen from outside. */
function playThrough(order: { add(thing: any): void; delete(thing: any): unknown; run(game: any): void }, seed: number) {
    const random = createRandom(seed);
    const seen: string[] = [];
    const things: Thing[] = [];
    let visits = 0;
    const act = () => {
        const thing = things[random(things.length)];
        switch (random(7)) {
            case 0:
            case 1:
                thing.healthTrait.projectDamage(random(20));
                break;
            case 2:
                thing.healthTrait.inflictDamage(random(15), undefined, world);
                break;
            case 3:
                thing.healthTrait.healBy(random(9), undefined, world);
                break;
            case 4:
                if (thing.isSpawned) {
                    order.delete(thing);
                    thing.isSpawned = false;
                }
                break;
            case 5:
                if (!thing.isSpawned) {
                    order.add(thing);
                    thing.isSpawned = true;
                }
                break;
            default:
                create(random(3) > 0);
        }
    };
    const create = (isTree: boolean) => {
        const thing = createThing(things.length, isTree, ({ id }) => {
            visits++;
            if (!isTree) {
                seen.push(`turn of ${id}`);
                if (random(4) === 0) {
                    act();
                }
            }
        });
        things.push(thing);
        order.add(thing);
    };
    for (let i = 0; i < 60; i++) {
        create(i % 4 > 0);
    }
    for (let tick = 0; tick < 200; tick++) {
        world.currentTick = tick;
        if (random(3) === 0) {
            act();
        }
        order.run(world);
        seen.push(things.map(({ healthTrait }) => healthTrait.getProjectedHitPoints() + '/' + healthTrait.getHitPoints()).join(' '));
    }
    return { seen, visits };
}

describe('the order of updates', () => {
    test('leads to the same as a turn for everybody in every tick', () => {
        for (let seed = 1; seed <= 12; seed++) {
            const all = playThrough(new EverybodyOrder(), seed);
            const some = playThrough(new UpdateOrder(), seed);
            expect(some.seen.findIndex((line, i) => line !== all.seen[i])).toBe(-1);
            expect(some.seen.length).toBe(all.seen.length);
            expect(some.visits).toBeLessThan(all.visits);
        }
    });
    test('passes over trees that nobody hurt', () => {
        const order = new UpdateOrder();
        let visits = 0;
        const trees = Array.from({ length: 2000 }, (_, id) => createThing(id, true, () => visits++));
        const soldier = createThing(2000, false, () => visits++);
        [...trees, soldier].forEach((thing) => order.add(thing as any));
        for (let tick = 0; tick < 100; tick++) {
            world.currentTick = tick;
            order.run(world);
        }
        expect(visits).toBe(100);
        // A shot flies at one of them: it takes part until its projected hit points are the real ones again
        trees[1000].healthTrait.projectDamage(3);
        for (let tick = 0; tick < 100; tick++) {
            world.currentTick = tick;
            order.run(world);
        }
        expect(trees[1000].healthTrait.isSettled()).toBe(true);
        expect(visits).toBeLessThan(100 + 100 + 14);
        expect(order.size).toBe(2001);
    });
});
