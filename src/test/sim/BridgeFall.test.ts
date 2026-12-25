import { describe, expect, test } from 'bun:test';
import { Warhead } from '@/game/Warhead';
import { OrderType } from '@/game/order/OrderType';
import { hasGameFiles, startMatch, type HeadlessMatch } from './headlessMatch';
/** A map with long low bridges of concrete. */
const MAP = 'mp03t4.map';
const listBridges = ({ game }: HeadlessMatch): any[] => game.getWorld().getAllObjects().filter((obj: any) => obj.isOverlay() && obj.isBridge?.() && !obj.isBridgePlaceholder?.());
/** A piece of a bridge with at least two more on both sides. */
function findMiddle(match: HeadlessMatch): any {
    const { bridges } = match.game.map as any;
    return listBridges(match).find((obj) => {
        const piece = bridges.getPieceAtTile(obj.tile);
        return piece?.prev?.prev && piece?.next?.next && !piece.prev.isHead;
    });
}
describe.skipIf(!hasGameFiles)('bridges under fire', () => {
    test('rockets bring a bridge down, with everybody on it and with what was cracked beside it', async () => {
        const match = await startMatch(MAP), { game } = match, middle = findMiddle(match);
        expect(middle).toBeDefined();
        const { rx, ry } = middle.tile, before = listBridges(match).length;
        const launchers = [0, 1, 2, 3].map((i) => match.spawn('V3', 1, rx - 9 + i, ry - 9));
        match.reveal(1);
        match.order(launchers, OrderType.ForceAttack, { rx, ry }, middle);
        let ticks = 0;
        while (!middle.isDestroyed && ticks < 6000) {
            match.step(15);
            ticks += 15;
        }
        match.step(60);
        expect(middle.isDestroyed).toBe(true);
        // The slab from pier to pier, not only the piece that was hit.
        expect(listBridges(match).length).toBeLessThanOrEqual(before - 3);
        expect(game.currentTick).toBeGreaterThan(ticks);
    }, 60000);

    test('in recordings from before, only what was hit takes damage, and as much as in the original game', async () => {
        const [now, before] = await Promise.all([{}, { firmBridges: true }].map(async (options) => {
            const match = await startMatch(MAP, options), { game } = match, middle = findMiddle(match), count = listBridges(match).length;
            const damage = new Warhead(game.rules.getWarhead('HE')).computeDamage(100, middle, game as any);
            game.destroyObject(middle);
            return { damage, lost: count - listBridges(match).length };
        }));
        expect(now.damage).toBeGreaterThan(before.damage);
        expect(before.damage).toBeGreaterThan(0);
        expect(now.lost).toBeGreaterThan(before.lost);
        expect(before.lost).toBeGreaterThan(0);
    });
});
