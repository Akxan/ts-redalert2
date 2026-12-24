import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { ParticleType, type ParticleOptions } from "../../core/ParticlePool";
import type { TrafficKit } from "../TrafficKit";
import type { SplashSprites } from "./splashSprites";
export enum Matter {
    Water = 0,
    Slush = 1,
    Blood = 2
}
/** Marks that may appear per second and at once on a device of level High. One that stays for seconds counts as three. */
const RATE = 90;
const AT_ONCE = 14;
const LASTING = 3;
/** Drops of blood that leave a mark for longer. They share their pool with all foot prints. */
const BLOOD_RATE = 9;
const BLOOD_SECONDS = 24;
/** Wetter ground than this shows no wet spots. */
const SOAKED = 0.45;
/** So thin is water that a drop still makes rings in. */
const FILM = 0.6;
/** Where drops come down: rings in water, small holes in snow, spots on dry ground. */
export class Landings {
    private readonly dimple: ParticleType;
    private readonly spot: ParticleType;
    private readonly pit: ParticleType;
    private scale = 1;
    private left = AT_ONCE;
    private bloodLeft = 1;
    constructor(private traffic: TrafficKit, private sprites: SplashSprites) {
        const mark: Omit<ParticleOptions, "sprite" | "life"> = { palettes: [traffic.footing.tones.water], priority: 0 };
        this.dimple = new ParticleType({ ...mark, sprite: sprites.dimple, life: [0.32, 0.5] });
        this.spot = new ParticleType({ ...mark, sprite: sprites.spot, life: [2.2, 4.2], nearer: -2 });
        this.pit = new ParticleType({ ...mark, sprite: sprites.pit, life: [5, 9], nearer: -2 });
    }
    setQuality({ maxParticles }: QualityProfile): void {
        this.scale = Math.sqrt(maxParticles / 5000);
    }
    /** Call once per frame. */
    update(dt: number): void {
        const gain = dt * this.scale;
        this.left = Math.min(AT_ONCE, this.left + gain * RATE);
        this.bloodLeft = Math.min(2, this.bloodLeft + gain * BLOOD_RATE);
    }
    land(matter: Matter, x: number, y: number, z: number): void {
        const { ctx, footing } = this.traffic;
        const isBlood = matter === Matter.Blood;
        if (this.left < 1 || (isBlood && !ctx.source.settings.gore.value)) {
            return;
        }
        this.left--;
        const { tones } = footing;
        footing.read(x, y, z);
        if (footing.water || (!footing.snow && !footing.onDeck && ctx.terrain.waterAt(x, z) > FILM)) {
            this.mark(this.dimple, x, footing.y + 1, z, isBlood ? tones.pink : footing.waterRow);
        }
        else if (footing.snow) {
            this.left -= LASTING - 1;
            this.mark(this.pit, x, footing.y, z, isBlood ? tones.bloody : matter === Matter.Slush ? tones.slush : footing.row);
        }
        else if (isBlood) {
            this.stain(x, footing.y, z);
        }
        else if (footing.wet < SOAKED) {
            this.left -= LASTING - 1;
            this.mark(this.spot, x, footing.y, z, tones.damp[footing.surface]);
        }
    }
    private mark(type: ParticleType, x: number, y: number, z: number, palette: number): void {
        this.traffic.ctx.particles.spawn(type, x, y, z, 0, 0, 0, 1, palette);
    }
    private stain(x: number, y: number, z: number): void {
        if (this.bloodLeft < 1) {
            return;
        }
        this.bloodLeft--;
        const { random, palette, weather } = this.traffic.ctx;
        const angle = random.next() * Math.PI * 2;
        // Rain washes them away.
        this.traffic.prints.add(this.sprites.spot, palette.row("blood"), x, y, z, Math.cos(angle), Math.sin(angle),
            BLOOD_SECONDS * (1 - 0.75 * weather.rain), 1, random.range(0, 0.4));
    }
}
