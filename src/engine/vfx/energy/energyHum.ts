/** What a source sounds like: machines of the chronosphere and of storms, a hole in time, rays, rain below one cloud, welding, a foreign will, jammed radio. */
export type EnergyHumKind = "chronoHum" | "riftField" | "timeRay" | "stormCell" | "stormBrew" | "weldArc" | "mindHold" | "gapDrone";
interface Source {
    kind: EnergyHumKind;
    x: number;
    y: number;
    z: number;
    loudness: number;
    /** Of its pitch, 1 = as recorded. */
    rate: number;
}
const MOST = 48;
/** Everything that hums, burns or roars with energy right now. The effects write it in every frame, the sounds read it and wipe it. */
class EnergyHum {
    count = 0;
    readonly sources: Source[] = [];
    add(kind: EnergyHumKind, x: number, y: number, z: number, loudness: number, rate = 1): void {
        if (this.count >= MOST || loudness < 0.01) {
            return;
        }
        const source = this.sources[this.count] ??= { kind, x, y, z, loudness, rate };
        this.count++;
        source.kind = kind;
        source.x = x;
        source.y = y;
        source.z = z;
        source.loudness = loudness;
        source.rate = rate;
    }
    clear(): void {
        this.count = 0;
    }
}
/** There is one battlefield at a time. */
export const energyHum = new EnergyHum();
