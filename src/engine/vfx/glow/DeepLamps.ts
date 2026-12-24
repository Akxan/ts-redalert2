import type { LampSink } from "../core/LampLight";
/** Grass and soil swallow blue and violet: light has to be deeper than the glow in the air to keep its colour on them. */
export class DeepLamps implements LampSink {
    private sink?: LampSink;
    private readonly known = new Map<number, number>();
    over(sink: LampSink): LampSink {
        this.sink = sink;
        return this;
    }
    add(x: number, y: number, z: number, reach: number, color: number, strength: number): void {
        let deep = this.known.get(color);
        if (deep === undefined) {
            this.known.set(color, deep = deepen(color));
        }
        this.sink!.add(x, y, z, reach, deep, strength);
    }
}
function deepen(color: number): number {
    const most = Math.max(1, color >> 16 & 255, color >> 8 & 255, color & 255);
    const channel = (shift: number) => Math.round(most * ((color >> shift & 255) / most) ** 1.9) << shift;
    return channel(16) | channel(8) | channel(0);
}
