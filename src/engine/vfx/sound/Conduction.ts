import type { ConductionEvent } from "@/game/event/ConductionEvent";
import { EventType } from "@/game/event/EventType";
import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import type { VfxWorld } from "../core/VfxContext";
import type { Place } from "../core/VfxSignals";
import { writeScore, type Cue, type Detail } from "./conductionScore";
import { SINGLE_SPECS, type SingleName } from "./levels";
import { Listener } from "./Listener";
import type { SoundTools } from "./SoundTools";
/** Seconds ahead in which a sound is handed over, so that it starts exactly when the current arrives and not with the next frame. */
const AHEAD = 0.12;
/**
 * Within these seconds of the match only one current is heard in full, others up to this number without their tail, and of the rest
 * there is only the blow. Many coils would be one noise otherwise.
 */
const MOST_RUNNING = 2;
const CROWD_SECONDS = 0.7;
const MOST_CUES = 60;
/** How much louder several sounds of a kind in the same moment are than one of them: ten bolts at once by 4 dB. */
const TOGETHER = 0.2;
/** Seconds of the match from one stroke of lightning that throws up the lake to the next one. */
const GRAND_PAUSE = 0.8;
/** Pixels around the view from which on nothing of a current can be heard. */
const REACH = 600;
const ONLY_BLOW: Detail = { runs: 0, ends: 0, victims: 0, hasTail: false };
const DETAILS: Readonly<Record<QualityTier, Detail>> = {
    [EffectsQuality.Minimal]: { runs: 1, ends: 0, victims: 0, hasTail: false },
    [EffectsQuality.Low]: { runs: 1, ends: 1, victims: 1, hasTail: false },
    [EffectsQuality.Medium]: { runs: 2, ends: 1, victims: 1, hasTail: true },
    [EffectsQuality.High]: { runs: 2, ends: 2, victims: 2, hasTail: true },
    [EffectsQuality.Ultra]: { runs: 2, ends: 3, victims: 3, hasTail: true },
};
/** Seconds between two looks for electric weapons, and so much of the view has to be water. */
const LOOK = 2;
const SHORE = 0.03;
/** Wetness from which on there are puddles. */
const PUDDLES = 0.35;
const DEEP: readonly SingleName[] = ["voltPlunge", "voltDip", "voltRun", "voltDash"];
const DEEP_TAIL: readonly SingleName[] = ["voltHum", "voltSteam", "voltTick", "voltDrip", "voltHull"];
const WET: readonly SingleName[] = ["voltSnap", "voltHop", "voltCoil"];
const WET_TAIL: readonly SingleName[] = ["voltSizzle", "voltPatter", "voltTick", "voltHull"];
/** What one hears of electric current that runs through water or over wet ground, and of charged coils in the rain. */
export class Conduction {
    /** `at` counts from the start of the match. */
    private cues: Cue[] = [];
    /** Seconds of the match. */
    private clock = 0;
    /** When the last currents came that one could hear running. */
    private running: number[] = [];
    private lastGrand = -Infinity;
    private world?: VfxWorld;
    /** Also hears what lies under the shroud, for the little that the player knows of it. */
    private everywhere: Listener;
    private pause = LOOK;
    private prepared = new Set<SingleName>();
    constructor(private tools: SoundTools) {
        this.everywhere = new Listener(tools.ctx.view);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        world.on(EventType.Conduction, (event: ConductionEvent) => this.add(event));
        world.on(EventType.LightningStormManifest, () => this.prepare(["voltStroke", ...DEEP, ...WET]));
    }
    /** A shot has gone into water. Without audio nothing may pile up and come out at once when it starts. */
    add(event: ConductionEvent): void {
        const { desk, ctx } = this.tools;
        const { position: { x, y, z }, power, path } = event;
        // A gun that hits itself sends places that are no numbers.
        if (!desk.context || !path.length || !Number.isFinite(x + y + z + power) || !this.everywhere.getNearness(x, y, z, REACH)) {
            return;
        }
        this.running = this.running.filter((moment) => this.clock - moment < CROWD_SECONDS);
        const { length } = this.running, usual = DETAILS[ctx.quality.tier];
        const detail = !length ? usual : length < MOST_RUNNING ? { ...usual, hasTail: false } : ONLY_BLOW;
        if (length < MOST_RUNNING) {
            this.running.push(this.clock);
        }
        const isGrand = !event.source && this.clock - this.lastGrand > GRAND_PAUSE;
        if (isGrand) {
            this.lastGrand = this.clock;
        }
        const player = this.world?.localPlayer;
        for (const cue of writeScore(event, { ...detail, isGrand }, ctx.random, (object) => !!player && object?.owner === player)) {
            if (this.cues.length < MOST_CUES) {
                this.cues.push({ ...cue, at: this.clock + cue.at });
            }
        }
    }
    /** A coil at rest spits a spark. */
    sputter({ x, y, z, size }: Place & { size: number }): void {
        this.tools.voices.play("voltCoil", { x, y, z }, Math.min(1.2, 0.4 + 0.6 * size), { pitch: 1.12 - 0.12 * Math.min(1, size) });
    }
    /** @param seconds Match time, more than 0 */
    update(seconds: number, realSeconds: number): void {
        this.clock += seconds;
        this.look(realSeconds);
        if (!this.cues.length) {
            return;
        }
        // Of each kind only one can start with a frame: the loudest. The others follow as long as they are not due yet.
        const next = new Map<SingleName, Cue>(), due = new Map<SingleName, number>();
        for (const cue of this.cues) {
            if (cue.at < this.clock + AHEAD && cue.loudness > (next.get(cue.name)?.loudness ?? 0)) {
                next.set(cue.name, cue);
            }
            if (cue.at <= this.clock) {
                due.set(cue.name, (due.get(cue.name) ?? 0) + 1);
            }
        }
        const pace = realSeconds / seconds;
        for (const cue of next.values()) {
            // It stands for all that would have started together with it.
            this.play({ ...cue, loudness: cue.loudness * Math.pow(due.get(cue.name) ?? 1, TOGETHER) }, Math.max(0, cue.at - this.clock) * pace, pace);
        }
        this.cues = this.cues.filter((cue) => cue.at > this.clock && next.get(cue.name) !== cue);
    }
    /** Forgets what has not been heard yet. */
    clear(): void {
        this.cues = [];
    }
    private play({ name, x, y, z, loudness, to, seconds = 0, isKnown }: Cue, delay: number, pace: number): void {
        const { voices, listener } = this.tools;
        const options = { delay, panTo: to && listener.getPan(to.x, to.z), panSeconds: seconds * pace };
        if (isKnown && !listener.isRevealed(x, z)) {
            voices.request(name, loudness * this.everywhere.getNearness(x, y, z, SINGLE_SPECS[name].reach), listener.getPan(x, z), options);
            return;
        }
        voices.play(name, { x, y, z }, loudness, options);
    }
    /** Loads the recordings as soon as somebody in the view could make them needed, or the first shot would be silent. */
    private look(seconds: number): void {
        const { world, tools: { surroundings, ctx: { weather, quality } } } = this;
        if (!world || (this.pause -= seconds) > 0) {
            return;
        }
        this.pause = LOOK;
        const { vehicles, infantry, buildings } = world.scan;
        if (![vehicles, infantry, buildings].some((objects) => objects.some(isElectric))) {
            return;
        }
        const { hasTail } = DETAILS[quality.tier];
        if (surroundings.water > SHORE) {
            this.prepare(hasTail ? [...DEEP, ...DEEP_TAIL] : DEEP);
        }
        if (weather.wetness > PUDDLES || weather.rain > 0) {
            this.prepare(hasTail ? [...WET, ...WET_TAIL] : WET);
        }
    }
    /** Only once: a device with little room would else load and forget them again and again. */
    private prepare(names: readonly SingleName[]): void {
        const { voices, desk } = this.tools;
        if (!desk.context) {
            return;
        }
        for (const name of names) {
            if (!this.prepared.has(name)) {
                this.prepared.add(name);
                voices.prepare(name);
            }
        }
    }
}
function isElectric(object: any): boolean {
    return !!object.armedTrait?.getWeapons().some(({ rules }: any) => rules.isElectricBolt);
}
