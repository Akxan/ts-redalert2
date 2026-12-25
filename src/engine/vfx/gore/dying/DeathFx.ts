import { ParticleType } from "../../core/ParticlePool";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { Aftermath } from "../Aftermath";
import type { Bleeding } from "../Bleeding";
import { getSmokes } from "../bodySmoke";
import type { Corpses } from "../Corpses";
import type { CrushTrail } from "../CrushTrail";
import type { Doll } from "../doll/Doll";
import type { EmptyChutes } from "../EmptyChutes";
import { Limb } from "../figureCutter";
import type { Fragments, Push } from "../Fragments";
import type { GoreSprites } from "../goreSprites";
import type { SoldierArt } from "../SoldierArt";
import type { Stains } from "../Stains";
import { fallHard } from "../../horde/stomp";
import { isSnowy, thud } from "../thud";
import { BodyFx } from "./BodyFx";
import { Harm } from "./harm";
import type { Death } from "./moves";
import { Props } from "./Props";
import { playDoll } from "./playDoll";
import { PIXEL_ASIDE, PIXEL_NEAR } from "./screen";
import { Form, type Victim } from "./Victim";
/** They leave no open wounds. */
const DRY = [Harm.Unknown, Harm.Fire, Harm.Electricity, Harm.Radiation, Harm.Gas, Harm.Sea];
/** Share of the torn off parts that smoke after an explosion. */
export const HOT = 0.55;
/** Weaker devices show fewer parts than this many pieces allow. */
const PLENTY = 100;
/** How far torn off limbs start above the ground when a body lies there, compared to one that stands. */
const LOW = 0.18;
/** World units from the middle of a body to its side. */
const SIDE = 26;
/** Height of somebody with a figure compared to his picture, which is as tall as a door. */
const REAL_HEIGHT = 0.78;
/** World units of a man, for those who are taller. */
const GROWN = 100;
/** What still happens on a body that lies there. */
export interface Embers {
    /** Seconds. */
    flames?: number;
    sparks?: number;
    fumes?: number;
}
export interface Remains extends Embers {
    burnt?: boolean;
    /** Nothing that could still be thrown about. */
    flat?: boolean;
}
export interface GoreParts {
    sprites: GoreSprites;
    art: SoldierArt;
    fragments: Fragments;
    bleeding: Bleeding;
    stains: Stains;
    corpses: Corpses;
    aftermath: Aftermath;
    chutes: EmptyChutes;
    trail: CrushTrail;
}
/** What the dying do to the world around them. Blood and limbs are left out while the player does not want them. */
export class DeathFx {
    /** A part of somebody goes its own way, without these limbs. */
    split: (victim: Victim, lost: readonly Limb[], death: (part: Victim) => Death) => void = () => { };
    readonly body: BodyFx;
    readonly props: Props;
    private tracer: ParticleType;
    constructor(readonly ctx: VfxContext, private parts: GoreParts) {
        this.body = new BodyFx(ctx, parts.sprites);
        this.props = new Props(ctx, parts.art, parts.sprites.melted);
        this.tracer = new ParticleType({
            sprite: ctx.kit.sprites.spark, palettes: [ctx.palette.row("gold")], life: [0.3, 0.4], lit: false, streak: true, nearer: 8,
        });
    }
    get isBloody(): boolean {
        return this.ctx.source.settings.gore.value;
    }
    bleeds({ casualty, harm }: Victim): boolean {
        return this.isBloody && !casualty.circumstances.machine && !DRY.includes(harm);
    }
    /** Blood flies out of a wound, away from where the shot came from. */
    spray(victim: Victim, height: number, drops: number, force: number): void {
        if (this.bleeds(victim)) {
            this.parts.fragments.spray(victim, height * rise(victim), drops * victim.detail, force);
        }
    }
    /** Fine drops that stand in the air behind him. */
    mist(victim: Victim, height: number, amount: number): void {
        if (this.bleeds(victim)) {
            for (let i = this.ctx.amount(6 * amount * victim.detail); i > 0; i--) {
                this.parts.fragments.puff(victim, height * rise(victim), this.ctx.random.range(60, 420));
            }
        }
    }
    /** Straight up. */
    fountain(victim: Victim, height: number, drops: number): void {
        if (this.bleeds(victim)) {
            this.parts.fragments.fountain(victim, height * rise(victim), drops * victim.detail);
        }
    }
    /** Small bits to all sides. */
    scatter(victim: Victim, height: number, count: number, force: number): void {
        if (this.bleeds(victim)) {
            this.parts.fragments.scatter(victim, height * rise(victim), count * victim.detail, force);
        }
    }
    /** @param amount 1 = what a body loses */
    bleed(victim: Victim, amount: number, seconds: number, delay: number = 0): void {
        if (this.bleeds(victim)) {
            this.parts.bleeding.open(victim.x, victim.y, victim.z, amount, victim.detail < 0.5 ? 0 : seconds, delay, !!victim.look.risen);
        }
    }
    /** A drop on the ground below him. */
    drip(victim: Victim, size: number): void {
        if (this.bleeds(victim)) {
            const { x, y, z } = victim;
            this.parts.stains.drop(x, this.ctx.ground.floorY(x, z, y), z, size, !!victim.look.risen);
        }
    }
    /** Tears off limbs that he has lost from now on. */
    tearOff(victim: Victim, limbs: readonly Limb[], force: number, heat: number = 0): void {
        const { art, fragments } = this.parts;
        const isMachine = victim.casualty.circumstances.machine;
        if (!isMachine && !this.bleeds(victim)) {
            return;
        }
        const pictures = art.limbs(victim.look);
        const parts = this.pickParts(victim, limbs);
        victim.lost = [...victim.lost, ...limbs];
        if (isMachine) {
            // Soot hides the flesh that a picture shows where it is torn.
            victim.palette = this.props.charred(victim);
            fragments.scrap(victim, { ...pictures, palette: victim.palette }, parts, force);
        }
        else {
            fragments.tearOff(victim, pictures, parts, { force, heat, lift: victim.isUpright ? 1 : LOW, worn: victim.doll?.model });
        }
    }
    /** The weight above him presses everything out to both sides. */
    squeeze(victim: Victim, limbs: readonly Limb[], force: number): void {
        const { art, fragments } = this.parts;
        const { x, y, z, wayX, wayZ, detail, look } = victim;
        if (!this.bleeds(victim)) {
            return;
        }
        const parts = this.pickParts(victim, limbs);
        victim.doll?.lose(limbs);
        [-1, 1].forEach((side, i) => {
            const push: Push = { x: x - wayZ * side * SIDE, y, z: z + wayX * side * SIDE, dirX: -wayZ * side, dirZ: wayX * side, look };
            fragments.tearOff(push, art.limbs(look), parts.filter((_, index) => (index & 1) === i), { force, lift: LOW, worn: victim.doll?.model });
            fragments.spray(push, 14, 13 * detail, force);
            fragments.scatter(push, 20, 4 * detail, force * 0.8);
        });
    }
    /** The fire has got him. */
    char(victim: Victim): void {
        victim.isCharred = true;
        victim.palette = this.props.charred(victim);
    }
    /** Pressed into the ground by a vehicle. Without blood he only lies there. */
    flatten(victim: Victim, amount: number): void {
        victim.push(0, 0);
        if (this.isBloody) {
            this.crush(victim);
        }
        else if (victim.isUpright) {
            victim.lie(victim.wayX, victim.wayZ);
        }
        victim.remains = { flat: true };
        this.markTracks(victim);
        this.bleed(victim, amount, 0.5);
    }
    /** Nothing about him is higher than a hand. */
    crush(victim: Victim): void {
        if (victim.doll && victim.isUpright) {
            victim.lie(victim.wayX, victim.wayZ);
        }
        victim.isUpright = false;
        victim.lost = [];
        victim.form = Form.Flat;
        victim.figure = this.props.crushed(victim);
    }
    /** The vehicle that ran him over leaves red tracks. */
    markTracks(victim: Victim): void {
        const { vehicle } = victim.casualty;
        if (vehicle && this.bleeds(victim)) {
            this.parts.trail.start(vehicle, victim);
        }
    }
    /** His helmet and weapon fly off. */
    dropGear(victim: Victim, force: number, chance: number = 0.7): void {
        const { casualty: { helmet, weapon }, doll } = victim;
        const { fragments } = this.parts;
        // The helmet of a figure is a part of its head.
        if (helmet !== undefined && (!doll || !doll.hasLimb(Limb.Head)) && victim.random.chance(chance * victim.detail)) {
            fragments.dropHelmet(victim, helmet, force, doll?.model);
        }
        if (weapon !== undefined && (!doll || doll.has("weapon")) && victim.random.chance(chance * victim.detail)) {
            doll?.hide("weapon");
            fragments.dropWeapon(victim, weapon, victim.look.owner, force, doll?.model);
        }
    }
    /** The parachute goes its own way. */
    releaseChute(victim: Victim): void {
        const { casualty: { chute, canopy }, x, y, z } = victim;
        if (chute) {
            this.parts.chutes.release(x, y, z, canopy, !!victim.canopy, victim.cloth);
        }
        victim.canopy = undefined;
    }
    /** It stays above him, whatever happens to him. */
    holdChute(victim: Victim): void {
        victim.canopy = this.parts.chutes.findOpen(victim.casualty.canopy);
    }
    /** A shot into the sky. */
    shootUp({ x, y, z, random }: Victim): void {
        const { kit, particles } = this.ctx;
        const muzzle = y + 165;
        kit.flash(x, muzzle, z, 150, "gold", 0.09, 0.7);
        kit.burst(kit.spark, 2, x, muzzle, z, 120, 300);
        particles.spawn(this.tracer, x, muzzle, z, random.spread(260), 1700, random.spread(260));
    }
    /** He hits the ground. */
    thud(victim: Victim, strength: number): void {
        const { ctx } = this;
        const { x, y, z } = victim;
        thud(ctx, x, y, z, strength);
        fallHard(ctx, victim, strength);
        if (this.bleeds(victim) && isSnowy(ctx, x, z)) {
            // Warm blood in the cold.
            ctx.kit.burst(getSmokes(ctx).strand, 2, x, y + 10, z, 30, 60, 1, ctx.palette.row("steam"));
        }
    }
    /** Water closes above him. */
    splash({ x, y, z }: Victim, size: number): void {
        this.ctx.kit.splash(x, y, z, size);
        this.ctx.signals.splash.emit({ x, y, z, size });
    }
    /** The same body once more, for a part of him that goes its own way. The hips stay with the first one. */
    copyDoll({ doll }: Victim): Doll | undefined {
        const copy = doll && this.parts.corpses.dolls.copy(doll);
        copy?.hide("hips");
        return copy;
    }
    /** Nothing of him is left. */
    vanish(victim: Victim): void {
        const { doll } = victim;
        if (!doll?.isLost) {
            this.parts.corpses.dolls.remove(doll);
        }
        victim.doll = undefined;
    }
    /** Shows with his figure what the script has made of him. */
    play(victim: Victim): void {
        const { doll } = victim;
        if (doll?.isGone) {
            victim.dropDoll();
        }
        else if (doll && !this.parts.corpses.dolls.drive(doll, () => playDoll(victim, doll, this.ctx.ground))) {
            victim.dropDoll();
        }
    }
    /** From now on he lies there. */
    leave(victim: Victim, { burnt = false, flat = false, ...embers }: Remains = {}): void {
        const { art, corpses, aftermath } = this.parts;
        const { casualty, look, doll, form } = victim;
        const place = { x: victim.x, y: victim.y, z: victim.z };
        if (doll && victim.isAfloat) {
            doll.findMiddle(place);
            corpses.float(look, place, victim.vx, victim.vz, doll).burnt = burnt;
            return;
        }
        if (victim.isAfloat || (doll && victim.isAirborne)) {
            corpses.throw(look, place, victim.vx, 0, victim.vz, this.bleeds(victim) ? 0.6 : 0, doll);
            return;
        }
        if (doll && form === Form.Ash) {
            // Nobody holds the ashes. They sink into the ground, which stays black.
            return;
        }
        const picture = doll && form === Form.Body ? undefined : victim.keepFigure();
        const figure = picture ?? { ...art.last(look), image: 0, flags: SpriteFlag.None, dx: 0, dy: 0 };
        if (doll) {
            doll.findMiddle(place);
        }
        else if (victim.isUpright) {
            // Pictures of the game are drawn around the place where he stood.
            place.x += figure.dx * PIXEL_ASIDE + figure.dy * PIXEL_NEAR;
            place.z += figure.dy * PIXEL_NEAR - figure.dx * PIXEL_ASIDE;
        }
        const palette = burnt ? art.charred(figure) : victim.palette ?? figure.palette;
        const corpse = corpses.lay(look, place, figure, {
            image: figure.image, flags: figure.flags, palette, burnt, flat: flat && form !== Form.Bones, isAsh: form === Form.Ash, doll,
        });
        aftermath.smoulderOn({ ...casualty, ...place }, corpse, embers);
    }
    /** The most striking ones come first, so they are the ones that weak devices show. */
    private pickParts({ detail }: Victim, limbs: readonly Limb[]): readonly Limb[] {
        const share = detail * Math.min(1, this.ctx.quality.maxBodies / PLENTY);
        return limbs.slice(0, Math.max(1, Math.round(limbs.length * share)));
    }
}
function rise({ doll }: Victim): number {
    return doll ? REAL_HEIGHT * Math.max(1, doll.model.model.def.bounds[4] / GROWN) : 1;
}
