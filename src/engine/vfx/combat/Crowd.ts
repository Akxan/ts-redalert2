const PLACES = 32;
const SECONDS = 0.7;
const REACH = 640;
/** Notices when many explosions happen close together, so that each of them can be drawn smaller. */
export class Crowd {
    private x = new Float32Array(PLACES);
    private z = new Float32Array(PLACES);
    private power = new Float32Array(PLACES);
    private time = new Float64Array(PLACES).fill(-SECONDS);
    private next = 0;
    private now = 0;
    update(dt: number): void {
        this.now += dt;
    }
    /** Adds an explosion and returns the share of its full size it should get, 1 = all alone, about 0.2 = in a carpet. */
    enter(x: number, z: number, power: number): number {
        let load = 0;
        for (let i = 0; i < PLACES; i++) {
            const age = (this.now - this.time[i]) / SECONDS;
            const distance = Math.hypot(this.x[i] - x, this.z[i] - z) / REACH;
            if (age < 1 && distance < 1) {
                load += Math.min(1.5, Math.sqrt(this.power[i])) * (1 - age) * (1 - distance);
            }
        }
        const slot = this.next;
        this.next = (slot + 1) % PLACES;
        this.x[slot] = x;
        this.z[slot] = z;
        this.power[slot] = power;
        this.time[slot] = this.now;
        // A strong explosion is not covered up by weak ones around it.
        return 1 / (1 + (load * 0.55) / Math.max(0.6, Math.sqrt(power)));
    }
}
