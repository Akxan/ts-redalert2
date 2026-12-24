import { blowSilo } from "../air/rockets";
import { Surface } from "../core/GroundModel";
import { PIXEL_RISE } from "../core/SpriteBatch";
import { RAMPS } from "../core/VfxPalette";
import { hash } from "./beams";
import type { Anchor } from "./electricity";
import type { Point } from "./ScreenLine";
import type { Act, Stage } from "./Stage";
import { strokeBeside } from "./strokeShapes";
/** World units above the pad up to which the exhaust still reaches the ground. */
const PAD_REACH = 900;
const EXHAUST_SECONDS = 5;
const { fire } = RAMPS;
/** Length, width and colour of the layers of the jet, in pixels, from outside to inside. */
const JET = [[76, 15, fire[2]], [64, 12, fire[3]], [50, 9, fire[4]], [34, 6, fire[5]], [20, 4, fire[6]]] as const;
/** A big missile leaves its silo: fire below it, steam out of the shaft, dust that runs over the ground. */
export class Launch implements Act {
    private age = 0;
    private puffs = 0;
    /**
     * @param missile Where the middle of the missile is right now
     * @param nozzle Pixels from there down to its engine
     */
    constructor(private pad: Point, private missile: Anchor, private nozzle: number) { }
    play(stage: Stage, dt: number): boolean {
        this.age += dt;
        const { kit, random, particles, palette, ground } = stage.ctx;
        const { pad } = this;
        const middle = this.missile();
        const at = middle && { x: middle.x, y: Math.max(pad.y + 30, middle.y - this.nozzle * PIXEL_RISE), z: middle.z };
        const rise = at ? at.y - pad.y : Infinity;
        if (this.age > EXHAUST_SECONDS || (!at && this.age > 1.2)) {
            return false;
        }
        if (at) {
            strokeJet(stage, at, rise / PIXEL_RISE);
            blowSilo(stage.ctx.air, this, at, pad.y);
        }
        this.puffs += dt * 46;
        const puffs = stage.ctx.amount(Math.floor(this.puffs));
        this.puffs %= 1;
        for (let i = 0; i < puffs; i++) {
            const angle = random.next() * Math.PI * 2;
            const dx = Math.cos(angle);
            const dz = Math.sin(angle);
            if (at) {
                const x = at.x + random.spread(16);
                const z = at.z + random.spread(16);
                particles.spawn(kit.smoke, x, at.y - Math.min(rise, 420), z, random.spread(80), -random.range(60, 200), random.spread(80),
                    random.chance(0.6) ? 2 : 1);
            }
            if (rise < PAD_REACH && this.age < 1.6) {
                if (rise < 420) {
                    // The jet hits the ground and spreads.
                    particles.spawn(kit.flame, pad.x + dx * 50, pad.y + 12, pad.z + dz * 50, dx * 420, 40, dz * 420, 1, -1, 0.35);
                }
                const speed = random.range(420, 900) * (1 - this.age / 2);
                // Thicker than what rises from wet ground.
                particles.spawn(kit.smoke, pad.x + dx * 60, pad.y + 30, pad.z + dz * 60, dx * speed, random.range(20, 150), dz * speed, 2,
                    palette.row("steam"), 0.8);
                const x = pad.x + dx * 330;
                const z = pad.z + dz * 330;
                const surface = ground.surfaceAt(x, z);
                if (surface !== Surface.Water && stage.ctx.weather.wetness < 0.4) {
                    particles.spawn(kit.dust, x, ground.groundY(x, z) + 6, z, dx * speed * 0.6, 20, dz * speed * 0.6, 1, kit.surfaceRow(surface), 1.3);
                }
            }
        }
        if (at && random.chance(dt * 14)) {
            const isNear = rise < PAD_REACH;
            kit.flash(at.x, Math.max(pad.y, at.y - 200), at.z, isNear ? 520 : 330, "fire", 0.2, isNear ? 0.75 : 0.5);
        }
        if (this.age < 1.2 && random.chance(dt * 20)) {
            // The whole pad shakes: loose crumbs hop.
            const angle = random.next() * Math.PI * 2;
            const reach = random.range(260, 560);
            const x = pad.x + Math.cos(angle) * reach;
            const z = pad.z + Math.sin(angle) * reach;
            particles.spawn(kit.chip, x, ground.groundY(x, z) + 4, z, random.spread(40), random.range(160, 340), random.spread(40), 1, palette.row("dust"), 0.6);
        }
        return true;
    }
}
/** Flame out of the engine: white and wide at the top, it flutters and frays towards its end. */
function strokeJet({ front, beat }: Stage, nozzle: Point, reach: number): void {
    const flutter = hash(beat, 3) * 14;
    const sway = (hash(beat, 4) - 0.5) * 8;
    for (const [length, width, color] of JET) {
        const end = Math.min(reach, length + flutter);
        strokeBeside(front, nozzle, 0, 2, sway * (end / 70), -end, width, color, 1, 2, 0.5, 1);
    }
}
