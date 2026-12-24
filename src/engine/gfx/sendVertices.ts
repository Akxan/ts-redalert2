import type { BufferAttribute } from "three";
/** Sends some vertices to the graphics card, together with what it has not fetched yet: always one part, so that nothing piles up while nobody looks. */
export function sendVertices(attribute: BufferAttribute, from: number, to: number): void {
    const { updateRanges: [waiting], itemSize } = attribute;
    let start = from * itemSize, end = to * itemSize;
    if (waiting) {
        start = Math.min(start, waiting.start);
        end = Math.max(end, waiting.start + waiting.count);
    }
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(start, end - start);
    attribute.needsUpdate = true;
}
