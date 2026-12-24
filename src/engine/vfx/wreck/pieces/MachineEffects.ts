import { Shine } from "../../core/cloudShader";
import { Animation, GroundRule, ParticleType } from "../../core/ParticlePool";
import type { VfxContext } from "../../core/VfxContext";
import type { MachineSprites } from "../sprites/machineSprites";
/** Short-lived things that only dying machines and power stations need. */
export class MachineEffects {
    /** A discharge between two edges. */
    readonly arc: ParticleType;
    /** Drops of molten metal that stay glowing on the ground for a moment. */
    readonly molten: ParticleType;
    readonly ore: ParticleType;
    constructor({ kit, palette }: VfxContext, sprites: MachineSprites) {
        const row = (name: string) => palette.row(name);
        this.arc = new ParticleType({
            sprite: sprites.arc, palettes: [row("electric")], life: [0.05, 0.13], lit: false, animation: Animation.Still, turned: true, nearer: 22, shine: Shine.Arc,
        });
        this.molten = new ParticleType({
            sprite: kit.sprites.dot, palettes: [row("fire"), row("fire"), row("burn"), row("ember")], life: [0.8, 1.9], lit: false, gravity: 1000,
            ground: GroundRule.Stop, nearer: 10,
        });
        this.ore = new ParticleType({
            sprite: kit.sprites.chip, palettes: [row("gold")], life: [1.6, 3.2], animation: Animation.Still, gravity: 1500, ground: GroundRule.Bounce, bounce: 0.25,
            spin: 12, turned: true, nearer: 4, coverage: [1, 1, 1, 0.5],
        });
    }
}
