import type { VfxRandom } from "../../core/VfxRandom";
import { Ease } from "./Ease";
/** World units that a gust or an explosion pushes somebody at most: a step. */
const MOST_WAY = 34;
/** Surprise from which on a gust moves his feet, and world units per unit of it. */
const SHOVED = 0.2;
const SHOVE = 26;
/** World units per second that the front of an explosion pushes him for a pressure of 1. */
const BLOWN = 420;
/** Seconds until he goes back to his place, and world units per second at which he does. */
const STAY: readonly [number, number] = [0.8, 2.2];
const RETURN = 46;
/** How far the air has pushed somebody from the place where the match has him. He stays there for a moment and goes back. */
export class Shove {
    /** World units. */
    x = 0;
    z = 0;
    /** World units per second. */
    speedX = 0;
    speedZ = 0;
    /** Where the last push has put him, seconds until he goes back. */
    private restX = 0;
    private restZ = 0;
    private stay = 0;
    private readonly toX = new Ease(0.24);
    private readonly toZ = new Ease(0.24);
    constructor(private readonly random: VfxRandom) { }
    get isAtRest(): boolean {
        return !this.x && !this.z && !this.restX && !this.restZ;
    }
    /**
     * @param give How easily he is moved, 0 = not at all
     * @param surprise How much stronger the wind has just become, along (x, z)
     * @param waits He does not go back yet: he lies or cowers
     * @param hurries The match wants him to walk, so he comes back at once
     */
    step(dt: number, give: number, surprise: number, x: number, z: number, pressure: number, shock: number, waits: boolean, hurries: boolean): void {
        const { random } = this;
        if (give > 0) {
            const push = shock > 0 ? pressure * BLOWN * dt : surprise > SHOVED && random.chance((surprise - SHOVED) * 7 * give * dt) ? SHOVE * random.range(0.5, 1.2) * Math.min(1.3, 0.5 + surprise) : 0;
            if (push > 0) {
                this.restX += x * push * give;
                this.restZ += z * push * give;
                this.stay = random.range(...STAY);
            }
        }
        const far = Math.hypot(this.restX, this.restZ);
        if (far > MOST_WAY) {
            this.restX *= MOST_WAY / far;
            this.restZ *= MOST_WAY / far;
        }
        this.stay -= waits ? 0 : dt;
        if (far > 0 && (this.stay <= 0 || hurries)) {
            const left = Math.max(0, far - RETURN * dt) / far;
            this.restX *= left;
            this.restZ *= left;
        }
        const { x: lastX, z: lastZ } = this;
        this.x = this.toX.step(this.restX, dt);
        this.z = this.toZ.step(this.restZ, dt);
        if (dt > 0) {
            this.speedX = (this.x - lastX) / dt;
            this.speedZ = (this.z - lastZ) / dt;
        }
    }
}
