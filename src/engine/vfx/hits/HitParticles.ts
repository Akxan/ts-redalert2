import { Shine } from "../core/cloudShader";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { RAMPS } from "../core/VfxPalette";
import { getDustRow, type SmallFabric } from "../wreck/death/fabric";
import { DebrisTypes } from "../wreck/pieces/DebrisTypes";
import { defineNatureSprites } from "../wreck/sprites/natureSprites";
import { definePartSprites } from "../wreck/sprites/partSprites";
import { defineRubbleSprites } from "../wreck/sprites/rubbleSprites";
import { defineSeaSprites } from "../wreck/sprites/seaSprites";
import { defineHitSprites } from "./hitSprites";
/** What flies off when something is hit, besides what the kit already has. */
export class HitParticles {
    /** A bullet that glances off and raises dust where it comes down. */
    readonly ricochet: ParticleType;
    /** Light of metal on metal, small and big. */
    readonly star: readonly ParticleType[];
    /** Flake of paint, for `teamRow`. */
    readonly flake: ParticleType;
    /** Thick drops of oil and fuel. */
    readonly oil: ParticleType;
    /** Thin smoke out of a hole. */
    readonly plume: ParticleType;
    /** Small sparks of electricity and of welding that fall down. */
    readonly crackle: ParticleType;
    /** Small flame out of a hole. */
    readonly lick: ParticleType;
    /** One stroke of a discharge that jumps over, see `strikeArc`. */
    readonly arc: ParticleType;
    /** Plaster dust in front of a wall, for bullets and for everything bigger, and dust that runs down on it. */
    readonly wallDust: readonly ParticleType[];
    readonly trickle: ParticleType;
    readonly debris: DebrisTypes;
    /** Colours of the steam of somebody who is sick from radiation. */
    readonly sickRow: number;
    /** Colours of the dust of wood and sand. */
    private earthRow: number;
    constructor(private ctx: VfxContext) {
        const { kit, palette, sprites: bank } = ctx;
        const { earth, smoke, olive } = RAMPS;
        this.sickRow = palette.addRamp("hits.sick", [olive[1], olive[2], olive[3], olive[3], olive[4], olive[4], olive[5], smoke[6]]) ?? palette.row("toxic");
        this.earthRow = palette.addRamp("hits.dust", [earth[1], earth[2], earth[2], earth[3], smoke[4], smoke[5], smoke[5], earth[5]]) ?? palette.row("sand");
        const sprites = defineHitSprites(bank);
        const row = (name: string) => palette.row(name);
        this.ricochet = new ParticleType({
            sprite: sprites.streak, palettes: [row("fire")], life: [0.5, 0.95], lit: false, streak: true, gravity: 900, nearer: 8,
            ground: GroundRule.Die, onGround: (x, y, z) => this.land(x, y, z),
        });
        this.star = sprites.star.map((sprite, i) => new ParticleType({
            sprite, palettes: [row("fire")], life: i ? [0.12, 0.15] : [0.07, 0.1], lit: false, nearer: 14, priority: 2, shine: Shine.Burst,
        }));
        this.flake = new ParticleType({
            sprite: sprites.flake, palettes: [row("master")], life: [0.5, 1.2], animation: Animation.Loop, fps: 14, gravity: 1300, drag: 0.8,
            ground: GroundRule.Bounce, bounce: 0.25, nearer: 6, coverage: [1, 1, 1, 0.6],
        });
        this.oil = new ParticleType({
            sprite: kit.sprites.dot, palettes: [row("oil")], life: [0.4, 0.9], gravity: 1300, drag: 0.3, ground: GroundRule.Die, nearer: 6,
            priority: 0,
        });
        this.plume = new ParticleType({
            sprite: sprites.smoke[0], palettes: [row("oil"), row("smoke"), row("smoke")], life: [0.5, 1.1], drag: 2, gravity: -65, wind: 0.8,
            jitter: 60, nearer: 4, priority: 0,
        });
        this.crackle = new ParticleType({
            sprite: kit.sprites.dot, palettes: [row("electric")], life: [0.25, 0.7], lit: false, animation: Animation.Still, gravity: 900,
            drag: 0.6, ground: GroundRule.Bounce, bounce: 0.4, nearer: 8, priority: 0,
        });
        this.lick = new ParticleType({
            sprite: sprites.lick, palettes: [row("fire")], life: [0.22, 0.42], lit: false, animation: Animation.Loop, fps: 14, nearer: 6,
        });
        this.arc = new ParticleType({ sprite: sprites.streak, palettes: [row("electric")], life: [0.06, 0.16], lit: false, streak: true, nearer: 10 });
        const dust = { palettes: [row("dust")], wind: 0.6, jitter: 30, nearer: 5, priority: 0 as const };
        this.wallDust = sprites.dust.map((sprite, i) => new ParticleType({ ...dust, sprite, life: i ? [0.6, 1.3] : [0.35, 0.8], drag: 2.8, gravity: 45 }));
        this.trickle = new ParticleType({ ...dust, sprite: sprites.dust[0], life: [0.7, 1.5], drag: 1.2, gravity: 260 });
        this.debris = new DebrisTypes(ctx, definePartSprites(bank), defineRubbleSprites(bank), defineNatureSprites(bank), defineSeaSprites(bank));
    }
    /** Colours of a cloud of dust, paler than the chips in it. */
    getCloudRow(fabric: SmallFabric): number {
        return fabric === "wood" || fabric === "sand" ? this.earthRow : getDustRow(this.ctx.palette, fabric);
    }
    private land(x: number, y: number, z: number): void {
        const { kit, particles, ground, terrain, random } = this.ctx;
        if (terrain.waterAt(x, z) > 2) {
            kit.splash(x, y, z, 0.5);
            return;
        }
        const row = kit.surfaceRow(ground.surfaceAt(x, z, y));
        particles.spawn(kit.wisp, x, y + 8, z, 0, random.range(60, 110), 0, 1, row, 0.7);
        kit.burst(kit.chip, this.ctx.amount(1), x, y + 4, z, 70, 260, 1, row);
    }
}
