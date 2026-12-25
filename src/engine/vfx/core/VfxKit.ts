import { Surface } from "./GroundModel";
import { defineKitSprites, type KitSprites } from "./kitSprites";
import { Animation, GroundRule, ParticleType, type ParticlePool } from "./ParticlePool";
import { BatchMode, SpriteFlag } from "./SpriteBatch";
import type { SpriteBank, SpriteRef } from "./SpriteBank";
import type { TerrainSurface } from "./Terrain";
import type { VfxPalette } from "./VfxPalette";
import type { VfxRandom } from "./VfxRandom";
/** Blood in the water of a crater from which on it splashes red. */
const BLOODY = 0.5;
export type LightColor = "fire" | "gold" | "electric" | "toxic" | "acid" | "blood" | "steam";
/** Sprites and particle types that more than one effect needs. */
export class VfxKit {
    readonly sprites: KitSprites;
    readonly shadow: SpriteRef;
    readonly smoke: ParticleType;
    readonly blackSmoke: ParticleType;
    /** Thin smoke for trails. */
    readonly wisp: ParticleType;
    readonly steam: ParticleType;
    readonly dust: ParticleType;
    readonly fireball: ParticleType;
    readonly flame: ParticleType;
    readonly spark: ParticleType;
    readonly ember: ParticleType;
    readonly droplet: ParticleType;
    readonly chip: ParticleType;
    readonly splashCrown: ParticleType;
    readonly wideCrown: ParticleType;
    readonly ripple: ParticleType;
    readonly wideRipple: ParticleType;
    private lightTypes = new Map<string, ParticleType>();
    /** @param gore Whether the player wants to see blood */
    constructor(bank: SpriteBank, private palette: VfxPalette, private particles: ParticlePool, private random: VfxRandom,
        private terrain: Pick<TerrainSurface, "waterAt" | "bloodAt">, private gore: { readonly value: boolean }) {
        const sprites = (this.sprites = defineKitSprites(bank));
        const row = (name: string) => palette.row(name);
        this.shadow = sprites.shadow;
        const cloud = { sprite: sprites.puff, drag: 1.6, wind: 0.8, jitter: 60, priority: 0 as const };
        this.smoke = new ParticleType({
            ...cloud, palettes: [row("smoke")], life: [0.9, 1.7], gravity: -70, coverage: [1, 0.95, 0.75, 0.45],
        });
        this.blackSmoke = new ParticleType({
            ...cloud, palettes: [row("oil")], life: [1.1, 2.2], gravity: -90, coverage: [1, 1, 0.85, 0.5],
        });
        this.wisp = new ParticleType({
            ...cloud, sprite: sprites.wisp, palettes: [row("smoke")], life: [0.35, 0.8], drag: 2.5, gravity: -40,
            coverage: [0.9, 0.7, 0.4],
        });
        this.steam = new ParticleType({
            ...cloud, palettes: [row("steam")], life: [0.5, 1], gravity: -110, coverage: [0.8, 0.6, 0.25],
        });
        this.dust = new ParticleType({
            ...cloud, palettes: [row("dust")], life: [0.5, 1.1], drag: 3.2, gravity: -15, coverage: [0.85, 0.7, 0.3],
        });
        this.fireball = new ParticleType({
            sprite: sprites.fireball, palettes: [row("burn")], life: [0.45, 0.7], lit: false, drag: 3, gravity: -60,
            nearer: 8, priority: 2,
        });
        this.flame = new ParticleType({
            sprite: sprites.flame, palettes: [row("fire")], life: [0.5, 1.1], lit: false, animation: Animation.Loop, fps: 12,
            coverage: [1, 1, 0.4], nearer: 4,
        });
        this.spark = new ParticleType({
            sprite: sprites.spark, palettes: [row("fire")], life: [0.2, 0.5], lit: false, streak: true,
            gravity: 1100, drag: 1.2, ground: GroundRule.Bounce, bounce: 0.45, nearer: 6,
        });
        this.ember = new ParticleType({
            sprite: sprites.dot, palettes: [row("fire"), row("fire"), row("ember")], life: [0.6, 1.6], lit: false,
            gravity: -45, drag: 1.4, wind: 1, jitter: 700, nearer: 6, priority: 0,
        });
        this.droplet = new ParticleType({
            sprite: sprites.dot, palettes: [row("water")], life: [0.4, 0.9], gravity: 1200, drag: 0.4,
            ground: GroundRule.Die, nearer: 4, priority: 0,
        });
        this.chip = new ParticleType({
            sprite: sprites.chip, palettes: [row("dust")], life: [0.7, 1.4], animation: Animation.Still, gravity: 1500,
            ground: GroundRule.Bounce, bounce: 0.35, spin: 14, turned: true, coverage: [1, 1, 1, 0.4], nearer: 2,
        });
        this.splashCrown = new ParticleType({ sprite: sprites.splash, palettes: [row("water")], life: [0.42, 0.55], nearer: 3 });
        this.wideCrown = new ParticleType({ sprite: sprites.wideSplash, palettes: [row("water")], life: [0.6, 0.75], nearer: 3 });
        const ring = { palettes: [row("water")], coverage: [0.9, 0.7, 0.3], flags: SpriteFlag.Ground, priority: 0 as const };
        this.ripple = new ParticleType({ ...ring, sprite: sprites.ripple, life: [0.7, 1] });
        this.wideRipple = new ParticleType({ ...ring, sprite: sprites.wideRipple, life: [1, 1.4] });
    }
    /** Colour table for dust and crumbs of a surface. */
    surfaceRow(surface: Surface): number {
        switch (surface) {
            case Surface.Snow:
                return this.palette.row("snow");
            case Surface.Sand:
                return this.palette.row("sand");
            case Surface.Hard:
            case Surface.Rock:
                return this.palette.row("smoke");
            case Surface.Water:
                return this.palette.row("water");
            default:
                return this.palette.row("dust");
        }
    }
    /** Colour table of the water at a place: that of a crater has earth in it, or blood. -1 = as clear as in a lake. */
    waterRow(x: number, z: number): number {
        const { palette, terrain, gore } = this;
        return terrain.waterAt(x, z) > 0 ? palette.row(gore.value && terrain.bloodAt(x, z) > BLOODY ? "bloody" : "murky") : -1;
    }
    /** Throws `count` particles outwards and up from one place. */
    burst(type: ParticleType, count: number, x: number, y: number, z: number, speed: number, rise: number,
        size: number = 1, palette: number = -1): void {
        const { random } = this;
        for (let i = 0; i < count; i++) {
            const angle = random.next() * Math.PI * 2;
            const out = speed * Math.sqrt(random.next());
            const dx = Math.cos(angle);
            const dz = Math.sin(angle);
            this.particles.spawn(type, x + dx * 6, y, z + dz * 6, dx * out, rise * random.range(0.35, 1), dz * out, size, palette);
        }
    }
    /** Something of the given size (1 = a big splinter) drops into water. */
    splash(x: number, y: number, z: number, size: number): void {
        const heavy = size > 1.6, row = this.waterRow(x, z);
        this.particles.spawn(heavy ? this.wideCrown : this.splashCrown, x, y, z, 0, 0, 0, 1, row);
        this.particles.spawn(heavy ? this.wideRipple : this.ripple, x, y, z, 0, 0, 0, 1, row);
        this.burst(this.droplet, this.random.round(3 * size), x, y + 4, z, 90 * size, 320 * Math.min(1.6, size), 1, row);
    }
    /**
     * Lights up the ground and everything on it for a moment.
     * @param isSteady Does not fade and is there for one frame only: for what glows on its way and is lit anew with every frame
     */
    flash(x: number, y: number, z: number, radius: number, color: LightColor, seconds: number, strength: number = 1, isSteady = false): void {
        const { pool } = this.sprites;
        const pixels = radius * 2 * (60 / 256);
        const index = pixels <= 80 ? 0 : pixels <= 160 ? 1 : 2;
        // Steps of a steady light would be seen.
        const steps = isSteady ? 64 : 4;
        const key = `${color}:${index}:${Math.round(strength * steps)}:${isSteady}`;
        let type = this.lightTypes.get(key);
        if (!type) {
            type = new ParticleType({
                sprite: pool[index], palettes: [this.palette.row(color)], mode: BatchMode.Light, life: [1, 1],
                coverage: isSteady ? [strength] : [strength, strength * 0.7, strength * 0.35, 0],
                // Where there is no room for more it would go on and off.
                isMomentary: isSteady, priority: isSteady ? 2 : 1,
            });
            this.lightTypes.set(key, type);
        }
        const size = Math.max(1, Math.round(pixels / pool[index].w[0]));
        this.particles.spawn(type, x, y, z, 0, 0, 0, size, -1, seconds);
    }
    /** Light that stays as long as it is asked for with every frame. @param dt Of this frame. Nothing new is needed while the match is paused */
    glow(x: number, y: number, z: number, radius: number, color: LightColor, dt: number, strength: number): void {
        if (dt > 0 && strength > 0.02) {
            this.flash(x, y, z, radius, color, 1, strength, true);
        }
    }
}
