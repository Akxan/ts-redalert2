import { EventType } from "@/game/event/EventType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { Film } from "../core/OpenWater";
import { BatchMode, PIXEL_RISE, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { CasualtyReader, type Attacker, type Soldier } from "../gore/readCasualty";
import { SoldierArt } from "../gore/SoldierArt";
import { petrified } from "../iron/petrified";
import { AnimalArt, SIDES, type AnimalPictures } from "./animalArt";
import { DyingSwimmer } from "./DyingSwimmer";
import type { SeaFx } from "./SeaFx";
interface Point {
    x: number;
    y: number;
    z: number;
}
/** The parts of a unit of the match that are read. */
export interface SeaAnimal {
    readonly id: number;
    readonly name: string;
    readonly isSpawned: boolean;
    /** Degrees. */
    readonly direction: number;
    readonly deathType?: DeathType;
    readonly healthTrait?: { readonly health: number };
    readonly position: { readonly worldPosition: Point };
    readonly owner?: Soldier["owner"];
    readonly rules?: { organic?: boolean; naval?: boolean };
    readonly art?: Soldier["art"] & { facings: number; walkFrames: number; startWalkFrame: number };
    readonly submergibleTrait?: { isSubmerged(): boolean };
    isVehicle(): boolean;
}
/** One that is dying. */
interface Victim {
    readonly pictures?: AnimalPictures;
    /** In the 3D view. */
    readonly swimmer?: DyingSwimmer;
    readonly isSquid: boolean;
    readonly side: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly beat: number;
    /** Carried by the water once it does not swim any more. */
    readonly wayX: number;
    readonly wayZ: number;
    age: number;
    /** What is still to come, the first one next. */
    events: { at: number; run: () => void }[];
}
interface Wound {
    readonly animal: SeaAnimal;
    left: number;
    dripIn: number;
}
const SQUID = "SQD";
const RENDER_ORDER = -0.28;
const MOST_VICTIMS = 10;
const MOST_WOUNDS = 14;
/** Pixels around the screen in which a death is shown. */
const MARGIN = 120;
/** Seconds that a wounded animal leaves a trail, at the weakest and at the hardest hit. */
const TRAIL_SECONDS: readonly [number, number] = [4, 11];
const DRIP_SECONDS = 0.34;
/** Below this health it bleeds as long as it lives. */
const WEAK_HEALTH = 45;
const WEAK_DRIP_SECONDS = 1.1;
/** The dolphin: it beats about, rolls over, goes down, and comes up again. */
const LASH = 1;
const ROLLED = 1.9;
const DOWN = 3.4;
const UP = 6;
const AFLOAT = 7;
/** The squid stays at the surface. */
const LIMP = 4.6;
const SQUID_LASH = 1.1;
/** Share of the way down of a dying one that a squid goes, and world units that one is deep below the water. */
const AWASH = 0.12;
const DEEP = 95;
const CARCASS_SECONDS: readonly [number, number] = [45, 75];
/** Dolphins and squids: wounded ones leave a trail of blood, dead ones drift in it. */
export class SeaAnimals {
    private batch: SpriteBatch;
    private art: AnimalArt;
    private reader?: CasualtyReader;
    private world?: VfxWorld;
    private victims: Victim[] = [];
    private wounds = new Map<number, Wound>();
    constructor(private ctx: VfxContext, private fx: SeaFx) {
        this.art = new AnimalArt(ctx.sprites, ctx.palette, new SoldierArt(ctx.sprites, ctx.palette));
        this.batch = new SpriteBatch(MOST_VICTIMS * 2, ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER, { depthWrite: false });
        ctx.root.add(this.batch.mesh);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.reader = new CasualtyReader(world, this.ctx.ground);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: SeaAnimal; attackerInfo?: Attacker }) => {
            if (this.isAtSea(target) && target.isSpawned && target.deathType !== DeathType.Temporal && target.deathType !== DeathType.None && !petrified.has(target)) {
                this.kill(target, attackerInfo);
            }
        });
        world.on(EventType.InflictDamage, ({ target, damageHitPoints, currentHealth }:
            { target: SeaAnimal; damageHitPoints: number; currentHealth: number }) => {
            if (damageHitPoints > 0 && currentHealth > 0 && this.isAtSea(target) && target.isSpawned && !target.submergibleTrait?.isSubmerged()) {
                this.hurt(target, damageHitPoints / (damageHitPoints + currentHealth));
            }
        });
    }
    update(dt: number): void {
        this.bleed(dt);
        for (const victim of this.victims) {
            victim.age += dt;
            victim.swimmer && this.move(victim, victim.swimmer, dt);
            while (victim.events.length && victim.events[0].at <= victim.age) {
                victim.events.shift()!.run();
            }
        }
        this.victims = this.victims.filter(({ events, swimmer }) => {
            events.length || swimmer?.remove();
            return events.length;
        });
    }
    draw(): void {
        const { batch, victims } = this;
        if (victims.length || batch.mesh.visible) {
            batch.begin();
            victims.forEach((victim) => victim.pictures && !victim.swimmer?.isShown && this.drawVictim(victim, victim.pictures));
            batch.end();
        }
    }
    clear(): void {
        this.victims.forEach(({ swimmer }) => swimmer?.remove());
        this.victims.length = 0;
        this.wounds.clear();
    }
    dispose(): void {
        this.clear();
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    /** @param strength Share of its life that a hit takes */
    private hurt(animal: SeaAnimal, strength: number): void {
        const { ctx, fx, wounds } = this;
        const { x, y, z } = animal.position.worldPosition;
        if (!ctx.view.contains(x, y, z, MARGIN) || !this.world?.isRevealed(x, z)) {
            return;
        }
        const [least, most] = TRAIL_SECONDS;
        const wound = wounds.get(animal.id);
        const left = Math.max(wound?.left ?? 0, least + (most - least) * Math.min(1, strength * 2.5));
        if (wound) {
            wound.left = left;
        }
        else if (wounds.size < MOST_WOUNDS) {
            wounds.set(animal.id, { animal, left, dripIn: 0 });
        }
        fx.spurt(x, y, z, 3 + strength * 12, 220);
        fx.splash(x, y, z, 0.7 + strength, true);
        ctx.water.spill(Film.Blood, x, z, Math.min(0.9, 0.2 + strength * 1.6));
    }
    private bleed(dt: number): void {
        const { ctx, wounds } = this;
        for (const animal of (this.world?.scan.vehicles ?? []) as SeaAnimal[]) {
            if ((animal.healthTrait?.health ?? 100) < WEAK_HEALTH && !wounds.has(animal.id) && wounds.size < MOST_WOUNDS && this.isAtSea(animal)) {
                wounds.set(animal.id, { animal, left: 0, dripIn: WEAK_DRIP_SECONDS });
            }
        }
        for (const [id, wound] of wounds) {
            const { animal } = wound;
            const isWeak = (animal.healthTrait?.health ?? 0) < WEAK_HEALTH;
            wound.left -= dt;
            wound.dripIn -= dt;
            if (!animal.isSpawned || (wound.left <= 0 && !isWeak)) {
                wounds.delete(id);
            }
            else if (wound.dripIn <= 0) {
                const isFresh = wound.left > 0;
                wound.dripIn = isFresh ? DRIP_SECONDS : WEAK_DRIP_SECONDS;
                const { x, z } = animal.position.worldPosition;
                if (!animal.submergibleTrait?.isSubmerged()) {
                    ctx.water.spill(Film.Blood, x, z, isFresh ? 0.12 + 0.02 * Math.min(6, wound.left) : 0.1);
                }
            }
        }
    }
    private kill(animal: SeaAnimal, attacker: Attacker | undefined): void {
        const { ctx, victims, world } = this;
        const { x, y, z } = animal.position.worldPosition;
        this.wounds.delete(animal.id);
        if (victims.length >= MOST_VICTIMS || !ctx.view.contains(x, y, z, MARGIN) || !world!.isRevealed(x, z)) {
            return;
        }
        const isSquid = animal.name === SQUID;
        const gore = ctx.source.settings.gore.value;
        const from = attacker?.obj?.position?.worldPosition;
        const distance = from ? Math.hypot(x - from.x, z - from.z) || 1 : 1;
        const push = from ? 34 : 0, beat = ctx.random.next() * 6, alive = ctx.models.find(animal);
        const victim: Victim = {
            pictures: this.getPictures(animal, isSquid), isSquid, side: getSide(animal.direction), x, y: ctx.ground.mapY(x, z), z, beat,
            swimmer: alive && new DyingSwimmer(ctx.models, alive, animal.owner?.color.asHex(), ctx.random, beat), wayX: from ? ((x - from.x) / distance) * push : 0, wayZ: from ? ((z - from.z) / distance) * push : 0,
            age: 0, events: [],
        };
        victims.push(victim);
        if (isSquid) {
            this.planSquid(victim, gore);
        }
        else {
            this.planDolphin(victim, gore);
        }
        victim.events.sort((a, b) => a.at - b.at);
    }
    private planDolphin(victim: Victim, gore: boolean): void {
        const { ctx, fx } = this;
        const { events, y } = victim;
        const blood = (at: number, amount: number) => events.push({ at, run: () => {
            const { x, z } = place(victim);
            ctx.water.spill(Film.Blood, x, z, amount, victim.wayX, victim.wayZ);
        } });
        fx.spurt(victim.x, y, victim.z, 12, 330);
        fx.tear(victim.x, y, victim.z, 4, 260);
        this.lash(victim, 0, LASH, 50);
        [0, 0.35, 0.8, 1.4, 2.2, 3.1, 4.2].forEach((at, i) => blood(at, 0.75 - i * 0.07));
        for (let at = ROLLED; at < UP; at += 0.22) {
            events.push({ at, run: () => fx.bubbles(place(victim).x, y, place(victim).z, 26, 2, at < DOWN + 0.6) });
        }
        if (gore) {
            events.push({ at: UP, run: () => fx.splash(place(victim).x, y, place(victim).z, 0.7, true) });
            events.push({ at: AFLOAT, run: () => this.release(victim) });
        }
        else {
            events.push({ at: UP, run: () => { } });
        }
    }
    private planSquid(victim: Victim, gore: boolean): void {
        const { ctx, fx } = this;
        const { random } = ctx;
        const { events, x, y, z } = victim;
        const pour = (film: Film, at: number, amount: number) => events.push({ at, run: () => {
            const angle = random.next() * Math.PI * 2;
            const spot = place(victim);
            ctx.water.spill(film, spot.x + Math.cos(angle) * 40, spot.z + Math.sin(angle) * 40, amount, Math.cos(angle) * 40, Math.sin(angle) * 40);
        } });
        fx.spurt(x, y, z, 8, 300);
        this.lash(victim, 0, 1.3, 105);
        [0, 0.2, 0.5, 0.9, 1.5].forEach((at, i) => pour(Film.Ink, at, 0.9 - i * 0.12));
        [0.3, 0.8, 1.6, 2.6, 3.8].forEach((at, i) => pour(Film.Blood, at, 0.7 - i * 0.08));
        for (let at = 1; at < LIMP; at += 0.3) {
            events.push({ at, run: () => fx.bubbles(x, y, z, 60, 2, false) });
        }
        events.push({ at: LIMP, run: () => gore && this.release(victim) });
    }
    /** It beats the water around it. */
    private lash({ events, x, y, z }: Victim, from: number, until: number, reach: number): void {
        const { fx, ctx: { random } } = this;
        for (let at = from; at < until; at += 0.26) {
            events.push({ at, run: () => {
                const angle = random.next() * Math.PI * 2;
                fx.splash(x + Math.cos(angle) * reach, y, z + Math.sin(angle) * reach, random.range(0.7, 1.3), at > 0.3);
            } });
        }
    }
    private move(victim: Victim, swimmer: DyingSwimmer, dt: number): void {
        const { age, y, isSquid } = victim, { x, z } = place(victim), gore = this.ctx.source.settings.gore.value;
        if (age < (isSquid ? SQUID_LASH : LASH)) {
            swimmer.lash(x, y, z, age);
        }
        else if (isSquid) {
            const gone = gore ? 0 : Math.max(0, (age - 2) / (LIMP - 2));
            swimmer.die(x, y, z, (age - SQUID_LASH) / (LIMP - 0.6 - SQUID_LASH), AWASH, gone * gone * DEEP, dt);
        }
        else {
            const rise = Math.min(1, Math.max(0, (age - UP) / (AFLOAT - UP))), sinking = Math.max(0, (age - ROLLED) / (DOWN - ROLLED));
            swimmer.die(x, y, z, (age - LASH) / (DOWN - LASH), age < UP ? 1 : 0, age < UP ? Math.min(1, sinking) ** 2 * DEEP : (1 - rise) ** 2 * DEEP * 0.6, dt);
        }
    }
    /** From now on the water carries it. */
    private release(victim: Victim): void {
        const { pictures, side, isSquid, y, wayX, wayZ, swimmer } = victim;
        if (pictures) {
            const solid = swimmer?.release(), { x, z } = solid?.place ?? place(victim);
            this.ctx.water.float({
                sprite: pictures.dead, image: 0, views: SIDES, turn: (side / SIDES) * Math.PI * 2, palette: isSquid ? pictures.pale : pictures.palette,
                x, y, z, vx: wayX * 0.2, vz: wayZ * 0.2, weight: 0.5, isFlesh: true, seconds: this.ctx.random.range(...CARCASS_SECONDS), solid,
            }) || solid?.remove();
        }
    }
    private drawVictim(victim: Victim, { dying, dead, palette, pale }: AnimalPictures): void {
        const { batch, ctx: { light, source } } = this;
        const { age, side, isSquid, beat } = victim;
        const { x, z } = place(victim);
        const tint = light.tintAt(x, z);
        const first = side * dying.frames;
        const add = (frame: number, row: number, coverage: number, sway: number, depth: number) => batch.add(dying, first + frame, row,
            x, victim.y + (Math.sin(age * 2 + beat) * 0.6 - depth) * PIXEL_RISE, z, 1, sway, coverage, tint, 6, SpriteFlag.None);
        if (isSquid) {
            // The arms beat, then they sink away to all sides.
            const frame = age < 1.1 ? Math.floor(age * 9) % 3 : Math.min(dying.frames - 1, 2 + Math.floor((age - 1.1) * 1.25));
            const gone = source.settings.gore.value ? 0 : Math.max(0, (age - 2) / (LIMP - 2));
            add(frame, palette, 1 - gone, 0, gone * 4);
            const paleness = Math.min(1, (age - 1.4) / 2.6);
            if (paleness > 0 && !gone) {
                add(frame, pale, paleness, 0, 0);
            }
            return;
        }
        if (age < LASH) {
            add(Math.floor(age * 11) % 2, palette, 1, Math.sin(age * 31 + beat) * 0.22, 0);
        }
        else if (age < ROLLED) {
            add(1 + Math.min(2, Math.floor(((age - LASH) / (ROLLED - LASH)) * 3)), palette, 1, 0, 0);
        }
        else if (age < DOWN) {
            const depth = (age - ROLLED) / (DOWN - ROLLED);
            add(3, palette, 1 - depth, 0, depth * 5);
        }
        else if (age > UP) {
            const rise = Math.min(1, (age - UP) / (AFLOAT - UP));
            batch.add(dead, side, palette, x, victim.y - (1 - rise) * 4 * PIXEL_RISE, z, 1, 0, rise, tint, 6);
        }
    }
    private getPictures(animal: SeaAnimal, isSquid: boolean): AnimalPictures | undefined {
        const { art } = animal;
        return art && art.facings === SIDES && art.walkFrames > 0
            ? this.art.get(this.reader!.readLook(animal as unknown as Soldier), { start: art.startWalkFrame, count: art.walkFrames, isSquid }) : undefined;
    }
    private isAtSea(target: SeaAnimal): boolean {
        const { ground } = this.ctx;
        if (!target.isVehicle() || !target.rules?.organic || !target.rules.naval) {
            return false;
        }
        const { x, y, z } = target.position.worldPosition;
        return ground.isWater(x, z, y);
    }
}
/** What hit it pushes it a little through the water. */
function place({ x, z, wayX, wayZ, age }: Victim): { x: number; z: number } {
    const way = 1 - Math.exp(-age * 0.8);
    return { x: x + wayX * way, z: z + wayZ * way };
}
/** Which of its pictures the match shows for a direction in degrees. */
function getSide(direction: number): number {
    return Math.round((((direction - 45 + 360) % 360) / 360) * SIDES) % SIDES;
}
