import { PACE } from "@/engine/view3d/things/proportions";
import { BodyType, type BodyImpact, type BodyOptions } from "../../core/BodyPool";
import { GroundRule, ParticleType } from "../../core/ParticlePool";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { Place } from "../../core/VfxSignals";
import type { Bleeding } from "../Bleeding";
import { Budget } from "../Budget";
import type { Corpses } from "../Corpses";
import type { Dying } from "../dying/Dying";
import { Limb } from "../figureCutter";
import type { Fragments, Push } from "../Fragments";
import { LimbPieces } from "../LimbPieces";
import type { Look, SoldierArt } from "../SoldierArt";
import type { Stains } from "../Stains";
import { addCharredColors, CLIMB_STEPS, defineCrewSprites, drawCrewman, LIMBS_EACH, POSES, SMEAR_STEPS, type CrewSprites } from "./crewSprites";
import { HangingThings } from "./HangingThings";
import type { Suit } from "./occupants";
/** The parts of the gore module that the crews need as well. */
export interface CrewTools {
    art: SoldierArt;
    bleeding: Bleeding;
    corpses: Corpses;
    dying: Dying;
    fragments: Fragments;
    stains: Stains;
}
/** What drove or flew takes its speed along. */
export interface Shove extends Push {
    /** World units per second. */
    vx?: number;
    vz?: number;
}
/** Blood that is still in the air. */
interface Splash {
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
    size: number;
    wait: number;
}
/** Somebody who only got halfway out. */
export interface Victim {
    suit: Suit;
    owner: number;
    /** Out of a door instead of a hatch. */
    isDoor: boolean;
    isBurnt: boolean;
    /** Head to the left on the screen. */
    isLeft: boolean;
    seconds: number;
    follow?: () => Place | undefined;
    /** He lets go. */
    onEnd: (place: Place) => void;
}
/** A charred piece that goes on smoking for a while. */
interface Smoulder {
    x: number;
    y: number;
    z: number;
    left: number;
    wait: number;
}
const MAX_SPLASHES = 40;
const MAX_SMOULDERS = 10;
const SPLASH_SECONDS = 38;
const SMEAR_SECONDS = 30;
/** Seconds from one picture of a smear that runs down to the next, and of somebody who climbs out and falls over. */
const RUN_SECONDS = 7;
const CLIMB_SECONDS = 0.28;
const SMOULDER_SECONDS = 5;
/** Longer than anything flies, rolls and lies there before it becomes a part of the ground. */
const SWEEP_SECONDS = 20;
/** How far a wall can be away to get something. */
const WALL_REACH = 330;
const WALL_STEP = 30;
/** Height difference at which a splash falls into a hole or is above the ground. */
const LEVEL = 70;
/** Share of the speed of a vehicle that is left to what comes out of it. */
const INHERITED = 0.7;
/** What the hats are in the 3D view, one for each `Suit`. */
const CREW_HATS = ["PC_HELMET", "PC_USHANKA", "PC_HELMET_STEEL", "PC_HELMET_WHITE", "PC_CAP", "PC_HARDHAT"];
/** Who wears a suit in the 3D view, one for each `Suit`. */
export const CREW_MODELS = ["GI", "CONS", "INIT", "ENGINEER", "SEAL", "CIVA"];
const ARMS_AND_LEGS = [Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg];
/** What is thrown out of a vehicle with its crew: limbs, boots, helmets, rags and blood. */
export class CrewPieces {
    readonly hanging: HangingThings;
    private sprites: CrewSprites;
    private looks = new Map<number, Look>();
    private types = new Map<string, BodyType>();
    private flesh = new Set<BodyType>();
    /** Palette row of everything that was in the fire. */
    private charred: number;
    private limbs = new Budget(0, 0);
    private models: LimbPieces;
    private bodies = new Budget(4, 1);
    private drop: ParticleType;
    /** What a limb loses on its way. */
    private dribble: ParticleType;
    private cloud: ParticleType;
    private reek: ParticleType;
    /** Seconds in which there still can be limbs to take away. */
    private sweeping = 0;
    private splashes: Splash[] = [];
    private smoulders: Smoulder[] = [];
    constructor(private ctx: VfxContext, private tools: CrewTools) {
        const { palette, sprites } = ctx;
        const { stains } = tools;
        this.sprites = defineCrewSprites(sprites);
        this.charred = addCharredColors(palette);
        this.models = new LimbPieces(ctx);
        this.hanging = new HangingThings(ctx, this.models);
        const blood = [palette.row("blood")];
        const drop = {
            sprite: sprites.get("gore-drop"), palettes: blood, life: [1.8, 2.6] as const, gravity: 1400, drag: 0.4, wind: 0.15, streak: true,
            ground: GroundRule.Die, nearer: 6,
        };
        // Most of them are too small to leave a mark, there would be no end of them.
        const mark = (share: number) => (x: number, y: number, z: number, speed: number) => {
            if (ctx.random.chance(share)) {
                stains.drop(x, y, z, speed / 1000);
            }
        };
        this.drop = new ParticleType({ ...drop, onGround: mark(0.6) });
        this.dribble = new ParticleType({ ...drop, onGround: mark(0.22) });
        this.cloud = new ParticleType({
            sprite: ctx.kit.sprites.wisp, palettes: blood, life: [0.3, 0.6], drag: 3.6, wind: 0.5, gravity: 120, jitter: 90,
            coverage: [0.8, 0.55, 0.3, 0.08], nearer: 10, priority: 0,
        });
        this.reek = new ParticleType({
            sprite: ctx.kit.sprites.wisp, palettes: [palette.row("oil"), palette.row("smoke")], life: [0.3, 0.75], drag: 2, wind: 0.8, gravity: -70,
            coverage: [0.8, 0.6, 0.35, 0.1], priority: 0,
        });
        this.applyQuality();
    }
    applyQuality(): void {
        const { maxBodies } = this.ctx.quality;
        this.limbs.resize(Math.min(44, maxBodies * 0.12), Math.min(14, maxBodies * 0.035));
        this.bodies.resize(Math.min(6, 1 + maxBodies * 0.015), 0.8);
    }
    /** Somebody of a crew. All of them wear the same within a side. */
    getLook(suit: Suit, owner: number): Look {
        const key = owner * 8 + suit;
        let look = this.looks.get(key);
        if (!look) {
            look = { name: `crew${suit}`, animal: false, sequences: new Map(), owner, drawn: () => drawCrewman(suit) };
            this.looks.set(key, look);
        }
        return look;
    }
    /**
     * Arms, legs and more fly in arcs. The first ones go up through the hatch, the others through the torn side.
     * @param heat Share that is charred, 0 to 1
     */
    tearLimbs(suit: Suit, owner: number, push: Shove, height: number, count: number, force: number, heat: number): void {
        const { bodies, palette, random } = this.ctx;
        const row = palette.teamRow(owner);
        for (let i = 0; i < count && this.limbs.take(); i++) {
            const limb = random.chance(0.13) ? Limb.Torso : random.chance(0.15) ? Limb.Head : random.pick(ARMS_AND_LEGS);
            const isHot = random.chance(heat);
            const reach = limb === Limb.Torso ? 0.6 : random.range(0.75, 1.15);
            const flight = this.aim(push, PACE * force * reach, i % 5 < 2);
            bodies.spawn(this.getLimb(isHot), push.x + random.spread(26), push.y + height * random.range(0.7, 1.1), push.z + random.spread(26),
                flight.x, flight.y, flight.z, suit * LIMBS_EACH + limb, isHot ? this.charred : row, this.models.make(CREW_MODELS[suit], limb, owner, isHot, true));
        }
    }
    /** Somebody is thrown out in one piece. */
    throwBody(look: Look, push: Shove, height: number, force: number, blood: number, isBurnt: boolean): boolean {
        if (!this.bodies.take()) {
            return false;
        }
        const { ctx: { random }, tools: { art, corpses } } = this;
        const flight = this.aim(push, force, random.chance(0.4));
        const corpse = corpses.throw(look, { x: push.x, y: push.y + height, z: push.z }, flight.x, flight.y, flight.z, isBurnt ? blood * 0.2 : blood);
        if (isBurnt) {
            corpse.burnt = true;
            corpse.palette = art.charred(corpse.picture);
        }
        return true;
    }
    /** What they wore: helmets, boots and torn overalls. */
    dropClothes(push: Shove, height: number, suit: Suit, owner: number, hats: number, boots: number, rags: number, force: number): void {
        const { ctx: { bodies, palette, random }, sprites } = this;
        const row = palette.teamRow(owner);
        const fling = (type: BodyType, variant: number, reach: number) => {
            const flight = this.aim(push, PACE * force * reach * random.range(0.6, 1.1), random.chance(0.5));
            bodies.spawn(type, push.x + random.spread(20), push.y + height, push.z + random.spread(20), flight.x, flight.y, flight.z, variant, row);
        };
        for (; hats > 0; hats--) {
            fling(this.getType("hat", {
                sprite: sprites.hat, palette: row, radius: 8, weight: 0.6, bounce: 0.45, friction: 0.35, floats: true, onImpact: this.clatter, models: CREW_HATS,
            }), suit, 1);
        }
        for (; boots > 0; boots--) {
            // Every third one is not empty.
            fling(this.getFlesh("boot", {
                sprite: sprites.boot, palette: row, radius: 8, weight: 0.8, bounce: 0.35, friction: 0.5, floats: true, models: ["PC_BOOT"],
                trail: { type: this.dribble, perSecond: 4, seconds: 0.7 }, onImpact: this.drip,
            }), random.int(0, sprites.boot.variants - 1), 1);
        }
        for (; rags > 0; rags--) {
            fling(this.getType("rag", {
                sprite: sprites.rag, palette: row, radius: 5, weight: 0.2, bounce: 0.05, friction: 0.8, drag: 1.5, floats: true, shadow: false, models: ["PC_RAG", { model: "PC_RAG", size: 0.7 }],
            }), random.int(0, sprites.rag.variants - 1), 1.3);
        }
    }
    /** A red mist that is gone again at once, and drops that fly out of it. */
    puff(push: Shove, height: number, clouds: number, drops: number, force: number): void {
        const { particles, random } = this.ctx;
        const { x, y, z, dirX, dirZ } = push;
        for (let i = this.ctx.amount(clouds); i > 0; i--) {
            const speed = force * random.range(0.3, 0.9);
            particles.spawn(this.cloud, x + dirX * 30 + random.spread(30), y + height + random.spread(24), z + dirZ * 30 + random.spread(30),
                (dirX + random.spread(0.7)) * speed, random.range(40, 260), (dirZ + random.spread(0.7)) * speed);
        }
        for (let i = this.ctx.amount(drops); i > 0; i--) {
            const flight = this.aim(push, force * random.range(0.6, 1.3), i % 4 === 0);
            particles.spawn(this.drop, x, y + height, z, flight.x, flight.y, flight.z);
        }
    }
    /** Marks on the ground in the direction of a blast. They appear when the drops come down. */
    splash({ x, y, z, dirX, dirZ }: Push, count: number, reach: number): void {
        const { random } = this.ctx;
        const hasDirection = !!(dirX || dirZ);
        const start = random.next() * Math.PI * 2;
        for (let i = 0; i < count && this.splashes.length < MAX_SPLASHES; i++) {
            const angle = hasDirection ? Math.atan2(dirZ, dirX) + random.spread(0.75) : start + ((i + random.spread(0.3)) / count) * Math.PI * 2;
            const way = reach * (0.3 + (0.7 * (i + random.next())) / count);
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            this.splashes.push({ x: x + cos * way, y, z: z + sin * way, dirX: cos, dirZ: sin, size: i % 3 === 0 ? 1 : 0.75, wait: 0.28 + way / 400 });
        }
    }
    /** Walls in the way of the blast get their share, as long as one can see that side of them. */
    splashWalls({ x, y, z, dirX, dirZ }: Push, height: number, count: number): void {
        const { ground, random } = this.ctx;
        for (; count > 0; count--) {
            const angle = dirX || dirZ ? Math.atan2(dirZ, dirX) + random.spread(0.6) : random.next() * Math.PI * 2;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            for (let way = WALL_STEP; way < WALL_REACH && cos + sin < -0.15; way += WALL_STEP) {
                const roof = ground.roofY(x + cos * way, z + sin * way);
                if (roof > y + 40) {
                    this.smear(x + cos * (way - 26), Math.min(roof - 25, y + height + random.spread(45)), z + sin * (way - 26));
                    break;
                }
            }
        }
    }
    /** Blood on something upright. It runs down slowly. */
    smear(x: number, y: number, z: number, follow?: () => Place | undefined): void {
        const { ctx: { palette, random }, sprites: { smear } } = this;
        this.hanging.add({
            sprite: smear, image: random.int(0, smear.variants - 1) * SMEAR_STEPS, palette: palette.row("blood"), x, y, z, follow,
            seconds: SMEAR_SECONDS * random.range(0.7, 1.1), pace: RUN_SECONDS * random.range(0.5, 1.3), isLeft: random.chance(0.5),
            sheds: { type: this.dribble, perSecond: 2.5 },
        });
    }
    /** Somebody comes out of a hatch or a door, falls over its rim, drips and lets go in the end. */
    hang({ x, y, z }: Place, { suit, owner, isDoor, isBurnt, isLeft, seconds, follow, onEnd }: Victim): void {
        const { ctx: { palette }, sprites: { hanging } } = this;
        this.hanging.add({
            sprite: hanging, image: (suit * POSES + (isDoor ? 1 : 0)) * CLIMB_STEPS, palette: isBurnt ? this.charred : palette.teamRow(owner), x, y, z,
            seconds, pace: CLIMB_SECONDS, isLeft, follow, onEnd, body: { name: CREW_MODELS[suit], owner, isBurnt },
            sheds: isBurnt ? { type: this.reek, perSecond: 6 } : { type: this.drop, perSecond: 4 },
        });
    }
    update(dt: number): void {
        const { particles, random, decals, source } = this.ctx;
        if (this.sweeping > 0 && !source.settings.gore.value) {
            this.sweeping -= dt;
            decals.clear((type) => this.flesh.has(type));
        }
        this.limbs.refill(dt);
        this.bodies.refill(dt);
        this.hanging.update(dt);
        for (let i = this.splashes.length - 1; i >= 0; i--) {
            const splash = this.splashes[i];
            splash.wait -= dt;
            if (splash.wait <= 0) {
                this.splashes.splice(i, 1);
                this.land(splash);
            }
        }
        for (let i = this.smoulders.length - 1; i >= 0; i--) {
            const smoulder = this.smoulders[i];
            smoulder.left -= dt;
            smoulder.wait -= dt;
            if (smoulder.left <= 0) {
                this.smoulders.splice(i, 1);
            }
            else if (smoulder.wait <= 0) {
                smoulder.wait = smoulder.left > 1.5 ? 0.16 : 0.4;
                particles.spawn(this.reek, smoulder.x + random.spread(14), smoulder.y + 10, smoulder.z + random.spread(14), random.spread(16), 50, random.spread(16));
            }
        }
    }
    /** The option was switched off. What is still in the air disappears as soon as it lies still. */
    clear(): void {
        this.splashes.length = this.smoulders.length = 0;
        this.hanging.clear();
        this.sweeping = SWEEP_SECONDS;
    }
    /** Velocity of a piece: up through the hatch, or away from the attacker through the torn side. */
    private aim({ dirX, dirZ, vx = 0, vz = 0 }: Shove, force: number, isUp: boolean): { x: number; y: number; z: number } {
        const { random } = this.ctx;
        const angle = isUp || !(dirX || dirZ) ? random.next() * Math.PI * 2 : Math.atan2(dirZ, dirX) + random.spread(0.85);
        const wide = force * (isUp ? random.range(0.15, 0.5) : random.range(0.6, 1.2));
        flight.x = Math.cos(angle) * wide + vx * INHERITED;
        flight.y = force * (isUp ? random.range(1.4, 2.1) : random.range(0.75, 1.45));
        flight.z = Math.sin(angle) * wide + vz * INHERITED;
        return flight;
    }
    private land({ x, y, z, dirX, dirZ, size }: Splash): void {
        const { ctx: { ground, random }, sprites: { splash }, tools: { bleeding, stains } } = this;
        const floor = ground.floorY(x, z, y);
        if (ground.isWater(x, z, floor)) {
            bleeding.open(x, floor, z, 0.3, 0);
        }
        else if (!ground.hasRoof(x, z) && Math.abs(floor - y) < LEVEL) {
            stains.print({
                sprite: splash, image: random.int(0, splash.variants - 1), x, y: floor + 1, z, size, flags: SpriteFlag.Ground,
                rotation: Math.atan2(dirX + dirZ, dirX - dirZ), seconds: SPLASH_SECONDS * random.range(0.75, 1.2),
            });
        }
    }
    private getLimb(isHot: boolean): BodyType {
        const trail = isHot ? { type: this.reek, perSecond: 13, seconds: 1.6 } : { type: this.dribble, perSecond: 13, seconds: 1 };
        return this.getFlesh(isHot ? "burnt limb" : "limb", {
            sprite: this.sprites.limb, palette: this.ctx.palette.row("master"), radius: 12, weight: 0.8, bounce: 0.26, friction: 0.5, floats: true,
            trail, onImpact: isHot ? this.smoulder : this.bleed,
        });
    }
    private getFlesh(name: string, options: BodyOptions): BodyType {
        // The part for the open sea lets flesh bleed in the water and takes it away with the option.
        const flesh = { ...options, isFlesh: true };
        const type = this.getType(name, flesh);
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
    private drip = ({ x, y, z, speed, contact }: BodyImpact): void => {
        if (contact < 3) {
            this.tools.stains.drop(x, y, z, speed / 500);
        }
    };
    private bleed = (impact: BodyImpact): void => {
        const { x, y, z, speed, surface, contact } = impact;
        if (contact > 3) {
            return;
        }
        this.ctx.signals.clatter.emit({ x, y, z, speed, surface, material: "flesh" });
        if (contact === 1 && speed > 260) {
            this.tools.bleeding.open(x, y, z, 0.1, 0);
        }
        this.drip(impact);
    };
    /** A charred piece goes on smoking where it lies. */
    private smoulder = ({ x, y, z, speed, surface, contact }: BodyImpact): void => {
        if (contact < 4) {
            this.ctx.signals.clatter.emit({ x, y, z, speed, surface, material: "flesh" });
        }
        const near = this.smoulders.find((other) => Math.hypot(other.x - x, other.z - z) < 90);
        if (near) {
            near.x = x;
            near.y = y;
            near.z = z;
        }
        else if (contact < 3 && this.smoulders.length < MAX_SMOULDERS && !this.ctx.ground.isWater(x, z, y)) {
            this.smoulders.push({ x, y, z, left: SMOULDER_SECONDS, wait: 0 });
        }
    };
    private clatter = ({ x, y, z, speed, surface, contact }: BodyImpact): void => {
        if (contact < 4) {
            this.ctx.signals.clatter.emit({ x, y, z, speed, surface, material: "metal" });
        }
    };
}
const flight = { x: 0, y: 0, z: 0 };
