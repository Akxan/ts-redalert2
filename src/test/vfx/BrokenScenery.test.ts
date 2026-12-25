import { describe, expect, test } from 'bun:test';
import { BrokenScenery, describeBoxes, isBoxes } from '@/engine/vfx/wreck/match/BrokenScenery';
import type { SmallDeath } from '@/engine/vfx/wreck/death/SmallBreak';
import { BreachCause } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
const FIGURE = { model: { name: 'FENCE01' } }, TILE = { rx: 4, ry: 6, z: 0 };
function createThing(name: string, rules = {}) {
    return { name, rules, tile: TILE, art: { imageName: name, foundation: { width: 1, height: 1 } }, isOverlay: () => true, isTerrain: () => false, position: { worldPosition: { x: 1024, y: 0, z: 1536 } } } as any;
}
function createScenery() {
    const handlers = new Map<EventType, (event: any) => void>(), shown: { death: SmallDeath; dirX: number; dirZ: number }[] = [];
    let last: unknown;
    // The models of the 3D view have lost it when the match tells that it is gone.
    const ctx = { models: { find: () => undefined, findGone: (thing: unknown) => (thing === last ? FIGURE : undefined) }, random: { next: () => 0.25 } };
    new BrokenScenery({ on: (type: EventType, handler: any) => handlers.set(type, handler), isRevealed: () => true } as any, ctx as any, (death, push) => shown.push({ death, ...push }));
    return {
        shown,
        take: (thing: unknown) => { last = thing; handlers.get(EventType.ObjectUnspawn)!({ gameObject: thing }); },
        breakRock: (cause = BreachCause.Rock, power = 120) => handlers.get(EventType.TerrainBreach)!({ cause, center: TILE, cells: [], blow: { x: 3, y: 4 }, power }),
    };
}
describe('scenery that a shell breaks', () => {
    test('breaks as the model that stood there, away from the shell', () => {
        const { shown, take, breakRock } = createScenery();
        take(createThing('FENCE01'));
        breakRock();
        expect(shown).toHaveLength(1);
        const [{ death, dirX, dirZ }] = shown;
        expect(death.look?.figure).toBe(FIGURE as any);
        expect(death).toMatchObject({ fabric: 'wood', cause: 'shell' });
        expect([dirX, dirZ]).toEqual([0.6, 0.8]);
    });
    test('leaves boulders, ore, crates with a prize and whatever is taken away without a blow to others', () => {
        const { shown, take, breakRock } = createScenery();
        for (const rules of [{ isARock: true }, { tiberium: true }, { crate: true }]) {
            take(createThing('FENCE01', rules));
            breakRock();
        }
        take(createThing('FENCE01'));
        breakRock(BreachCause.Collapse);
        breakRock();
        expect(shown).toEqual([]);
    });
    test('knows a stack of boxes, which the match counts among the trees', () => {
        expect(isBoxes({ name: 'BOXES02' } as any)).toBe(true);
        expect(isBoxes({ name: 'TREE01' } as any)).toBe(false);
        expect(describeBoxes(createThing('BOXES02'), FIGURE as any)).toMatchObject({ fabric: 'wood', look: { figure: FIGURE } });
    });
});
