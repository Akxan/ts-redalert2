import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Flow } from "../../terrain/paint/LandAir";
import type { Place } from "../../weather/places";
/** Places left and right of the middle, in shares of the view. */
const ASIDE = 0.55;
/** Weaker winds are the same on both sides. */
const FAINT = 90;
/** How far the wind moves to the side where it is stronger, and never further than this. */
const LEAN = 1.5;
const FARTHEST = 0.45;
/** Seconds in which it follows. */
const FOLLOW = 0.35;
/** Seconds after which a wind is the usual one, and how far a gust stands out in what it carries along. */
const HABIT = 6;
const WAVES = [0.72, 1.35] as const;
/** Head of a person, where the wind over an open meadow is that of the weather. */
const EAR_HEIGHT = 100;
/** Places in the view that take turns, one in each frame, and how far from the middle they are at most, in shares of it. */
const PLACES = 16;
const AROUND = 0.75;
/** Seconds in which the ear walks from the lee into the wind. */
const WALK = 0.6;
const SHARES = [0.25, 1.4] as const;
/** What the wind of the weather is where one looks: which ear hears the gust first, and how much of it gets there at all. */
export class WindSides {
    /** -1 to 1. */
    pan = 0;
    /** How much stronger than usual it blows in the whole view. */
    wave = 1;
    /** How much of the wind there is down there, 1 = as over an open meadow. Less behind cliffs and houses and in a wood, more on a hill and at sea. */
    share = 1;
    /** World units per second that it blew with in the last seconds, gusts and lulls together. */
    usual = 0;
    private turn = 0;
    private readonly place: Place = { x: 0, z: 0 };
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    constructor(private ctx: VfxContext) { }
    /** @param floor Height of the ground in the middle */
    update(seconds: number, floor: number): void {
        const { wind } = this.ctx;
        if (!viewFrame.isSolid || Math.abs(wind.x) + Math.abs(wind.z) < FAINT) {
            this.pan = this.usual = 0;
            this.wave = this.share = 1;
            return;
        }
        const left = this.listenAt(-ASIDE, floor), right = this.listenAt(ASIDE, floor);
        const pan = Math.max(-FARTHEST, Math.min(FARTHEST, ((right - left) / (right + left + 1)) * LEAN));
        const mean = (left + right) / 2;
        this.pan += (pan - this.pan) * (1 - Math.exp(-seconds / FOLLOW));
        this.usual = this.usual ? this.usual + (mean - this.usual) * (1 - Math.exp(-seconds / HABIT)) : mean;
        this.wave = Math.max(WAVES[0], Math.min(WAVES[1], mean / this.usual));
        const share = this.lookAround(floor);
        if (share !== undefined) {
            this.share += (Math.max(SHARES[0], Math.min(SHARES[1], share)) - this.share) * (1 - Math.exp(-seconds / WALK));
        }
    }
    private listenAt(share: number, floor: number): number {
        const { place, ctx: { view, air } } = this;
        viewFrame.toPlace(view.centerX + share * view.halfWidth, view.centerY, place, floor);
        return air.openAt(place.x, place.z);
    }
    /** One place after another. Nothing can be said about a place where a rotor or an explosion blows. */
    private lookAround(floor: number): number | undefined {
        const { place, flow, ctx: { view, air, ground } } = this, turn = (this.turn = (this.turn % PLACES) + 1);
        // The golden ratio spreads them over the view without rows, and seven steps at a time leave no side alone for long.
        const across = 2 * ((turn * 0.618034) % 1) - 1, down = (2 * ((turn * 7) % PLACES) + 1) / PLACES - 1;
        const { x, z } = viewFrame.toPlace(view.centerX + across * AROUND * view.halfWidth, view.centerY + down * AROUND * view.halfHeight, place, floor);
        if (!air.isCalm(x, z)) {
            return undefined;
        }
        air.at(x, ground.mapY(x, z) + EAR_HEIGHT, z, flow);
        return Math.hypot(flow.x, flow.z) / Math.max(1, air.openAt(x, z));
    }
}
