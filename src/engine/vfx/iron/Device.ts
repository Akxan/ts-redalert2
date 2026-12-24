import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { IronShell } from "@/engine/view3d/model/IronShell";
import type { Pose } from "@/engine/view3d/model/Pose";
import { landAir } from "../terrain/paint/LandAir";
import type { LampSink } from "../core/LampLight";
import type { VfxWorld } from "../core/VfxContext";
import type { IronEvent } from "../core/VfxSignals";
import { smooth, type IronContext } from "./IronContext";
import { ironHum } from "./ironHum";
import type { Field } from "./IronStage";
import { middleOf } from "./middleOf";
/** Iron that lies around the coils by quality level, from Auto to Ultra. */
const PIECES = [0, 0, 220, 620, 1200, 2000];
/** The middle of the rings, as a share of the height of the building. */
const CORE = 0.81;
const RINGS = ["NAIRON_A", "NAIRON_AB"];
/** Arcs between the claws and the core: the first picture shows none. */
const ARCS = ["NAIRON_F", "NAIRON_FB", "NAIRON_FC"];
/** The ball in the middle: the first picture is dark. */
const GLOW = "NAIRON_G";
/** Turns per second of the rings when the coils are empty and when they are full. */
const SLOW = 0.055;
const FAST = 1.15;
/** Seconds that the coils go on glowing and steaming after a shot. */
const COOLING = 6;
const RED = 0xff2a14;
const HOT = 0xffa070;
const point = new THREE.Vector3();
const middle = new THREE.Vector3();
/** The building that makes the field: its coils charge, stand ready, shoot, and cool down. */
export class Device {
    /** 0..1. Before the first look it is unknown. */
    charge = -1;
    /** Falls and rises slowly with that of the base, 0..1. */
    power = 1;
    /** Seconds since the last shot. */
    shot = Infinity;
    private speed = SLOW;
    private angle = 0;
    private time = 0;
    /** Seconds that the arcs of every claw are still there, and which picture shows them. */
    private readonly arcs = ARCS.map(() => ({ left: 0, picture: 0 }));
    private glow = 0;
    private figure?: Figure;
    private shell?: IronShell;
    private field?: Field;
    /** On the screen, and not below the shroud. */
    private isSeen = false;
    /** For the lamps. */
    private flash = 0;
    private wasWorking = false;
    constructor(private readonly ctx: IronContext, private readonly world: VfxWorld, readonly thing: any) { }
    get isSpawned(): boolean {
        return this.thing.isSpawned;
    }
    /** Another building needs the field, or this one gets one. */
    private setField(field: Field | undefined): void {
        if (field !== this.field) {
            this.hide();
            this.field = field;
            const { figure } = this;
            if (field && figure) {
                const { dust } = field, { place } = figure;
                middleOf(figure, middle);
                dust.place.set(middle.x, place.y, middle.z);
                dust.floor.measure(this.ctx, middle.x, middle.z, place.y);
            }
        }
    }
    /**
     * @param free A field that no other building uses
     * @returns True if it takes it
     */
    update(dt: number, free: Field | undefined): boolean {
        const { ctx, thing, world } = this, figure = ctx.models.find(thing);
        if (figure !== this.figure) {
            this.leave();
            this.figure = figure;
            if (figure) {
                figure.guide = this.guide;
            }
        }
        this.isSeen = !!figure?.isInView && world.isRevealed(figure.place.x, figure.place.z);
        this.setField(this.isSeen && figure!.built >= 1 ? free : undefined);
        this.time += dt;
        this.shot += dt;
        const weapon = thing.superWeaponTrait?.getSuperWeapon(thing), charge = Math.min(1, Math.max(0, weapon?.getChargeProgress?.() ?? 0));
        if (this.charge > 0.98 && charge < 0.5) {
            this.fire();
        }
        this.charge = charge;
        const isWorking = !!figure?.hasPower && figure.built >= 1;
        this.power += ((isWorking ? 1 : 0) - this.power) * (1 - Math.exp(-dt * (isWorking ? 1.4 : 0.8)));
        // Heavy rings need their time to get faster, and longer to run down.
        const goal = this.shot < 0.5 ? FAST * 2.4 : (SLOW + (FAST - SLOW) * smooth(0.02, 1, charge)) * (isWorking ? 1 : 0);
        this.speed += (goal - this.speed) * (1 - Math.exp(-dt * (this.shot < 0.5 ? 9 : goal < this.speed ? 0.55 : 1.1)));
        this.angle = (this.angle + this.speed * dt) % 100;
        this.flash = Math.max(0, this.flash - dt * 2.2);
        this.strikeArcs(dt, isWorking);
        if (this.isSeen) {
            this.hum(isWorking);
        }
        this.wasWorking = isWorking;
        if (figure) {
            this.show(figure, dt, isWorking);
        }
        return !!this.field;
    }
    light(lamps: LampSink): void {
        const { figure, charge, power, shot, time } = this;
        if (!figure || !this.isSeen || power < 0.02 || figure.built < 1) {
            return;
        }
        const pulse = charge >= 1 ? 0.72 + 0.28 * Math.sin(time * 4.2) : 0.75 + 0.25 * Math.sin(time * 1.7);
        const hot = shot < 0.55 ? 1 - shot / 0.55 : 0, strength = (0.10 + 0.62 * charge * charge) * power * pulse + 1.7 * hot + 0.45 * Math.max(0, 1 - shot / COOLING);
        middleOf(figure, middle);
        const y = figure.place.y + 2 * (middle.y - figure.place.y) * CORE;
        lamps.add(middle.x, y, middle.z, 560 + 340 * charge + 500 * hot, hot > 0.4 ? HOT : RED, strength + this.flash * 0.5 * power);
    }
    dispose(): void {
        this.leave();
        this.setField(undefined);
    }
    private leave(): void {
        const { figure } = this;
        if (figure) {
            figure.guide = undefined;
            if (this.shell && figure.iron === this.shell) {
                figure.iron = undefined;
            }
        }
        this.figure = undefined;
        this.hide();
        this.field = undefined;
    }
    private hide(): void {
        if (this.field) {
            this.field.dust.count = 0;
            this.field.light.hide();
        }
    }
    /** Turns the rings and shows the arcs. The building does everything else on its own. */
    private readonly guide = (pose: Pose): void => {
        const { angle, arcs, glow, figure } = this, anims = figure!.model.def.anims ?? {};
        for (let i = 0; i < RINGS.length; i++) {
            const anim = anims[RINGS[i]];
            if (anim?.kind === "spin") {
                pose.turn(anim.part, anim.axis[0], anim.axis[1], anim.axis[2], angle * (i ? -0.68 : 1) * Math.PI * 2);
            }
        }
        for (let i = 0; i < ARCS.length; i++) {
            pose.choose(ARCS[i], arcs[i].left > 0 ? arcs[i].picture : 0);
        }
        pose.choose(GLOW, glow);
    };
    private strikeArcs(dt: number, isWorking: boolean): void {
        const { arcs, charge, shot, ctx: { random }, time } = this;
        // Now and then one of them when it is idle, without a pause when it shoots.
        const rate = shot < 0.45 ? 30 : shot < 2 ? 2.5 : 0.10 + 1.5 * charge * charge;
        for (const arc of arcs) {
            arc.left -= dt;
            if (isWorking && arc.left <= 0 && random.chance(1 - Math.exp(-dt * rate))) {
                arc.left = random.range(0.05, 0.16);
                arc.picture = random.int(1, 4);
                this.flash = 1;
                this.tell("arc", 0.45 + 0.55 * charge);
            }
            else if (arc.left > 0 && random.chance(dt * 16)) {
                arc.picture = random.int(1, 4);
            }
        }
        const swell = charge >= 1 ? 1.5 + 1.5 * Math.sin(time * 4.2) : charge * charge * 2.2 * (0.6 + 0.4 * Math.sin(time * 1.7));
        this.glow = !isWorking ? 0 : shot < 0.6 ? 3 : shot < COOLING ? Math.round(2 * (1 - shot / COOLING)) : Math.min(3, Math.max(0, Math.round(swell)));
    }
    private fire(): void {
        const { ctx, figure } = this, { signals, random, particles, kit, ground } = ctx;
        this.shot = 0;
        if (!figure) {
            return;
        }
        middleOf(figure, middle);
        const { x, z } = middle, { y } = figure.place;
        // For a moment nothing is left for the lamps of the base.
        signals.surge.emit({ x, z, radius: 2600, seconds: 1.3 });
        if (!this.isSeen) {
            return;
        }
        signals.shock.emit({ x, y, z, strength: 1.2 });
        this.tell("shot", 1);
        landAir.blast(x, z, 110);
        kit.flash(x, y + 120, z, 430, "blood", 0.8, 1);
        for (let i = 0, count = ctx.amount(60); i < count; i++) {
            const angle = (i + random.next()) / count * Math.PI * 2, dx = Math.cos(angle), dz = Math.sin(angle), far = 400 / Math.max(Math.abs(dx), Math.abs(dz)) * random.range(1, 1.15);
            const px = x + dx * far, pz = z + dz * far, speed = random.range(520, 980);
            particles.spawn(kit.dust, px, ground.floorY(px, pz, y) + 8, pz, dx * speed, random.range(20, 100), dz * speed, random.chance(0.45) ? 2 : 1, kit.surfaceRow(ground.surfaceAt(px, pz, y)));
        }
    }
    /** The coils hum lower or higher with their turns, and run down when the base has no power left. */
    private hum(isWorking: boolean): void {
        const { charge, power, speed, shot, figure } = this, { x, y, z } = middleOf(figure!, middle), turns = Math.min(1.4, speed / FAST);
        if (power > 0.02) {
            ironHum.add("coilHum", x, y, z, power * (0.5 + 0.2 * charge), 0.72 + 0.28 * power + 0.12 * turns);
            ironHum.add("coilCharge", x, y, z, power * smooth(0.12, 1, charge) * (charge >= 1 ? 0.8 + 0.2 * Math.sin(this.time * 4.2) : 0.75) + Math.max(0, 0.6 - shot * 0.2), 0.62 + 0.5 * turns);
        }
        if (this.wasWorking && !isWorking && figure!.built >= 1) {
            this.tell("fail", 1);
        }
    }
    private tell(kind: IronEvent, strength: number): void {
        const { ctx: { signals }, figure } = this;
        if (figure && this.isSeen) {
            const { x, y, z } = middleOf(figure, middle);
            signals.iron.emit({ x, y, z, kind, strength });
        }
    }
    private show(figure: Figure, dt: number, isWorking: boolean): void {
        const { charge, power, shot, time, field, ctx } = this;
        // Its edges begin to glow when there is enough force in them, and pulse as soon as it is ready.
        const seams = charge >= 1 ? 0.62 + 0.38 * Math.sin(time * 4.2) : smooth(0.35, 1, charge) * (0.55 + 0.15 * Math.sin(time * 1.7));
        const after = shot < COOLING ? 1 - smooth(0.3, COOLING, shot) : 0, light = Math.max(seams * power, after);
        const heat = charge >= 1 ? 0.72 + 0.14 * Math.sin(time * 4.2) : 0.06 + 0.6 * charge * charge;
        // It may be below a shell of iron itself.
        if (!figure.iron || figure.iron === this.shell) {
            const shell = this.shell ??= createShell(figure);
            shell.bare(light, Math.min(1, Math.max(heat * power, after) + this.flash * 0.12 * power));
            figure.iron = shell;
        }
        if (isWorking && shot > 0.35 && shot < COOLING && this.isSeen) {
            this.blowSteam(figure, dt * (1 - shot / COOLING));
        }
        if (!field) {
            return;
        }
        const { dust, light: fx } = field, height = 2 * (middleOf(figure, middle).y - figure.place.y);
        dust.count = PIECES[ctx.quality.tier];
        dust.stage.set(shot < 0.7 ? 1 : charge, shot < 0.7 ? shot : -1, shot < 0.7 ? 1 : power, height * CORE);
        const blow = shot < 1.1 ? smooth(0, 0.07, shot) * (1 - smooth(0.4, 1.1, shot)) : 0;
        fx.field.set(shot < 5 ? shot : 0, 1, Math.max(blow, charge > 0.6 ? 0.5 * smooth(0.6, 1, charge) * power * (0.55 + 0.45 * Math.sin(time * 4.2)) : 0), 0);
        fx.tube.set(46, 120 + 120 * smooth(0.1, 0.9, shot), height * CORE, 2300);
        fx.whirl.set(blow, 2.6, 0.3 + 0.75 * smooth(0, 0.22, shot), 0);
        const run = shot / 0.95;
        fx.ground.set(1150, 0, 330 + 820 * (1 - (1 - Math.min(1, run)) ** 2), run < 1 ? 1 - run : 0);
        fx.update(ctx.quality.tier > 2);
    }
    /** The coils are hot: water boils on them. */
    private blowSteam(figure: Figure, seconds: number): void {
        const { ctx } = this, { random, particles, kit, palette } = ctx, places = figure.count("fire") || 1;
        for (let i = ctx.amount(26 * seconds); i > 0; i--) {
            if (random.chance(0.45) && figure.locate("fire", point, random.int(0, places - 1))) {
                particles.spawn(kit.steam, point.x + random.spread(20), point.y + 10, point.z + random.spread(20), random.spread(40), random.range(90, 200), random.spread(40), 1, palette.row("steam"));
            }
            else {
                middleOf(figure, point);
                const angle = random.next() * Math.PI * 2, height = 2 * (point.y - figure.place.y);
                particles.spawn(kit.steam, point.x + Math.cos(angle) * 105, figure.place.y + height * CORE + random.spread(50), point.z + Math.sin(angle) * 105,
                    Math.cos(angle) * 70, random.range(110, 240), Math.sin(angle) * 70, random.chance(0.3) ? 2 : 1, palette.row("steam"));
            }
        }
    }
}
/** Only the light in its seams, and in the ball that the rings turn around. */
function createShell({ model: { def: { anims, parts, bounds: [x0, y0, z0, x1, y1, z1] } } }: Figure): IronShell {
    const shell = new IronShell(0, 1, 40), spin = anims?.[RINGS[0]], pivot = spin?.kind === "spin" ? parts[spin.part]?.pivot : undefined;
    if (pivot) {
        shell.hit.set(...pivot);
    }
    else {
        shell.hit.set((x0 + x1) / 2, y0 + (y1 - y0) * CORE, (z0 + z1) / 2);
    }
    return shell;
}
