import { EventType } from "@/game/event/EventType";
import { HordeNews, type HordeEvent } from "@/game/event/HordeEvent";
import { HordeSignal, type HordeSignalEvent } from "@/game/horde/hordeSignals";
import { BOSS } from "@/game/horde/kinds";
import type { VfxWorld } from "../../core/VfxContext";
import type { SingleName } from "../levels";
import { SINGLES, type Take } from "../library";
import type { SoundTools } from "../SoundTools";
import type { VoiceOptions } from "../VoicePool";
import { Crowd, getPitch } from "./Crowd";
import { Ground } from "./Ground";
import { getThroat, NEEDED } from "./throats";
const TILE = 256, TICKS_PER_SECOND = 15;
/** World units above the ground of a mouth, and of the middle of whoever is hit. */
const MOUTH = 88, MIDDLE = 50;
/** Seconds between two steps of somebody who storms ahead, as in the picture. */
const STRIDE = 0.34;
/** Things that will be heard in a moment. More at once than that nobody can tell apart. */
const MOST_LATER = 24;
/** Seconds that a place is kept where somebody has slumped and will get up again. */
const BED = 2;
/** Share of the bites with which a voice goes. */
const SNARLS = 0.45;
/** Weapons with which they bite and scratch. */
const TEETH: ReadonlySet<string> = new Set(["ZBite", "ZFang"]);
/** What is heard instead of the sound that the game has for the same signal. */
const OWN: Partial<Record<HordeSignal, SingleName>> = {
    [HordeSignal.Scent]: "barkHound",
    [HordeSignal.Spit]: "spitOut",
    [HordeSignal.Burst]: "burstBody",
    [HordeSignal.Charge]: "bellowBrute",
    [HordeSignal.Roar]: "roarBoss",
    [HordeSignal.Call]: "callBoss",
};
interface Place {
    x: number;
    y: number;
    z: number;
}
interface Later extends Place {
    readonly name: SingleName;
    readonly loudness: number;
    readonly pitch?: number;
    left: number;
}
interface Run {
    readonly unit: any;
    left: number;
    next: number;
}
/** What is heard of the dead who walk again: throats, teeth, acid, fists and graves. Silent and without any work in every other match. */
export class HordeSound {
    private readonly crowd: Crowd;
    private readonly acid: Ground;
    private readonly gas: Ground;
    private later: Later[] = [];
    private readonly runs = new Map<object, Run>();
    private readonly beds: { readonly x: number; readonly z: number; left: number }[] = [];
    /** Seconds until the next step of each of the giants that walk near. */
    private readonly steps = new WeakMap<object, number>();
    private startling = false;
    private isOn = false;
    /** Whether anybody can hear the match at the moment. Otherwise nothing may pile up. */
    private canHear: () => boolean = () => false;
    constructor(private readonly tools: SoundTools) {
        this.crowd = new Crowd(tools);
        this.acid = new Ground("acidPool", tools);
        this.gas = new Ground("gasHiss", tools);
    }
    /** Animals fall silent. */
    get isStartling(): boolean {
        const { startling } = this;
        this.startling = false;
        return startling || this.crowd.isLarge;
    }
    connect(world: VfxWorld): void {
        const horde = world.game?.hordeTrait;
        if (!horde) {
            return;
        }
        this.isOn = true;
        this.canHear = () => !!this.tools.desk.context;
        this.crowd.list = () => Crowd.listOf(horde.owner);
        world.on(EventType.Horde, (event: HordeEvent) => this.canHear() && this.hearNews(event));
        world.on(EventType.HordeSignal, (event: HordeSignalEvent) => this.canHear() && this.hearSignal(event));
        world.on(EventType.InflictDamage, ({ target, attacker }: any) => {
            // Gas and acid hurt in their name, too.
            if (attacker?.obj && TEETH.has(attacker.weapon?.rules.name) && this.canHear()) {
                this.bite(attacker.obj, target);
            }
        });
        const { worldSound } = world;
        if (worldSound) {
            worldSound.hasOwnHordeSound = (signal: HordeSignal): boolean => this.has(OWN[signal]);
            world.onDispose(() => worldSound.hasOwnHordeSound = undefined);
        }
    }
    /** @param seconds Match time */
    update(seconds: number, realSeconds: number): void {
        if (!this.isOn) {
            return;
        }
        this.crowd.update(seconds, realSeconds);
        this.acid.update(seconds);
        this.gas.update(seconds);
        this.walk(seconds);
        for (let i = this.later.length - 1; i >= 0; i--) {
            const sound = this.later[i];
            if ((sound.left -= seconds) <= 0) {
                this.later.splice(i, 1);
                this.play(sound.name, sound, sound.loudness, { pitch: sound.pitch });
            }
        }
        for (let i = this.beds.length - 1; i >= 0; i--) {
            if ((this.beds[i].left -= seconds) <= 0) {
                this.beds.splice(i, 1);
            }
        }
    }
    /** Forgets what would come all at once after the tab was in the background. */
    clear(): void {
        this.later.length = 0;
        this.runs.clear();
    }
    stop(): void {
        this.crowd.stop();
        this.acid.stop();
        this.gas.stop();
    }
    /** As long as its recording cannot be loaded, the sound of the game has to do. */
    private has(name: SingleName | undefined): boolean {
        return !!name && this.canHear() && (SINGLES[name] as readonly Take[]).some(([file]) => !this.tools.bank.isLost(file));
    }
    private hearNews({ news, unit, kinds, isBitten }: HordeEvent): void {
        const { voices, ctx: { random } } = this.tools;
        if (news === HordeNews.Coming || news === HordeNews.Begun) {
            // There is time to load what the wave will need.
            (kinds.length ? kinds : ["ZWALK" as const]).forEach((kind) => NEEDED[kind]?.forEach((name) => voices.prepare(name)));
        }
        if (news !== HordeNews.Risen || !unit) {
            return;
        }
        const mouth = locate(unit, MOUTH);
        if (!mouth) {
            return;
        }
        const { x, z } = mouth, bed = this.beds.findIndex((place) => Math.hypot(place.x - x, place.z - z) < TILE), pitch = getPitch(unit);
        if (isBitten || bed >= 0) {
            bed >= 0 && this.beds.splice(bed, 1);
            this.play("gaspRise", mouth, 1, { pitch });
            return;
        }
        // It takes him some seconds to climb out: the ground breaks open, gives way once more, and then he draws breath.
        this.play("graveOpen", mouth, random.range(0.8, 1.1));
        this.delay("graveOpen", mouth, random.range(1.6, 2.6), random.range(0.4, 0.65));
        if (random.chance(0.4)) {
            this.delay("gaspRise", mouth, random.range(2.4, 4), 0.9, pitch);
        }
    }
    private hearSignal({ signal, unit, tile, more }: HordeSignalEvent): void {
        const { target, to, tiles, radius = 1, ticks = 0, strength = 1 } = more, { ctx: { ground, random } } = this.tools, seconds = ticks / TICKS_PER_SECOND;
        const middle = (cell: { rx: number; ry: number }): Place => {
            const x = (cell.rx + 0.5) * TILE, z = (cell.ry + 0.5) * TILE;
            return { x, y: ground.mapY(x, z), z };
        };
        const here = middle(tile), mouth = locate(unit, MOUTH) ?? here, there = locate(target, MIDDLE) ?? here, pitch = unit ? getPitch(unit) : 1;
        switch (signal) {
            case HordeSignal.VestHit:
                this.play("vestClank", mouth, 0.7 + 0.35 * random.next(), { pitch: 1.06 - 0.12 * strength });
                break;
            case HordeSignal.VestBroken:
                this.play("vestBreak", mouth);
                this.delay("snarlMan", mouth, 0.1, 0.6, pitch);
                break;
            case HordeSignal.Leap:
                this.play("leapRunner", mouth, 1, { pitch });
                to && this.delay("landRunner", middle(to), seconds, 1, pitch);
                break;
            case HordeSignal.Scent:
                this.play("barkHound", mouth, 1, { pitch });
                break;
            case HordeSignal.Spit: {
                const { listener } = this.tools;
                this.play("spitOut", mouth, 1, { pitch });
                this.play("spitFly", mouth, 1, { delay: 0.12, panTo: listener.getPan(there.x, there.z) });
                this.delay("acidHit", there, Math.max(0.15, seconds), random.range(0.85, 1.1));
                break;
            }
            case HordeSignal.Puddle:
                this.acid.add(here.x, here.y, here.z, radius, seconds);
                break;
            case HordeSignal.Corrode:
                this.play("acidMetal", there, random.range(0.7, 1.1));
                break;
            case HordeSignal.Burst:
                this.play("burstBody", mouth);
                this.startling = true;
                break;
            case HordeSignal.Gas:
                this.gas.add(here.x, here.y, here.z, radius, seconds);
                break;
            case HordeSignal.Charge:
                this.play("bellowBrute", mouth, 1, { pitch: unit?.name === BOSS ? 0.8 : pitch });
                unit && this.runs.set(unit, { unit, left: seconds, next: 0 });
                break;
            case HordeSignal.Smash:
                this.play("smashGround", there, (unit?.name === BOSS ? 0.95 : 0.6) + 0.35 * strength, { pitch: unit?.name === BOSS ? 0.88 : 1 });
                break;
            case HordeSignal.Throw:
                this.play("heaveThrow", mouth, 1, { panTo: to && this.tools.listener.getPan(middle(to).x, middle(to).z), pitch: unit?.name === BOSS ? 0.85 : 1 });
                break;
            case HordeSignal.Land:
                this.play("heaveLand", there);
                break;
            case HordeSignal.Roar:
                this.play("roarBoss", mouth);
                this.startling = true;
                break;
            case HordeSignal.Call:
                this.play("callBoss", mouth);
                tiles?.slice(0, 4).forEach((cell, i) => this.delay("graveOpen", middle(cell), 0.5 + 0.4 * i + 0.3 * random.next(), 0.8));
                break;
            case HordeSignal.Slump:
                this.play("sighSlump", mouth, 1, { pitch });
                this.beds.length < MOST_LATER && this.beds.push({ x: mouth.x, z: mouth.z, left: seconds + BED });
                break;
            case HordeSignal.Infected:
                this.play("chokeInfected", there, 1, { pitch: target ? getPitch(target) : 1 });
                break;
        }
    }
    /** Teeth in somebody, or fists and nails on what he has shut himself up in. */
    private bite(unit: any, target: any): void {
        const throat = getThroat(unit.name);
        const at = locate(target, MIDDLE), { random } = this.tools.ctx;
        if (!throat || !at) {
            return;
        }
        if (target.isInfantry?.()) {
            this.play("biteFlesh", at, random.range(0.7, 1.1));
        }
        else {
            this.play("clawMetal", at, random.range(0.6, 1.1));
        }
        if (throat.snarl && random.chance(SNARLS)) {
            this.play(throat.snarl, locate(unit, throat.height), random.range(0.7, 1.1), { pitch: getPitch(unit) });
        }
    }
    /** The land under those who are as heavy as a car. */
    private walk(seconds: number): void {
        for (const run of this.runs.values()) {
            const { unit } = run;
            run.left -= seconds;
            run.next -= seconds;
            if (run.left <= 0 || unit.isDestroyed || !unit.isSpawned) {
                this.runs.delete(unit);
            }
            else if (run.next <= 0 && unit.isMoving) {
                run.next = STRIDE;
                this.play("stepBrute", locate(unit, 0), 1.1);
            }
        }
        for (const unit of this.crowd.giants) {
            const stride = getThroat(unit.name)?.stride;
            if (!stride || !unit.isMoving || !unit.isSpawned || unit.isDestroyed || this.runs.has(unit)) {
                continue;
            }
            const left = (this.steps.get(unit) ?? stride * this.tools.ctx.random.next()) - seconds;
            this.steps.set(unit, left <= 0 ? stride : left);
            if (left <= 0) {
                this.play("stepBrute", locate(unit, 0), unit.name === BOSS ? 1 : 0.55, { pitch: unit.name === BOSS ? 0.82 : 1.05 });
            }
        }
    }
    private delay(name: SingleName, place: Place, left: number, loudness = 1, pitch?: number): void {
        if (this.later.length < MOST_LATER) {
            this.later.push({ ...place, name, left, loudness, pitch });
        }
    }
    private play(name: SingleName, place: Place | undefined, loudness = 1, options?: VoiceOptions): void {
        // The browser refuses a place that is no number, and nothing of this is worth a match.
        if (place && Number.isFinite(place.x + place.y + place.z)) {
            this.tools.voices.play(name, place, loudness, options);
        }
    }
}
/** A place above the feet of somebody. Undefined if nobody knows where he is. */
function locate(unit: any, height: number): Place | undefined {
    const at = unit?.position?.worldPosition;
    return at && { x: at.x, y: at.y + height, z: at.z };
}
