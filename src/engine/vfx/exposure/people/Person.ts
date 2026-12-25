import type { CanopySource } from "../../drop/CanopySource";
import type { VfxContext } from "../../core/VfxContext";
import * as THREE from "three";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VfxRandom } from "../../core/VfxRandom";
import type { WeatherCover } from "../../core/WeatherCover";
import { CALM, type WeatherPose } from "../../core/WeatherPose";
import type { Place } from "../../weather/places";
import { Descent } from "../air/Descent";
import { PersonAir } from "../air/PersonAir";
import { Detail, getPressure } from "../Elements";
import type { Exposed } from "../Exposed";
import type { ExposureKit } from "../ExposureKit";
import { Act, Acts, type Situation } from "./Acts";
import { Balance } from "./Balance";
import { Drops } from "./Drops";
import { readFigure, readUniform } from "./Figure";
import type { FigureCover } from "./FigureCover";
import { Garb } from "./Garb";
import type { LostHats } from "./LostHats";
import { Posture } from "./Posture";
import { Skin } from "./Skin";
import { createTraits, type Traits } from "./Traits";
/** Share of the wind that moves somebody who kneels behind sandbags, who shoots, and a dog. */
const KNEELING = 0.12;
const SHOOTING = 0.55;
const FOUR_LEGS = 0.12;
/** A wind that catches somebody by surprise with this force lets him stagger. */
const STAGGER = 0.17;
const STAGGER_RATE = 1.6;
/** World units per second he is pushed, and the spring that brings him back to where the match has him. */
const STAGGER_SPEED = 95;
const RETURN_FORCE = 26;
const RETURN_DAMPING = 7.5;
/** Pixels, further away health bar and shots would not fit any more. */
const MOST_WAY = 22;
/** What a dog that shakes itself throws off per second, more than any knock could: hardly any snow stays, and less than half of the water. */
const SHAKING = 3;
/** Share of his height somebody ducks in hail, under his arms, when he slips, and close to a tornado. */
const DUCK_HAIL = 0.1;
const DUCK_COVER = 0.2;
const DUCK_STORM = 0.12;
/** Lean and way of somebody who loses his feet. */
const SLIP_LEAN = 0.5;
const SLIP_SPEED = 80;
/** Seconds between two breaths, and those of a dog that pants. */
const BREATH_SECONDS = [2.2, 3.6] as const;
const PANT_SECONDS = [0.5, 1.1] as const;
/** World units from one picture to the next that nobody walks. */
const FARTHEST = 200;
/** Bears and apes, which the rules count among the humans. */
const WILD = ["POLARB", "JOSH"];
/** Those who shake themselves when their coat is full. A cow just stands there. */
const SHAKERS = ["DOG", "ADOG", "POLARB", "JOSH"];
const DOGS = ["DOG", "ADOG"];
/** World units of a person's height for a pixel of the picture. */
const SOLID_PIXEL = 5.6;
/** Size of a breath in the 3D view, where people have their real size. */
const MODEL_BREATH = 0.85;
/** World units from the top of a head down to the mouth, and from there to the lips. */
const MOUTH_BELOW = 14;
const LIPS = 14;
/** World units per second at which the head of somebody who stands sways in a wind of pressure 1. */
const SWAY = 290;
/** Less than this way, speed and share of his height is none. */
const UNSEEN = [0.02, 0.1, 1e-3] as const;
const air: Place = { x: 0, z: 0 };
const spot = { x: 0, y: 0, z: 0 };
const mouth = new THREE.Vector3();
/** One soldier or dog in the weather. */
export class Person implements Exposed {
    private readonly pose: WeatherPose = { ...CALM };
    private readonly random: VfxRandom;
    private readonly traits: Traits;
    /** What moving air does to his model. */
    private readonly breeze: PersonAir;
    /** His parachute in the 3D view, as long as he comes down on it. */
    private descent?: Descent;
    private readonly balance: Balance;
    private readonly acts: Acts;
    private readonly posture: Posture;
    private readonly skin: Skin;
    private readonly garb: Garb;
    private readonly drops: Drops;
    private readonly isAnimal: boolean;
    private readonly pause: readonly [number, number];
    private readonly shakes: boolean;
    private readonly situation: Situation;
    private readonly id: number;
    private wayX = 0;
    private wayZ = 0;
    private speedX = 0;
    private speedZ = 0;
    private duck = 0;
    private lastX = NaN;
    private lastZ = NaN;
    private breath: number;
    /** See `Exposed`. */
    patience = 0;
    private atX = NaN;
    private atY = NaN;
    private atZ = NaN;
    private stance: StanceType | undefined;
    constructor(readonly unit: any, readonly drawn: any, private readonly kit: ExposureKit, private readonly covers: FigureCover,
        private readonly hats: LostHats) {
        this.id = Number(unit.id) || 0;
        this.random = VfxRandom.fromName("weather" + this.id);
        this.traits = createTraits(this.id);
        this.breeze = new PersonAir(unit, drawn, kit, this.traits);
        this.balance = new Balance(this.traits);
        this.acts = new Acts(this.random, this.traits);
        this.posture = new Posture(drawn);
        this.skin = new Skin(this.random);
        this.isAnimal = unit.rules?.isHuman === false || WILD.includes(unit.name);
        this.shakes = SHAKERS.includes(unit.name);
        this.pause = DOGS.includes(unit.name) ? PANT_SECONDS : BREATH_SECONDS;
        this.drops = new Drops(kit);
        this.garb = new Garb(kit, this.traits, readUniform(this.builder, drawn.palette));
        this.breath = this.random.range(0, BREATH_SECONDS[1]);
        this.situation = {
            pressure: 0, surprise: 0, whirl: 0, isMoving: false, hasHat: false, isAnimal: this.isAnimal, burden: 0, idle: 0,
        };
        kit.ctx.weatherPoses.set(this.id, this.pose);
    }
    isStill(): boolean {
        const { unit } = this;
        const { x, y, z } = this.drawn.getPosition();
        return x === this.atX && z === this.atZ && y === this.atY && unit.stance === this.stance && !unit.isFiring && this.breeze.canRest(x, z);
    }
    update(): void {
        const { unit, drawn, kit, pose, balance, situation, acts } = this;
        const { elements } = kit;
        const { dt, time } = elements;
        const { x, y, z } = drawn.getPosition();
        this.atX = x;
        this.atY = y;
        this.atZ = z;
        this.patience = 0;
        if (unit.warpedOutTrait?.isActive()) {
            Object.assign(pose, CALM);
            return;
        }
        elements.airAt(x, z, air);
        const speed = Math.sqrt(air.x * air.x + air.z * air.z);
        const windX = speed > 1 ? air.x / speed : elements.windX;
        const windZ = speed > 1 ? air.z / speed : elements.windZ;
        const pressure = getPressure(speed);
        const { stance, zone } = unit;
        this.stance = stance;
        const isFalling = stance === StanceType.Paradrop;
        const isUpright = !isFalling && stance !== StanceType.Prone && stance !== StanceType.Deployed && zone === ZoneType.Ground;
        const isFree = isUpright && !unit.isFiring;
        balance.step(dt, time, pressure, this.getHold(isUpright, zone === ZoneType.Air));
        situation.pressure = pressure;
        situation.surprise = balance.surprise;
        situation.whirl = elements.whirlAt(x, z);
        situation.isMoving = !!unit.isMoving;
        situation.hasHat = this.hats.isWorn(this.id, unit);
        situation.burden = this.shakes || !kit.isSolid ? Math.max(this.skin.cover.wet * 0.8, this.skin.cover.snow) : 0;
        situation.idle = unit.isMoving || unit.isFiring ? 0 : situation.idle + dt;
        if (!isFree && acts.current !== Act.None) {
            acts.stop();
        }
        else if (isFree && elements.detail >= Detail.Gear && acts.step(dt, elements, situation)) {
            this.begin(acts.current);
        }
        if (isFree) {
            this.stagger(dt, pressure, windX, windZ);
        }
        this.lie(dt, isFree);
        this.settle(dt);
        const duck = this.getDuck(isUpright);
        this.duck += (duck - this.duck) * (1 - Math.exp(-dt * 9));
        if (Math.abs(duck - this.duck) < UNSEEN[2]) {
            this.duck = duck;
        }
        const lean = balance.lean * (this.posture.isActive ? 0.1 : 1) + (acts.current === Act.Drink ? 0.07 : 0);
        pose.leanX = windX * lean;
        pose.leanZ = windZ * lean;
        pose.duck = this.duck;
        pose.wayX = this.wayX;
        pose.wayZ = this.wayZ;
        if (acts.current === Act.Shake) {
            this.shakeCoat(x, y, z);
        }
        // Where canopies of real cloth are shown those carry him, see `DropModule`.
        if (isFalling && kit.isSolid && !(kit.ctx as VfxContext & { canopies?: CanopySource }).canopies?.isShown) {
            (this.descent ??= new Descent(kit.ctx, unit, drawn, kit.canopies)).update(dt, time, pose, elements.steady);
        }
        else if (isFalling) {
            this.drift(x, y, z, pressure, windX, windZ);
        }
        else {
            this.descent = this.descent?.land();
            this.breeze.update(pose, situation.hasHat, isUpright);
        }
        const own = kit.ctx.covers?.get(unit);
        if (own) {
            this.skin.follow(own);
        }
        else {
            this.skin.step(dt, elements, !!unit.isMoving);
        }
        if (own && elements.detail >= Detail.Gear && zone !== ZoneType.Water) {
            this.shed(own, x, z, dt);
        }
        this.lastX = x;
        this.lastZ = z;
        if (elements.detail >= Detail.Gear) {
            this.show(x, z, isUpright && !this.posture.isActive, isFree, speed, windX, windZ);
        }
        if (!situation.isMoving && !isFalling && acts.current === Act.None && !this.posture.isActive && this.duck === duck &&
            this.wayX === 0 && this.wayZ === 0 && this.speedX === 0 && this.speedZ === 0 && this.breeze.canRest(x, z)) {
            this.patience = elements.restFor(SWAY * pressure * this.traits.give);
        }
    }
    fire(heading: number): void {
        this.patience = 0;
        this.dropSnow(0.35);
        this.balance.push(-(Math.sin(heading) * this.kit.elements.windX + Math.cos(heading) * this.kit.elements.windZ) * 0.2);
    }
    shake(force: number): void {
        this.patience = 0;
        this.dropSnow(Math.min(1, 0.4 + force * 0.4));
    }
    leave(): void {
        this.posture.release();
        this.breeze.leave();
        this.descent = this.descent?.leave();
        this.kit.ctx.weatherPoses.delete(this.id);
    }
    private get builder(): any {
        return this.drawn.shpRenderable?.builder;
    }
    /** How much of the wind arrives in his legs. */
    private getHold(isUpright: boolean, isAirborne: boolean): number {
        const { unit } = this;
        const share = isAirborne ? 0.8 : !isUpright ? KNEELING : unit.isFiring ? SHOOTING : 1;
        return share * (this.isAnimal ? FOUR_LEGS : 1);
    }
    private getDuck(isUpright: boolean): number {
        const { acts, situation, kit: { elements } } = this;
        if (!isUpright || this.posture.isActive) {
            return 0;
        }
        const storm = Math.max(0, situation.pressure - 0.35) * DUCK_STORM + situation.whirl * DUCK_STORM;
        const hail = Math.min(1, elements.hail * 2) * DUCK_HAIL * (situation.isMoving ? 1.4 : 0.6);
        return storm + hail + (acts.current === Act.Cover ? DUCK_COVER * Math.min(1, elements.hail + 0.5) : 0);
    }
    private begin(act: Act): void {
        const { windX, windZ } = this.kit.elements;
        if (act === Act.Slip || act === Act.Fall) {
            const angle = this.random.range(0, Math.PI * 2);
            this.speedX += Math.cos(angle) * SLIP_SPEED;
            this.speedZ += Math.sin(angle) * SLIP_SPEED;
            this.balance.push(-(Math.cos(angle) * windX + Math.sin(angle) * windZ) * SLIP_LEAN * 12);
            this.dropSnow(0.5);
        }
    }
    /** A gust pushes him a step to the side, and it can take his hat. */
    private stagger(dt: number, pressure: number, windX: number, windZ: number): void {
        const { balance, random, situation, traits } = this;
        const shove = balance.surprise - STAGGER;
        if (shove > 0 && random.chance(shove * STAGGER_RATE * traits.give * 4 * dt)) {
            const push = STAGGER_SPEED * random.range(0.6, 1.3) * Math.min(1.4, 0.6 + shove * 2);
            this.speedX += windX * push;
            this.speedZ += windZ * push;
        }
        if (situation.hasHat && this.acts.current !== Act.HoldHat && this.hats.isInDanger(pressure)) {
            const figure = readFigure(this.builder);
            if (figure && this.hats.tryToTake(dt, this.unit, pressure, random)) {
                this.toWorld(figure.headX, figure.top, spot);
                this.hats.blowAway(spot.x, spot.y, spot.z, windX * pressure, windZ * pressure, this.unit);
            }
        }
    }
    private lie(dt: number, isFree: boolean): void {
        const { acts, posture } = this;
        const lies = isFree && posture.canLie && (acts.current === Act.PressDown || acts.current === Act.Fall && acts.progress < 0.8);
        if (lies || posture.isActive) {
            if (isFree) {
                posture.step(dt, lies);
            }
            else {
                posture.release();
            }
        }
    }
    /** Comes back to where the match has him. */
    private settle(dt: number): void {
        this.speedX -= (this.wayX * RETURN_FORCE + this.speedX * RETURN_DAMPING) * dt;
        this.speedZ -= (this.wayZ * RETURN_FORCE + this.speedZ * RETURN_DAMPING) * dt;
        this.wayX += this.speedX * dt;
        this.wayZ += this.speedZ * dt;
        const way = Math.sqrt(this.wayX * this.wayX + this.wayZ * this.wayZ);
        if (way > MOST_WAY) {
            this.wayX *= MOST_WAY / way;
            this.wayZ *= MOST_WAY / way;
        }
        else if (way < UNSEEN[0] && Math.abs(this.speedX) + Math.abs(this.speedZ) < UNSEEN[1]) {
            this.wayX = this.wayZ = this.speedX = this.speedZ = 0;
        }
    }
    /** The wind carries a parachute along. Closer to the ground it comes to where the match lets it land. */
    private drift(x: number, y: number, z: number, pressure: number, windX: number, windZ: number): void {
        const { pose, kit: { ctx, elements }, traits } = this;
        const height = y - ctx.ground.floorY(x, z, y);
        const share = Math.min(1, Math.max(0, height) / 520);
        const way = (30 + 190 * pressure) * share * share * traits.give;
        const swing = Math.sin(elements.time * 1.1 + traits.phase * 9) * 26 * pressure * share;
        pose.wayX = windX * way - windZ * swing;
        pose.wayZ = windZ * way + windX * swing;
        pose.leanX = windX * 0.35 * pressure * share;
        pose.leanZ = windZ * 0.35 * pressure * share;
        pose.duck = 0;
    }
    private shakeCoat(x: number, y: number, z: number): void {
        const { acts, kit: { ctx, rows, spray, powder, elements }, pose, random, skin } = this;
        const wiggle = Math.sin(acts.age * 46) * 6 * Math.sin(acts.progress * Math.PI);
        pose.wayX += elements.right.x * wiggle / 6;
        pose.wayZ += elements.right.z * wiggle / 6;
        const isSnowy = skin.cover.snow > skin.cover.wet;
        for (let i = random.round(38 * elements.dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2;
            const out = random.range(70, 190);
            ctx.particles.spawn(isSnowy ? powder : spray, x, y + 40, z, Math.cos(angle) * out, random.range(60, 230), Math.sin(angle) * out, 1,
                isSnowy ? rows.snow : rows.water);
        }
        skin.cover.wet *= 1 - 0.7 * elements.dt;
        skin.shakeOff(1.5 * elements.dt);
        ctx.covers?.get(this.unit)?.shake(1 - Math.exp(-SHAKING * elements.dt));
    }
    /** What runs off his model and flies out of his clothes. */
    private shed(own: WeatherCover, x: number, z: number, dt: number): void {
        const model = this.kit.ctx.models.find(this.unit), way = Math.hypot(x - this.lastX, z - this.lastZ);
        if (model && dt > 0) {
            const share = way < FARTHEST ? 1 / dt : 0;
            this.drops.update(model, own, share && (x - this.lastX) * share, share && (z - this.lastZ) * share);
        }
    }
    private dropSnow(share: number): void {
        const { kit, skin, random } = this;
        const own = kit.ctx.covers?.get(this.unit), model = own && kit.ctx.models.find(this.unit);
        if (model) {
            this.drops.beat(model, own, share);
        }
        const lost = skin.shakeOff(share);
        const { elements: { detail }, ctx, lump } = kit;
        const figure = lost > 0.12 && detail >= Detail.Gear ? readFigure(this.builder) : undefined;
        if (figure) {
            for (let i = random.round(2 + lost * 4); i > 0; i--) {
                this.toWorld(figure.headX + random.spread(3), figure.headY - random.range(-1, 5), spot);
                ctx.particles.spawn(lump, spot.x, spot.y, spot.z, random.spread(50), random.range(10, 70), random.spread(50));
            }
        }
    }
    private show(x: number, z: number, stands: boolean, isFree: boolean, speed: number, windX: number, windZ: number): void {
        const { unit, kit, skin, acts, garb } = this;
        const { elements, ctx } = kit;
        if (unit.zone === ZoneType.Water) {
            return;
        }
        if (kit.isSolid) {
            // A model wears all of that itself.
            this.breathe();
            return;
        }
        const mesh = this.drawn.shpRenderable?.getShapeMesh();
        const figure = readFigure(this.builder);
        if (!mesh || !figure) {
            return;
        }
        const turn = elements.turnOf(windX, windZ);
        if (!skin.isClean && !unit.cloakableTrait?.isCloaked()) {
            mesh.updateWorldMatrix(true, false);
            this.covers.add(mesh, skin.cover, Math.cos(turn) * Math.min(1, speed / 420), ctx.light.tintAt(x, z), elements.viewer);
        }
        if (stands && !this.isAnimal) {
            const place = this.place;
            garb.showCloth(figure, place, getPressure(speed), turn);
            if (!this.situation.hasHat && this.hats.isBare(this.id)) {
                garb.showHair(figure, place, this.id);
            }
            if (isFree) {
                garb.showArms(figure, place, acts, turn);
            }
        }
        this.breathe();
    }
    /** A model has a head even where the picture of somebody is not to be read, as with cows, bears and many civilians. */
    private breathe(): void {
        const { kit, unit, random } = this;
        const { elements, ctx, breath } = kit;
        if (elements.cold < 0.3) {
            return;
        }
        this.breath -= elements.dt * (unit.isMoving ? 1.7 : 1);
        if (this.breath <= 0) {
            // What it is late already does not count for the next one.
            this.breath += random.range(...this.pause);
            const model = ctx.models.find(unit);
            // The place where an animal bites is its mouth. That of people is below the top of their head.
            const bite = this.isAnimal ? model?.locate("muzzle", mouth) : undefined, at = bite ?? model?.locate("head", mouth);
            const figure = at ? undefined : readFigure(this.builder);
            if (!at && !figure) {
                return;
            }
            // A model looks along +x when it is not turned, and its head is where it really is.
            const angle = model ? model.angle + Math.PI / 2 : ((unit.direction ?? 0) * Math.PI) / 180;
            const dirX = model ? Math.sin(angle) : -Math.sin(angle);
            const dirZ = model ? Math.cos(angle) : -Math.cos(angle);
            const { x, y, z } = at ?? this.toWorld(figure!.headX, figure!.headY - 1, spot);
            const lips = bite ? 0 : LIPS;
            ctx.particles.spawn(breath, x + dirX * lips, at && !bite ? y - MOUTH_BELOW : y, z + dirZ * lips, dirX * 60, random.range(-4, 16), dirZ * 60, model ? MODEL_BREATH : 1);
        }
    }
    private readonly place = (right: number, up: number): typeof spot => this.toWorld(right, up, spot);
    /** World place of a pixel of his picture, bent and moved as it is shown. */
    private toWorld(right: number, up: number, out: typeof spot): typeof spot {
        const { drawn, kit: { elements } } = this;
        const { x, y, z } = drawn.getPosition();
        if (this.kit.isSolid) {
            // He stands upright in the world, not on the screen.
            const { elements: moved } = drawn.poseObj.matrix;
            out.x = x + moved[12];
            out.y = y + Math.max(0, up) * SOLID_PIXEL;
            out.z = z + moved[14];
            return out;
        }
        const main = drawn.mainObject.position;
        const localX = main.x + elements.right.x * right + elements.up.x * up;
        const localY = main.y + elements.right.y * right + elements.up.y * up;
        const localZ = main.z + elements.right.z * right + elements.up.z * up;
        const pose = drawn.poseObj.matrix.elements;
        out.x = x + localX + pose[4] * localY + pose[12];
        out.y = y + pose[1] * localX + pose[5] * localY + pose[9] * localZ + pose[13];
        out.z = z + localZ + pose[6] * localY + pose[14];
        return out;
    }
}
