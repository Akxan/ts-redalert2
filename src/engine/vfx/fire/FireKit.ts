import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { defineFlameSprites, type FlameSprites } from "./sprites/flameSprites";
import { defineRemainsSprites, type RemainsSprites } from "./sprites/remainsSprites";
import { addSmokeColors, defineSmokeSprites } from "./sprites/smokeSprites";
/** Drawings and particles of burning wood and grass. */
export class FireKit {
    readonly flames: FlameSprites;
    readonly remains: RemainsSprites;
    readonly smokeRow: number;
    readonly fireRow: number;
    readonly masterRow: number;
    readonly emberRow: number;
    /** Black clumps of burning leaves. */
    readonly smoke: ParticleType;
    /** Thin smoke of what only glows. */
    readonly wisp: ParticleType;
    readonly grassSmoke: ParticleType;
    readonly ball: ParticleType;
    /** Leaves that burn while they fly. */
    readonly leaf: ParticleType;
    /** One that comes down burning somewhere else. */
    readonly brand: ParticleType;
    /** @param onBrand Told where a brand has come down */
    constructor(ctx: VfxContext, onBrand: (x: number, z: number) => void) {
        const { sprites, palette } = ctx;
        const { black, pale } = addSmokeColors(palette);
        const { clump, shred, veil } = defineSmokeSprites(sprites);
        this.flames = defineFlameSprites(sprites);
        this.remains = defineRemainsSprites(sprites);
        this.smokeRow = black;
        this.fireRow = palette.row("fire");
        this.emberRow = palette.row("ember");
        this.masterRow = palette.row("master");
        this.smoke = new ParticleType({ sprite: clump, palettes: [black], life: [1.5, 2.6], drag: 1.1, gravity: -60, wind: 0.85, jitter: 50, priority: 0 });
        this.wisp = new ParticleType({ sprite: shred, palettes: [black], life: [1, 2], drag: 1.6, gravity: -45, wind: 0.7, jitter: 60, priority: 0 });
        this.grassSmoke = new ParticleType({ sprite: veil, palettes: [pale], life: [1.1, 2.2], drag: 1.5, gravity: -55, wind: 1, jitter: 50, priority: 0 });
        this.ball = new ParticleType({ sprite: this.flames.ball, palettes: [this.fireRow], life: [0.45, 0.7], lit: false, drag: 2, gravity: -160, wind: 0.4, nearer: 8 });
        this.leaf = new ParticleType({
            sprite: this.flames.leaf, palettes: [this.fireRow, this.fireRow, this.emberRow, black], life: [1.1, 2.6], lit: false, animation: Animation.Loop, fps: 9,
            gravity: 60, drag: 1.7, wind: 1.05, jitter: 1100, nearer: 5, priority: 0,
        });
        this.brand = new ParticleType({
            sprite: this.flames.leaf, palettes: [this.fireRow], life: [2.4, 3.2], lit: false, animation: Animation.Loop, fps: 9,
            gravity: 210, drag: 1, wind: 1.1, jitter: 700, nearer: 5, ground: GroundRule.Die, onGround: (x, _y, z) => onBrand(x, z),
        });
    }
}
