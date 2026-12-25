const PLACES = 48;
/** Where explosions have changed the ground in the last moments. The match marks them too, but only by the tile. */
export class RecentHits {
    private readonly x = new Float32Array(PLACES);
    private readonly z = new Float32Array(PLACES);
    private readonly times = new Float64Array(PLACES).fill(-Infinity);
    private next = 0;
    note(x: number, z: number, time: number): void {
        const i = this.next;
        this.next = (i + 1) % PLACES;
        this.x[i] = x;
        this.z[i] = z;
        this.times[i] = time;
    }
    /** Whether something hit so close to a place since a time. */
    hasNear(x: number, z: number, reach: number, since: number): boolean {
        for (let i = 0; i < PLACES; i++) {
            if (this.times[i] >= since && Math.hypot(this.x[i] - x, this.z[i] - z) < reach) {
                return true;
            }
        }
        return false;
    }
}
