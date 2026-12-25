import { ObjectType } from "@/engine/type/ObjectType";
import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import { SoundLoop } from "../SoundLoop";
import type { SoundTools } from "../SoundTools";
import { ramp } from "../WeatherSound";
import { NEAR } from "./hordeLevels";
import { getThroat, type Throat } from "./throats";
/** Seconds between two looks, and how many of them are looked at in one. */
const LOOK = 0.25, PER_LOOK = 48;
/** Pixels outside of the view up to which the murmur of a crowd comes over. */
const FAR = 1500;
/** Voices per second of a very large crowd, and how many make half of a large one. */
const MOST_PER_SECOND = 1.5, CROWD = 9;
/** Groans that are heard at the same time. */
const AT_ONCE: Readonly<Record<QualityTier, number>> = {
    [EffectsQuality.Minimal]: 1, [EffectsQuality.Low]: 2, [EffectsQuality.Medium]: 3, [EffectsQuality.High]: 4, [EffectsQuality.Ultra]: 4,
};
/** Seconds that one of them lasts on average. */
const GROAN = 2.2;
/** Some who may be the next, chosen by chance. */
const CANDIDATES = 8;
/** Those who shake the land and are near. */
const MOST_GIANTS = 6;
/** Seconds from silence to full loudness of the murmur, and in which its side follows. */
const FADE = 5, FOLLOW = 1.5;
/** Pitch of the lowest and of the highest of a kind. */
const LOWEST = 0.9, RANGE = 0.19;
/** Everyone keeps his own voice. */
export const getPitch = ({ id = 0 }: { id?: number }): number => LOWEST + RANGE * (((id * 2654435761) >>> 0) / 4294967296);
/** The dead who are only on their way: who groans is a matter of chance, and all of them together are a murmur behind the hills. */
export class Crowd {
    /** Who shakes the land and is near. */
    readonly giants: any[] = [];
    /** Lists all of them. */
    list: () => readonly any[] = () => [];
    private readonly few: SoundLoop;
    private readonly many: SoundLoop;
    private round: readonly any[] = [];
    private at = 0;
    private look = 0;
    /** Sums of the present round. */
    private near = 0;
    private far = 0;
    private side = 0;
    private weights = 0;
    private readonly found: any[] = [];
    private readonly foundGiants: any[] = [];
    /** Results of the last one: who may groan, how many are near, how many one hears from afar, and where most of them are. */
    private readonly candidates: any[] = [];
    private heard = 0;
    private size = 0;
    private goal = 0;
    private pan = 0;
    private wait = 1;
    private last?: any;
    /** Seconds until each of those who groan now is silent again. */
    private readonly groaning: number[] = [0, 0, 0, 0];
    constructor(private readonly tools: SoundTools) {
        this.few = new SoundLoop("crowdFew", tools);
        this.many = new SoundLoop("crowdMany", tools);
    }
    /** So many are near that no bird sings any more. */
    get isLarge(): boolean {
        return this.heard > 4;
    }
    static listOf(owner: any): readonly any[] {
        return owner?.getOwnedObjectsByType?.(ObjectType.Infantry) ?? [];
    }
    /** @param seconds Match time, @param realSeconds For what is heard from afar */
    update(seconds: number, realSeconds: number): void {
        this.look -= seconds;
        if (this.look <= 0) {
            this.look = LOOK;
            this.count();
        }
        this.groan(seconds);
        this.murmur(realSeconds);
    }
    stop(): void {
        this.few.stop();
        this.many.stop();
    }
    /** A part of them each time: with hundreds of them a round takes a second or two, and nobody hears that. */
    private count(): void {
        const { round, tools: { listener, ctx: { random } } } = this;
        for (const end = Math.min(round.length, this.at + PER_LOOK); this.at < end; this.at++) {
            const unit = round[this.at], throat = getThroat(unit.name);
            if (!throat || !unit.isSpawned) {
                continue;
            }
            const { x, y, z } = unit.position.worldPosition, outside = listener.getOutside(x, y, z);
            if (outside >= FAR || !listener.isRevealed(x, z)) {
                continue;
            }
            const share = 1 - outside / FAR;
            this.far += share;
            this.side += share * listener.getPan(x, z);
            const near = listener.getNearness(x, y, z, NEAR);
            if (near > 0) {
                this.near += near;
                this.pick(unit, near * near * throat.weight, random.next());
                if (throat.stride && this.foundGiants.length < MOST_GIANTS) {
                    this.foundGiants.push(unit);
                }
            }
        }
        if (this.at >= round.length) {
            this.finish();
        }
    }
    /** Chooses some of a list whose length nobody knows yet, the heavier the likelier. */
    private pick(unit: any, weight: number, chance: number): void {
        this.weights += weight;
        if (this.found.length < CANDIDATES) {
            this.found.push(unit);
        }
        else if (chance < CANDIDATES * weight / this.weights) {
            this.found[Math.floor(this.tools.ctx.random.next() * CANDIDATES)] = unit;
        }
    }
    private finish(): void {
        const { found, foundGiants, candidates, giants } = this;
        this.heard = this.near;
        this.size = this.far;
        this.goal = this.far > 0 ? this.side / this.far : this.goal;
        candidates.length = giants.length = 0;
        candidates.push(...found);
        giants.push(...foundGiants);
        found.length = foundGiants.length = 0;
        this.near = this.far = this.side = this.weights = this.at = 0;
        this.round = this.list();
    }
    private groan(seconds: number): void {
        const { groaning, candidates, heard, tools: { ctx: { random, quality }, voices } } = this;
        for (let i = 0; i < groaning.length; i++) {
            groaning[i] -= seconds;
        }
        if (!candidates.length || (this.wait -= seconds * MOST_PER_SECOND * (1 - Math.exp(-heard / CROWD))) > 0) {
            return;
        }
        // Uneven like chance itself, or they would sing in turn.
        this.wait = -Math.log(1 - random.next());
        let free = -1;
        for (let i = AT_ONCE[quality.tier] - 1; i >= 0 && free < 0; i--) {
            free = groaning[i] <= 0 ? i : -1;
        }
        const unit = candidates[Math.floor(random.next() * candidates.length)];
        if (free < 0 || !unit.isSpawned || unit.isDestroyed || unit === this.last && candidates.length > 1) {
            return;
        }
        this.last = unit;
        groaning[free] = GROAN;
        const { groan, height } = getThroat(unit.name) as Throat, { x, y, z } = unit.position.worldPosition;
        voices.play(groan, { x, y: y + height, z }, random.range(0.55, 1.1), { pitch: getPitch(unit) });
    }
    private murmur(seconds: number): void {
        const { size, few, many } = this;
        if (!size && !few.isPlaying && !many.isPlaying) {
            return;
        }
        this.pan += (this.goal * 0.6 - this.pan) * (1 - Math.exp(-seconds / FOLLOW));
        // From high above one hears less of each, but more of them.
        const height = 1 - 0.4 * this.tools.listener.height;
        few.update(seconds, height * ramp(size, 3, 16) * (1 - 0.6 * ramp(size, 50, 140)), FADE, this.pan);
        many.update(seconds, height * ramp(size, 18, 130), FADE, this.pan);
    }
}
