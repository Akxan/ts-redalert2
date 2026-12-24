import type { BeamColors } from "./beamColors";
import { hash } from "./beams";
import type { Anchor } from "./electricity";
import type { Act, Stage } from "./Stage";
import { strokeBeside } from "./strokeShapes";
import type { ObjectShape } from "./weaponEnergy";
const TRAIL_ROWS = 5;
/** A thin bright line that passes over something and leaves twinkling points: it hides, appears or changes. */
export class Sweep implements Act {
    private age = 0;
    /** @param upwards Things that appear are revealed from the ground up */
    constructor(private anchor: Anchor, private shape: ObjectShape, private upwards: boolean, private colors: BeamColors,
        private seconds: number = 0.5) { }
    play({ front, beat }: Stage, dt: number): boolean {
        this.age += dt;
        const base = this.anchor();
        const progress = this.age / this.seconds;
        if (!base || progress >= 1) {
            return false;
        }
        const { colors, upwards } = this;
        const { width, height } = this.shape;
        const front0 = (upwards ? progress : 1 - progress) * height * 1.1;
        for (let row = 0; row < TRAIL_ROWS; row++) {
            const up = front0 + (upwards ? -row : row) * 2.5;
            const reach = width * 0.55 * Math.sqrt(Math.max(0, 1 - ((up - height * 0.45) / (height * 0.7)) ** 2));
            if (reach > 1) {
                strokeBeside(front, base, -reach, up, reach, up, 1, row === 0 ? colors.core : row < 3 ? colors.light : colors.bright,
                    row === 0 ? 0.9 : 0.6 - row * 0.1);
            }
        }
        for (let i = 0; i < 4; i++) {
            const seed = Math.floor(beat / 2) + i * 37;
            const up = hash(seed, 1) * height;
            const passed = upwards ? up < front0 : up > front0;
            if (passed) {
                const right = (hash(seed, 2) - 0.5) * width * 0.9;
                strokeBeside(front, base, right - 1, up, right + 1, up, 1, colors.light);
                strokeBeside(front, base, right, up - 1, right, up + 1, 1, colors.core);
            }
        }
        return true;
    }
}
