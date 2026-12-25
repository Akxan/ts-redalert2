import { PACE } from "@/engine/view3d/things/proportions";
import { BodyType, type BodyImpact, type BodyOptions } from "../core/BodyPool";
import { GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import type { Bleeding } from "./Bleeding";
import { getSmokes } from "./bodySmoke";
import { HULL_PIECES } from "../wreck/pieces/DebrisTypes";
import { Limb } from "./figureCutter";
import { Helmet, HELMET_MODELS, Weapon, WEAPON_MODELS, type GoreSprites } from "./goreSprites";
import { LimbPieces, type Worn } from "./LimbPieces";
import type { Picture } from "./SoldierArt";
import type { Smears } from "./Smears";
import type { Stains } from "./Stains";
/** Where something happened and which way it pushes. The direction is a unit vector, 0/0 = to all sides. */
export interface Push {
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
}
/** Height above the ground in world units and how far it flies compared to the rest. */
const LIMB_FLIGHT: Record<Limb, { height: number; reach: number }> = {
    [Limb.Head]: { height: 128, reach: 1 },
    [Limb.LeftArm]: { height: 95, reach: 1.15 },
    [Limb.RightArm]: { height: 95, reach: 1.15 },
    [Limb.LeftLeg]: { height: 36, reach: 0.9 },
    [Limb.RightLeg]: { height: 36, reach: 0.9 },
    [Limb.Torso]: { height: 80, reach: 0.55 },
};
/** So many drops at once leave more than single spots. */
const SPLATTERING = 4.5;
export interface Tearing {
    /** World units per second. */
    force: number;
    /** Share of the parts that smoke instead of dripping, 0 to 1. */
    heat?: number;
    /** Height of the body compared to one that stands. */
    lift?: number;
    /** Snow, water, dust and mud on him. */
    worn?: Worn;
}
/** Everything that flies around when somebody is hit: spray, drops, limbs, helmet and weapon. */
export class Fragments {
    readonly drop: ParticleType;
    readonly spurt: ParticleType;
    readonly mist: ParticleType;
    private reek: ParticleType;
    private types = new Map<string, BodyType>();
    private limbs: LimbPieces;
    private flesh = new Set<BodyType>();
    constructor(private ctx: VfxContext, private sprites: GoreSprites, private stains: Stains, private bleeding: Bleeding,
        private smears: Smears) {
        this.limbs = new LimbPieces(ctx);
        const blood = [ctx.palette.row("blood")];
        this.drop = new ParticleType({
            sprite: sprites.drop, palettes: blood, life: [1.6, 2.2], gravity: 1300, drag: 0.5, wind: 0.2, streak: true,
            ground: GroundRule.Die, nearer: 3, onGround: (x, y, z, speed) => stains.drop(x, y, z, speed / 900),
        });
        this.spurt = new ParticleType({
            sprite: sprites.spurt, palettes: blood, life: [0.2, 0.28], streak: true, nearer: 6, priority: 2,
        });
        this.mist = new ParticleType({
            sprite: sprites.mist, palettes: blood, life: [0.25, 0.5], drag: 3.5, wind: 0.5, gravity: 60, nearer: 4, priority: 0,
        });
        this.reek = new ParticleType({
            sprite: getSmokes(ctx).strand.sprite, palettes: [ctx.palette.row("smoke")], life: [0.16, 0.42], drag: 2.5, wind: 0.8, gravity: -40,
            priority: 0,
        });
    }
    /** A short spray away from where the shot came from. */
    spray({ x, y, z, dirX, dirZ }: Push, height: number, drops: number, force: number): void {
        const { particles, random } = this.ctx;
        const top = y + height;
        if (dirX || dirZ) {
            particles.spawn(this.spurt, x + dirX * 42, top, z + dirZ * 42, dirX * 90, 60, dirZ * 90);
            if (drops > SPLATTERING) {
                const reach = 60 + force * random.range(0.1, 0.3);
                this.stains.splatter(x + dirX * reach, y, z + dirZ * reach, dirX, dirZ, 0.12 + height / 500);
                this.smears.spray(x, top, z, dirX, dirZ);
            }
        }
        this.puff({ x, y, z, dirX, dirZ }, height, force * 0.6);
        for (let i = this.ctx.amount(drops); i > 0; i--) {
            const speed = force * random.range(0.35, 1.25);
            const wide = dirX || dirZ ? 0.4 : 1;
            particles.spawn(this.drop, x, top + random.spread(10), z, (dirX + random.spread(wide)) * speed,
                random.range(40, 160 + height * 2), (dirZ + random.spread(wide)) * speed);
        }
    }
    /** Fine drops that hang in the air behind him. */
    puff({ x, y, z, dirX, dirZ }: Push, height: number, speed: number): void {
        const { particles, random } = this.ctx;
        particles.spawn(this.mist, x + dirX * 20, y + height + random.spread(8), z + dirZ * 20, dirX * speed + random.spread(30),
            random.range(0, 40), dirZ * speed + random.spread(30));
    }
    /** Drops that nothing drives: they fall from a hand or run over an edge. */
    drip(x: number, y: number, z: number, count = 1): void {
        const { particles, random } = this.ctx;
        for (let i = this.ctx.amount(count); i > 0; i--) {
            particles.spawn(this.drop, x + random.spread(5), y, z + random.spread(5), random.spread(14), 0, random.spread(14));
        }
    }
    /** Straight up, for a head that is gone. */
    fountain({ x, y, z }: Push, height: number, drops: number): void {
        const { particles, random } = this.ctx;
        particles.spawn(this.spurt, x, y + height + 10, z, 0, 120, 0);
        for (let i = this.ctx.amount(drops); i > 0; i--) {
            particles.spawn(this.drop, x, y + height, z, random.spread(150), random.range(260, 720), random.spread(150));
        }
    }
    /** Small bits, each with a tail of drops. */
    scatter({ x, y, z, dirX, dirZ }: Push, height: number, count: number, force: number): void {
        const { bodies, random } = this.ctx;
        const type = this.getFlesh("gib", {
            sprite: this.sprites.gib, palette: this.ctx.palette.row("master"), radius: 7, weight: 0.45, bounce: 0.22, friction: 0.6, models: ["PC_GIB1", "PC_GIB2", "PC_GIB3"],
            trail: { type: this.drop, perSecond: 7, seconds: 0.7 }, onImpact: this.dripOnImpact,
        });
        for (let i = this.ctx.amount(count); i > 0; i--) {
            const speed = PACE * force * random.range(0.4, 1.3);
            bodies.spawn(type, x, y + height * random.range(0.5, 1.3), z, (dirX * 0.6 + random.spread(1)) * speed,
                PACE * force * random.range(0.7, 1.7), (dirZ * 0.6 + random.spread(1)) * speed);
        }
    }
    /** Throws parts of the picture that `SoldierArt.limbs` cut. */
    tearOff({ x, y, z, dirX, dirZ }: Push, { sprite, palette }: Picture, limbs: readonly Limb[], { force, heat = 0, lift = 1, worn }: Tearing): void {
        const { bodies, random } = this.ctx;
        const getType = (smokes: boolean) => this.getFlesh(sprite.name + (smokes ? ":hot" : ""), {
            sprite, palette, radius: 13, weight: 0.8, bounce: 0.24, friction: 0.55, floats: true, isFlesh: true, onImpact: this.bleedOnImpact,
            trail: smokes ? { type: this.reek, perSecond: 5, seconds: 1.1 } : { type: this.drop, perSecond: 12, seconds: 0.9 },
        });
        const start = random.next() * Math.PI * 2;
        limbs.forEach((limb, i) => {
            const { height, reach } = LIMB_FLIGHT[limb];
            const speed = PACE * force * reach * random.range(0.5, 1.1);
            const angle = start + (i / limbs.length) * Math.PI * 2;
            const smokes = random.chance(heat);
            bodies.spawn(getType(smokes), x, y + height * lift, z, (dirX * 0.7 + Math.cos(angle) * 0.7) * speed,
                PACE * force * reach * random.range(0.9, 1.6), (dirZ * 0.7 + Math.sin(angle) * 0.7) * speed, limb, palette,
                this.limbs.makeFor(sprite, palette, limb, smokes, limbs.length < 3, worn));
        });
    }
    /** Parts of a machine: they smoke and ring. */
    scrap({ x, y, z }: Push, { sprite, palette }: Picture, parts: readonly Limb[], force: number): void {
        const { bodies, random } = this.ctx, speed = PACE * force;
        const type = this.getType(sprite.name + ":scrap", {
            sprite, palette, radius: 13, weight: 0.9, bounce: 0.42, friction: 0.4, onImpact: this.clatterOnImpact, models: HULL_PIECES,
            trail: { type: this.reek, perSecond: 6, seconds: 1.4 },
        });
        for (const part of parts) {
            const { height, reach } = LIMB_FLIGHT[part];
            bodies.spawn(type, x, y + height, z, random.spread(speed), speed * reach * random.range(0.8, 1.5), random.spread(speed), part, palette);
        }
    }
    /** @param worn What the weather has left on him */
    dropHelmet({ x, y, z, dirX, dirZ }: Push, helmet: Helmet, force: number, worn?: Worn): void {
        const { bodies, random } = this.ctx;
        const type = this.getType("helmet", {
            sprite: this.sprites.helmet, palette: this.ctx.palette.row("master"), radius: 8, weight: 0.7, bounce: 0.5,
            friction: 0.3, onImpact: this.clatterOnImpact, models: HELMET_MODELS,
        });
        const speed = 35 + force * random.range(0.23, 0.46);
        if (bodies.spawn(type, x, y + 130, z, dirX * speed + random.spread(50), 125 + force * random.range(0.3, 0.6),
            dirZ * speed + random.spread(50), helmet)) {
            this.dress(worn);
        }
    }
    /** @param owner Player colour, some weapons are painted, @param worn as above */
    dropWeapon({ x, y, z, dirX, dirZ }: Push, weapon: Weapon, owner: number, force: number, worn?: Worn): void {
        const { bodies, palette, random } = this.ctx;
        const type = this.getType("weapon", {
            sprite: this.sprites.weapon, palette: palette.row("master"), radius: 8, weight: 1, bounce: 0.3,
            friction: 0.4, onImpact: this.clatterOnImpact, models: WEAPON_MODELS,
        });
        const speed = 25 + force * random.range(0.12, 0.32);
        if (bodies.spawn(type, x, y + 80, z, dirX * speed + random.spread(65), 70 + force * random.range(0.23, 0.5),
            dirZ * speed + random.spread(65), weapon, palette.teamRow(owner))) {
            this.dress(worn);
        }
    }
    /** What was thrown last has the snow, the water and the dust of its owner on it. */
    private dress(worn: Worn | undefined): void {
        if (worn && worn.snow >= 0) {
            const { bodies } = this.ctx;
            bodies.pieceOf(bodies.count - 1)?.wear(worn, worn.mud);
        }
    }
    /** Takes limbs and bits off the ground. */
    clean(): void {
        this.ctx.decals.clear((type) => this.flesh.has(type));
    }
    private getFlesh(name: string, options: BodyOptions): BodyType {
        const type = this.getType(name, options);
        this.flesh.add(type);
        return type;
    }
    private getType(name: string, options: BodyOptions): BodyType {
        let type = this.types.get(name);
        if (!type) {
            type = new BodyType(options);
            this.types.set(name, type);
        }
        return type;
    }
    private dripOnImpact = ({ x, y, z, speed, contact }: BodyImpact): void => {
        if (contact < 3) {
            this.stains.drop(x, y, z, speed / 500);
        }
    };
    private bleedOnImpact = (impact: BodyImpact): void => {
        const { x, y, z, speed, surface, contact } = impact;
        if (contact > 3) {
            return;
        }
        this.ctx.signals.clatter.emit({ x, y, z, speed, surface, material: "flesh" });
        if (contact === 1 && speed > 260) {
            this.bleeding.open(x, y, z, 0.09, 0);
        }
        this.dripOnImpact(impact);
    };
    private clatterOnImpact = ({ x, y, z, speed, surface, contact }: BodyImpact): void => {
        if (contact < 5) {
            this.ctx.signals.clatter.emit({ x, y, z, speed, surface, material: "metal" });
        }
    };
}
