/** What a source sounds like: idle coils, coils that charge, iron that a field holds. */
export type Hum = "coilHum" | "coilCharge" | "ironDrone";
interface Source {
    kind: Hum;
    x: number;
    y: number;
    z: number;
    loudness: number;
    /** Of its pitch, 1 = as recorded. */
    rate: number;
}
/** Everything in the field of the iron curtain that hums right now. Written anew in every frame, the sounds read it. */
class IronHum {
    count = 0;
    readonly sources: Source[] = [];
    begin(): void {
        this.count = 0;
    }
    add(kind: Hum, x: number, y: number, z: number, loudness: number, rate = 1): void {
        const source = this.sources[this.count] ??= { kind, x, y, z, loudness, rate };
        this.count++;
        source.kind = kind;
        source.x = x;
        source.y = y;
        source.z = z;
        source.loudness = loudness;
        source.rate = rate;
    }
}
/** There is one battlefield at a time. */
export const ironHum = new IronHum();
