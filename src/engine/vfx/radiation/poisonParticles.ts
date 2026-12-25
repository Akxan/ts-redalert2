import { CloudKind, Shine } from "../core/cloudShader";
import type { IndexedCanvas } from "../core/IndexedCanvas";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import { SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { VfxRandom } from "../core/VfxRandom";
/** World units above the ground at which a trace lies. */
const TRACE_HEIGHT = 1.5;
/** Share of the drops that glow on where they fall. */
const LEFT = 0.45;
/** All that radiation brings into the air. */
export type PoisonParticles = Readonly<Record<
    /** Ash that glows and rises, and ash that does not. */
    "mote" | "ash" |
    "fume" |
    /** Thin wisps of them that rise from somebody and never hide him. */
    "breath" |
    /** Steam where rain hits it. */
    "hiss" |
    /** Drops out of a blister, and those that leave a trace where they land. */
    "drop" | "drip" | "trace" |
    /** What is not poison but was somebody. */
    "slime" |
    "arc" |
    /** A white speck as on a film, shorter than two frames. */
    "speck" |
    "bubble" |
    /** Dry leaves that let go. */
    "leaf", ParticleType>>;
const known = new WeakMap<VfxContext, PoisonParticles>();
/** The same ones for the land, for whoever stands on it, and for those who die of it. */
export function getPoisonParticles(ctx: VfxContext): PoisonParticles {
    let types = known.get(ctx);
    if (!types) {
        types = createPoisonParticles(ctx);
        known.set(ctx, types);
    }
    return types;
}
function createPoisonParticles({ kit, palette, sprites, particles, random }: VfxContext): PoisonParticles {
    const { dot, puff, wisp } = kit.sprites, glow = palette.row("acid"), fume = palette.row("acid-fume");
    const arc = sprites.define("poison-arc", { width: 21, height: 7, frames: 1, variants: 3 }, (canvas, _frame, _variant, random) => drawArc(canvas, random));
    const leaf = sprites.define("poison-leaf", { width: 5, height: 5, frames: 4, variants: 3 }, (canvas, frame, variant) => drawLeaf(canvas, frame, variant));
    const cloud = { drag: 1.2, wind: 0.6, jitter: 45, priority: 0, flags: SpriteFlag.Torn, nearer: 3, cloud: CloudKind.Puff } as const;
    const liquid = { sprite: dot, palettes: [glow], lit: false, drag: 0.4, gravity: 900, ground: GroundRule.Die, nearer: 4, priority: 0, shine: Shine.Trace } as const;
    const trace = new ParticleType({ sprite: dot, palettes: [glow], life: [0.7, 2.4], lit: false, nearer: 2, priority: 0, shine: Shine.Trace, coverage: [0.9, 0.6, 0.35, 0.15, 0] });
    return {
        trace,
        mote: new ParticleType({
            sprite: dot, palettes: [glow], life: [1.4, 3.6], lit: false, gravity: -30, drag: 0.8, jitter: 330, wind: 0.5, nearer: 6, priority: 0, shine: Shine.Trace,
            // It flickers a few times before it is gone.
            coverage: [0, 0.95, 0.5, 1, 0.35, 0.85, 0.2, 0.7, 0],
        }),
        ash: new ParticleType({
            sprite: dot, palettes: [palette.row("oil")], life: [2, 4.4], gravity: -16, drag: 0.7, jitter: 260, wind: 0.95, nearer: 5, priority: 0, coverage: [0, 1, 1, 0.8, 0],
        }),
        fume: new ParticleType({ ...cloud, sprite: puff, palettes: [fume], life: [1.6, 3], gravity: -30, coverage: [0, 0.5, 0.42, 0.26, 0] }),
        breath: new ParticleType({ ...cloud, sprite: wisp, palettes: [fume], life: [0.6, 1.4], gravity: -45, coverage: [0, 0.34, 0.24, 0.1, 0] }),
        hiss: new ParticleType({ ...cloud, sprite: wisp, palettes: [palette.row("steam")], life: [0.5, 1.2], gravity: -120, coverage: [0.1, 0.75, 0.5, 0] }),
        drop: new ParticleType({ ...liquid, life: [0.35, 0.7] }),
        drip: new ParticleType({
            ...liquid, life: [0.8, 1.4],
            onGround: (x, y, z) => void (random.chance(LEFT) && particles.spawn(trace, x, y + TRACE_HEIGHT, z, 0, 0, 0, random.range(0.45, 0.8))),
        }),
        slime: new ParticleType({ sprite: dot, palettes: [palette.row("acid-slime")], life: [0.8, 1.4], drag: 0.4, gravity: 900, ground: GroundRule.Die, nearer: 3, priority: 0 }),
        arc: new ParticleType({ sprite: arc, palettes: [palette.row("acid-cold")], life: [0.06, 0.13], lit: false, aimed: true, nearer: 8, priority: 0, shine: Shine.Arc }),
        speck: new ParticleType({ sprite: dot, palettes: [palette.row("snow")], life: [0.012, 0.03], lit: false, nearer: 40, priority: 0, shine: Shine.Trace }),
        bubble: new ParticleType({ sprite: dot, palettes: [glow], life: [0.4, 1], lit: false, nearer: 2, priority: 0, shine: Shine.Bubble }),
        leaf: new ParticleType({
            sprite: leaf, palettes: [palette.row("dust")], life: [2.4, 4.6], animation: Animation.Loop, fps: 8, gravity: 210, drag: 2.6, wind: 0.9, jitter: 900, ground: GroundRule.Stop,
            coverage: [1, 1, 1, 0.8, 0.2], nearer: 4, priority: 0,
        }),
    };
}
/** A jagged thread, for the classic view. The 3D view paints its own. */
function drawArc(canvas: IndexedCanvas, random: VfxRandom): void {
    const middle = canvas.height >> 1;
    let y = middle;
    for (let x = 1; x < canvas.width - 1; x++) {
        const next = Math.max(0, Math.min(canvas.height - 1, y + random.int(-1, 1)));
        canvas.line(x - 1, y, x, next, x % 5 ? 6 : 8);
        y = next;
    }
}
/** It turns over while it falls. */
function drawLeaf(canvas: IndexedCanvas, frame: number, variant: number): void {
    const half = [2, 1, 0, 1][frame], tone = 3 + variant;
    canvas.line(2 - half, 2, 2 + half, 2, tone);
    if (half > 1) {
        canvas.line(1, 1 + (variant & 1) * 2, 3, 1 + (variant & 1) * 2, tone - 1);
    }
}
