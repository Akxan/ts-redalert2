const STEP = 0.11;
/** Light while the power fails and while it comes back, in steps. */
const FAILING = [1, 0.4, 1, 0, 0.7, 0.2, 0.5, 0, 0.25];
const RETURNING = [0.6, 0, 0.3, 1, 0.5];
/** Light of a building whose power comes and goes: it stutters instead of switching. */
export class PowerFlicker {
    /** 0 = dark, 1 = full light. */
    level = 0;
    private isPowered?: boolean;
    private clock = Infinity;
    private shocked = 0;
    /** Current from outside makes the light stutter for some seconds. */
    shock(seconds: number): void {
        this.shocked = Math.max(this.shocked, seconds);
    }
    /** The first call only tells how it is: what comes into view without power has been dark for long. */
    update(isPowered: boolean, dt: number): void {
        this.clock = isPowered === (this.isPowered ?? isPowered) ? this.clock + dt : 0;
        this.isPowered = isPowered;
        const steps = isPowered ? RETURNING : FAILING;
        this.level = steps[Math.floor(this.clock / STEP)] ?? (isPowered ? 1 : 0);
        if (this.shocked > 0) {
            this.level *= FAILING[Math.floor(this.shocked / STEP) % FAILING.length];
            this.shocked -= dt;
        }
    }
}
