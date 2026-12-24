import { Shine } from "../core/cloudShader";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { ParticleType } from "../core/ParticlePool";
import { INK } from "../core/VfxPalette";
import { isPosing } from "./places";
import { forSplashPixels, SPLASH_FRAMES, SPLASH_HEIGHT, SPLASH_WIDTH } from "./splashArt";
import { Landing } from "./TileMap";
/** Drops per second on a tank and on a soldier in the heaviest rain. */
const ON_VEHICLE = 7;
const ON_SOLDIER = 1.6;
/** The crown bursts apart on the ground only, on a small unit that would cover too much. */
const FRAMES = SPLASH_FRAMES - 2;
const HULL_HEIGHT = 85;
const HULL_RADIUS = 80;
const HEAD_HEIGHT = 125;
/** Drops that burst on units. The rain shader knows the ground and the roofs, but not what moves. */
export class RainSplashes {
    private type: ParticleType;
    private world?: VfxWorld;
    constructor(private ctx: VfxContext) {
        const { sprites, palette } = ctx;
        const size = { width: SPLASH_WIDTH, height: SPLASH_HEIGHT, frames: FRAMES, lift: 2 };
        const tones = [0, INK.blue[4], INK.blue[5], INK.snow[4]];
        const sprite = sprites.define("weather.crown", size, (canvas, frame) =>
            forSplashPixels(Landing.Hard, (pictured, x, y, light) => {
                if (pictured === frame) {
                    canvas.set(x, y, tones[light]);
                }
            }));
        this.type = new ParticleType({ sprite, palettes: [palette.row("master")], life: [0.13, 0.2], nearer: 24, priority: 0, shine: Shine.Crown });
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    /** @param rain 0 to 1 */
    update(seconds: number, rain: number): void {
        const scan = this.world?.scan;
        if (scan && rain > 0) {
            this.wet(scan.vehicles, seconds * rain * ON_VEHICLE, HULL_RADIUS, HULL_HEIGHT);
            this.wet(scan.infantry, seconds * rain * ON_SOLDIER, 10, HEAD_HEIGHT);
        }
    }
    /** A drop on something at this place. */
    splash(x: number, y: number, z: number): void {
        this.ctx.particles.spawn(this.type, x, y, z);
    }
    private wet(objects: readonly any[], dropsEach: number, radius: number, height: number): void {
        const { ctx: { random, amount } } = this;
        for (let i = amount(objects.length * dropsEach); i > 0; i--) {
            const object = random.pick(objects);
            if (object.isSpawned && !isPosing(object)) {
                const { x, y, z } = object.position.worldPosition;
                this.splash(x + random.spread(radius), y + height * random.range(0.7, 1), z + random.spread(radius));
            }
        }
    }
}
