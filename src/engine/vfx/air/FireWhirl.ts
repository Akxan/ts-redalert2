import { CloudKind } from "../core/cloudShader";
import { Animation, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { AirKind, airField, WHIRL_SPEED, WHIRL_WALL, type AirSource } from "./AirField";
const TAU = Math.PI * 2;
/** Share of the reach of a tornado within which it draws fires into itself, and world units of a fire that fill it with flames. */
const FEEDING = 0.42;
const FULL = 110;
/** Seconds until it burns, and until it has burned out when nothing feeds it any more. */
const CATCH_SECONDS = 0.9;
const BURN_SECONDS = 4.5;
/** Strands of fire around its middle, how often they wind up to the top, and world units up to there: at least and with all its flames. */
const STRANDS = 3;
const WINDINGS = 1.3;
const HEIGHT = [260, 950] as const;
/** Radius at the ground and at the top, as shares of the wall of the whirl. */
const WIDTH = [0.3, 0.85] as const;
/** Flames and embers per second with all its flames, and how large they are. */
const FLAMES = 130;
const EMBERS = 70;
const SIZE = [1.5, 2.9] as const;
const LIGHT_SECONDS = 0.11;
/** A tornado that runs over something that burns takes the fire along: flames wind up around its middle until there is nothing left to burn. 3D view only. */
export class FireWhirl {
    /** 0..1, how much of it burns. */
    fuel = 0;
    private turn = 0;
    private light = 0;
    private found = 0;
    private readonly flame: ParticleType;
    private readonly ember: ParticleType;
    constructor(private readonly ctx: VfxContext) {
        const { kit: { sprites }, palette } = ctx, fire = palette.row("fire");
        this.flame = new ParticleType({
            sprite: sprites.flame, palettes: [fire], life: [0.3, 0.62], lit: false, animation: Animation.Loop, fps: 15, coverage: [0.5, 1, 1, 0.3], nearer: 14, cloud: CloudKind.Flame,
        });
        this.ember = new ParticleType({
            sprite: sprites.dot, palettes: [fire, fire, palette.row("ember")], life: [0.8, 2.4], lit: false, gravity: -60, drag: 0.5, wind: 1, jitter: 900, nearer: 16, priority: 0,
        });
    }
    /** @param dt Seconds at match speed */
    update(dt: number): void {
        const { ctx: { weather: { whirl }, ground, view, random, particles, kit } } = this;
        if (!whirl && this.fuel < 0.02 || !viewFrame.isSolid || !dt) {
            this.fuel = whirl ? this.fuel : 0;
            return;
        }
        this.found = 0;
        if (whirl) {
            airField.forEachOf(AirKind.Heat, this.feed);
        }
        const goal = Math.min(1, this.found);
        this.fuel += (goal - this.fuel) * (1 - Math.exp(-dt / (goal > this.fuel ? CATCH_SECONDS : BURN_SECONDS)));
        if (!whirl || this.fuel < 0.04) {
            return;
        }
        const { x, z, radius, strength } = whirl, { fuel } = this, wall = radius * WHIRL_WALL, floor = ground.groundY(x, z), speed = WHIRL_SPEED * strength;
        const height = HEIGHT[0] + HEIGHT[1] * fuel;
        this.turn = (this.turn + (speed * 0.7 / wall) * dt) % TAU;
        if (!view.contains(x, floor + height / 2, z, wall)) {
            return;
        }
        const climb = 0.5 * speed;
        for (let n = this.ctx.amount(FLAMES * fuel * dt); n > 0; n--) {
            const share = random.next() ** 1.4, out = wall * (WIDTH[0] + (WIDTH[1] - WIDTH[0]) * share) * random.range(0.8, 1.2);
            // Against the clock seen from above, as the air itself.
            const angle = -this.turn + (random.int(0, STRANDS - 1) / STRANDS + WINDINGS * share) * TAU + random.spread(0.35), c = Math.cos(angle), s = Math.sin(angle);
            particles.spawn(this.flame, x + c * out, floor + 10 + share * height, z + s * out, s * speed * 0.45, climb * 0.5, -c * speed * 0.45, random.range(...SIZE) * (1 - 0.35 * share));
        }
        for (let n = this.ctx.amount(EMBERS * fuel * dt); n > 0; n--) {
            const angle = random.next() * TAU, c = Math.cos(angle), s = Math.sin(angle), out = wall * random.range(0.3, 1.1);
            particles.spawn(this.ember, x + c * out, floor + random.next() * height, z + s * out, s * speed * 0.6, climb, -c * speed * 0.6);
        }
        this.light -= dt;
        if (this.light <= 0) {
            this.light = LIGHT_SECONDS;
            kit.flash(x + random.spread(wall * 0.4), floor + 30, z + random.spread(wall * 0.4), 300 + 260 * fuel, "fire", 0.24, 0.5 + 0.25 * fuel);
        }
    }
    private readonly feed = ({ x, z, radius, strength }: Readonly<AirSource>): void => {
        const whirl = this.ctx.weather.whirl!, reach = whirl.radius * FEEDING + radius, far = Math.hypot(x - whirl.x, z - whirl.z);
        if (far < reach) {
            this.found += (radius / FULL) * strength * Math.min(1, 1.6 * (1 - far / reach));
        }
    };
}
