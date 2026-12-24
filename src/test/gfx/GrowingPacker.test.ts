import { describe, expect, test } from "bun:test";
import { GrowingPacker, type GrowingPackerBlock } from "@/engine/gfx/GrowingPacker";
interface Node {
    x: number;
    y: number;
    w: number;
    h: number;
    right?: Node;
    down?: Node;
}
/** The same rules written down as a tree: the part to the right of a block is looked through before the part below it. */
function packAsTree(blocks: readonly GrowingPackerBlock[]): (string | undefined)[] {
    let root: Node = { x: 0, y: 0, w: blocks[0].w, h: blocks[0].h };
    const find = (node: Node, w: number, h: number): Node | undefined =>
        node.right && node.down ? find(node.right, w, h) ?? find(node.down, w, h) : w <= node.w && h <= node.h ? node : undefined;
    return blocks.map(({ w, h }) => {
        let node = find(root, w, h);
        if (!node) {
            const down = w <= root.w, right = h <= root.h;
            const isWider = right && root.h >= root.w + w || !(down && root.w >= root.h + h) && right;
            if (!down && !right) {
                return undefined;
            }
            root = isWider
                ? { x: 0, y: 0, w: root.w + w, h: root.h, down: root, right: { x: root.w, y: 0, w, h: root.h } }
                : { x: 0, y: 0, w: root.w, h: root.h + h, right: root, down: { x: 0, y: root.h, w: root.w, h } };
            node = find(root, w, h)!;
        }
        node.down = { x: node.x, y: node.y + h, w: node.w, h: node.h - h };
        node.right = { x: node.x + w, y: node.y, w: node.w - w, h };
        return `${node.x},${node.y}`;
    });
}
function createBlocks(count: number, largest: number, seed: number): GrowingPackerBlock[] {
    let state = seed;
    const next = () => state = state * 48271 % 2147483647;
    return Array.from({ length: count }, () => ({ w: next() % largest, h: next() % largest }));
}
function places(blocks: readonly GrowingPackerBlock[]): (string | undefined)[] {
    return blocks.map(({ fit }) => fit && `${fit.x},${fit.y}`);
}
describe("Packing pictures into a texture", () => {
    test("every picture lies where it always lay", () => {
        for (let seed = 1; seed <= 60; seed++) {
            const blocks = createBlocks(5 + seed * 5, [3, 9, 60][seed % 3], seed);
            if (seed % 4) {
                blocks.sort((a, b) => (b.w - a.w) * 10000 + b.h - a.h);
            }
            new GrowingPacker().fit(blocks);
            expect(places(blocks)).toEqual(packAsTree(blocks));
        }
    });
    test("a soldier with thousands of pictures of one size is packed without looking at the same places again", () => {
        let looks = 0;
        const blocks = Array.from({ length: 20000 }, () => ({ get w() { looks++; return 24; }, h: 30 }) as GrowingPackerBlock);
        new GrowingPacker().fit(blocks);
        expect(new Set(places(blocks)).size).toBe(blocks.length);
        expect(looks).toBeLessThan(blocks.length * 8);
    });
});
