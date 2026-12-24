import { PACE } from "@/engine/view3d/things/proportions";
import { BodyType } from "../core/BodyPool";
import { Shine } from "../core/cloudShader";
import { GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { Family } from "../core/VfxPalette";
import { defineGoreSprites } from "../gore/goreSprites";
import { defineSeaSprites } from "../wreck/sprites/seaSprites";
/** Spray, froth, air and flesh, for creatures that end in the water. Without the option for blood all of it is clear. */
export class SeaFx {
    private foam: ParticleType;
    private air: ParticleType;
    private redFoam: ParticleType;
    private redAir: ParticleType;
    private drop: ParticleType;
    private flesh: BodyType;
    constructor(private ctx: VfxContext) {
        const { palette, sprites } = ctx;
        const { foam, bubble } = defineSeaSprites(sprites);
        const { drop, gib } = defineGoreSprites(sprites);
        const water = [palette.row("water")];
        const red = [palette.addRamp("seaBlood", [0x3c0a0c, 0x6d1210, 0x9c2119, 0xc23a2c, 0xdb6a55, 0xe9a08c, 0xf4d0c0], Family.Water) ?? palette.row("blood")];
        const froth = { sprite: foam, life: [1.2, 2.3] as const, nearer: -10 };
        this.foam = new ParticleType({ ...froth, palettes: water });
        this.redFoam = new ParticleType({ ...froth, palettes: red });
        const air = { sprite: bubble, life: [0.35, 0.8] as const, nearer: -4, priority: 0 as const, shine: Shine.Bubble };
        this.air = new ParticleType({ ...air, palettes: water });
        this.redAir = new ParticleType({ ...air, palettes: red });
        this.drop = new ParticleType({
            sprite: drop, palettes: [palette.row("blood")], life: [1.2, 1.8], gravity: 1300, drag: 0.5, wind: 0.2, streak: true,
            ground: GroundRule.Die, nearer: 3,
        });
        this.flesh = new BodyType({
            sprite: gib, palette: palette.row("master"), radius: 7, weight: 0.45, bounce: 0.2, friction: 0.6, floats: true, isFlesh: true, models: ["PC_GIB1", "PC_GIB2", "PC_GIB3"],
            trail: { type: this.drop, perSecond: 8, seconds: 0.7 },
        });
    }
    private get gore(): boolean {
        return this.ctx.source.settings.gore.value;
    }
    /** Something beats the water. `size` 1 = the tail of a dolphin. */
    splash(x: number, y: number, z: number, size: number, isBloody: boolean): void {
        const { kit, particles, signals } = this.ctx;
        kit.splash(x, y, z, Math.min(1.6, size));
        signals.splash.emit({ x, y, z, size });
        particles.spawn(isBloody && this.gore ? this.redFoam : this.foam, x, y + 2, z, 0, 0, 0);
    }
    bubbles(x: number, y: number, z: number, wide: number, count: number, isBloody: boolean): void {
        const { particles, random } = this.ctx;
        const type = isBloody && this.gore ? this.redAir : this.air;
        for (let i = this.ctx.amount(count); i > 0; i--) {
            particles.spawn(type, x + random.spread(wide), y + 3, z + random.spread(wide), 0, 0, 0);
        }
    }
    /** Blood that spurts out of the water. */
    spurt(x: number, y: number, z: number, count: number, force: number): void {
        if (this.gore) {
            this.ctx.kit.burst(this.drop, this.ctx.amount(count), x, y + 12, z, force * 0.6, force);
        }
    }
    /** Flesh that an explosion tears out. */
    tear(x: number, y: number, z: number, count: number, force: number): void {
        const { bodies, random } = this.ctx;
        if (this.gore) {
            for (let i = this.ctx.amount(count); i > 0; i--) {
                const angle = random.next() * Math.PI * 2;
                const speed = PACE * force * random.range(0.3, 1);
                bodies.spawn(this.flesh, x, y + 20, z, Math.cos(angle) * speed, PACE * force * random.range(0.9, 1.8), Math.sin(angle) * speed);
            }
        }
    }
}
