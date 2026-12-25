import { clearAway, putUp } from "@/engine/view3d/garrison/furniture";
import type { HousePlan } from "@/engine/view3d/garrison/plan";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { SmallFabric } from "../wreck/death/fabric";
import { approach, smooth, type GarrisonContext, type Point } from "./tools";
import type { Spot, WindowFx } from "./WindowFx";
/** Seconds from the broken pane to the first sandbag, for the bags, until the plank and for that. */
const BAGS_AFTER = 0.45;
const BAGS = 0.8;
const PLANKS_AFTER = 0.9;
const PLANKS = 0.35;
/** World units from which both are pushed to the sill, out of the dark. */
const FROM_INSIDE = 24;
/** Seconds until somebody has taken it all away again. */
const CLEARING = 1.6;
/** Seconds in which blood runs down the wall, and in which a fire blackens it. */
const RUNNING = 5;
const SOOTING = 14;
/** World units around a hit in which a window suffers. */
const NEAR_WINDOW = 62;
interface WindowState {
    /** The pane is gone. */
    isBroken: boolean;
    /** Has somebody begun to furnish it? */
    isHeld: boolean;
    /** Seconds since then. */
    age: number;
    bags: number;
    planks: number;
    soot: number;
    blood: number;
    /** How much of that there will be. */
    bloodGoal: number;
    burns: boolean;
    /** Seconds until its light flickers again. */
    flicker: number;
}
/** The windows of one house: broken panes, sandbags, planks, fire and what it leaves. */
export class Windows {
    /** Counts up whenever a pane breaks. */
    version = 0;
    private readonly states: WindowState[];
    private kit?: Figure;
    private isStale = false;
    private readonly spot = { x: 0, y: 0, z: 0, nx: 0, nz: 0, width: 0, height: 0 };
    /** Doors whose hall one sees. */
    private readonly halls: boolean[];
    constructor(private readonly ctx: GarrisonContext, private readonly fx: WindowFx, readonly plan: HousePlan, private readonly fabric: SmallFabric) {
        this.states = plan.windows.map(() => ({ isBroken: false, isHeld: false, age: 0, bags: 0, planks: 0, soot: 0, blood: 0, bloodGoal: 0, burns: false, flicker: 0 }));
        this.halls = plan.furniture.halls.map(() => false);
    }
    get isTouched(): boolean {
        return this.states.some(({ isBroken, isHeld }) => isBroken || isHeld);
    }
    /** Are bags and planks in any of them, or on their way? */
    get isHeld(): boolean {
        return this.states.some(({ isHeld }) => isHeld);
    }
    isBroken(window: number): boolean {
        return this.states[window].isBroken;
    }
    burns(window: number): boolean {
        return this.states[window].burns;
    }
    /** Somebody takes a window over. @param isDone It has been held for long already */
    hold(window: number, house: Readonly<Point>, isDone = false): void {
        const state = this.states[window];
        if (!state.isHeld) {
            state.isHeld = true;
            state.age = 0;
            this.smash(window, house, 0.25, isDone);
        }
        if (isDone) {
            state.age = BAGS_AFTER + PLANKS_AFTER + PLANKS + 1;
            state.bags = state.planks = 1;
            this.isStale = true;
        }
    }
    /** Nobody needs it any more. */
    abandon(): void {
        for (const state of this.states) {
            state.isHeld = false;
        }
    }
    /** @param push 0..1 @param isSilent Nobody has seen it */
    smash(window: number, house: Readonly<Point>, push: number, isSilent = false): void {
        const state = this.states[window];
        if (!state.isBroken) {
            state.isBroken = true;
            this.isStale = true;
            this.version++;
            if (!isSilent && this.plan.panes[window] >= 0) {
                this.fx.shatter(this.locate(window, house), push);
            }
        }
    }
    /** @returns Number of the window that a place in the world belongs to, or -1 */
    find({ x, y, z }: Readonly<Point>, house: Readonly<Point>, reach = NEAR_WINDOW): number {
        let best = reach, found = -1;
        this.plan.windows.forEach((window, i) => {
            const dx = x - house.x - window.x, dz = z - house.z - window.z, out = dx * window.nx + dz * window.nz;
            // Beyond its own edges it counts, and only from outside.
            const along = Math.max(0, Math.abs(dx * window.nz - dz * window.nx) - window.width / 2), up = Math.max(0, Math.abs(y - house.y - window.y) - window.height / 2);
            const way = Math.hypot(along, up, out * 0.6);
            if (out > -30 && way < best) {
                best = way;
                found = i;
            }
        });
        return found;
    }
    /** Something hits the wall there. */
    hit(window: number, house: Readonly<Point>, force: number): void {
        this.fx.crumble(this.locate(window, house), this.fabric, force);
        if (force > 0.12) {
            this.smash(window, house, force);
        }
    }
    /** The house is as good as new. */
    mend(): void {
        for (const state of this.states) {
            Object.assign(state, { isBroken: false, isHeld: false, bags: 0, planks: 0, soot: 0, blood: 0, bloodGoal: 0, burns: false });
        }
        this.isStale = true;
        this.version++;
    }
    /** Somebody behind it was hit. */
    stain(window: number, house: Readonly<Point>, force: number): void {
        this.fx.bleed(this.locate(window, house), force);
        if (this.ctx.source.settings.gore.value) {
            const state = this.states[window];
            state.bloodGoal = Math.min(1, state.bloodGoal + 0.35 + 0.5 * force);
        }
    }
    ignite(window: number, house: Readonly<Point>, isOn: boolean, isOld: boolean): void {
        const state = this.states[window];
        if (state.burns !== isOn) {
            state.burns = isOn;
            state.soot = isOn && isOld ? 1 : state.soot;
            this.isStale = true;
            if (isOn) {
                this.smash(window, house, 0.8, isOld);
            }
        }
    }
    /** One sees into the house through a door. */
    showHall(door: number, isShown: boolean): void {
        if (door < this.halls.length && this.halls[door] !== isShown) {
            this.halls[door] = isShown;
            this.isStale = true;
        }
    }
    /** @returns Whether something still moves */
    update(dt: number, house: Readonly<Point>, team: number, color: number): boolean {
        const { states, fx } = this, isGory = this.ctx.source.settings.gore.value;
        let isBusy = false;
        states.forEach((state, i) => {
            const { isHeld, bags, planks, soot, blood, burns } = state;
            state.age += dt;
            const bagsGoal = isHeld && !burns && state.age > BAGS_AFTER ? 1 : 0, planksGoal = isHeld && !burns && state.age > BAGS_AFTER + PLANKS_AFTER ? 1 : 0;
            state.bags = approach(bags, bagsGoal, dt / (bagsGoal ? BAGS : CLEARING));
            state.planks = approach(planks, planksGoal, dt / (planksGoal ? PLANKS : CLEARING));
            state.soot = burns ? approach(soot, 1, dt / SOOTING) : soot;
            state.blood = isGory ? approach(blood, state.bloodGoal, dt / RUNNING) : 0;
            if (!isGory) {
                state.bloodGoal = 0;
            }
            const hasMoved = state.bags !== bags || state.planks !== planks || state.soot !== soot || state.blood !== blood;
            this.isStale ||= hasMoved;
            isBusy ||= hasMoved || burns || isHeld && state.age < BAGS_AFTER + PLANKS_AFTER + PLANKS;
            if ((state.bags >= 1 && bags < 1 || state.planks >= 1 && planks < 1 && this.plan.furniture.windows[i].planks >= 0)) {
                fx.settle(this.locate(i, house), state.planks >= 1);
            }
            if (burns && dt > 0) {
                const spot = this.locate(i, house);
                fx.burn(spot, dt, 7);
                state.flicker -= dt;
                if (state.flicker <= 0) {
                    state.flicker = this.ctx.random.range(0.09, 0.2);
                    fx.light(spot, 150, "fire", state.flicker + 0.12, 0.7);
                }
            }
        });
        this.show(house, team, color);
        return isBusy;
    }
    /** Colours of the owner. */
    hang(isSoviet: boolean, share: number): void {
        const { furniture: { banners, model } } = this.plan;
        this.banner = { isSoviet, share };
        if (banners.length && model) {
            this.isStale = true;
        }
    }
    private banner = { isSoviet: false, share: 0 };
    get bannerShare(): number {
        return this.banner.share;
    }
    /** @param window Its number @returns The same object every time */
    locate(window: number, house: Readonly<Point>): Spot {
        const { spot, plan } = this, { x, y, z, nx, nz, width, height, depth } = plan.windows[window];
        spot.x = house.x + x + nx * depth;
        spot.y = house.y + y;
        spot.z = house.z + z + nz * depth;
        spot.nx = nx;
        spot.nz = nz;
        spot.width = width;
        spot.height = height;
        return spot;
    }
    remove(version: number): void {
        if (this.kit) {
            this.ctx.models.remove(this.kit, version);
            this.kit = undefined;
        }
    }
    setVisible(isVisible: boolean): void {
        if (this.kit) {
            this.kit.isVisible = isVisible;
        }
    }
    private show(house: Readonly<Point>, team: number, color: number): void {
        const { plan: { furniture: { model, windows, halls, banners } }, states } = this;
        if (!this.kit) {
            if (!this.isStale || !model.def.parts.length) {
                return;
            }
            this.kit = this.ctx.models.show(model, color);
            if (!this.kit) {
                return;
            }
            this.kit.snow = 0;
        }
        const { kit } = this;
        kit.place.set(house.x, house.y, house.z);
        kit.team = team;
        if (!this.isStale) {
            return;
        }
        this.isStale = false;
        const { pose } = kit;
        clearAway(pose);
        halls.forEach((part, door) => part >= 0 && this.halls[door] && putUp(pose, model, part));
        windows.forEach(({ open, bags, planks, soot, blood, glow }, i) => {
            const state = states[i], { nx, nz } = this.plan.windows[i];
            if (state.isBroken && open >= 0) {
                putUp(pose, model, open);
            }
            if (bags >= 0 && state.bags > 0) {
                const back = (1 - smooth(state.bags)) * -FROM_INSIDE;
                putUp(pose, model, bags, nx * back, 0, nz * back);
            }
            if (planks >= 0 && state.planks > 0) {
                const back = (1 - smooth(state.planks)) * -FROM_INSIDE;
                putUp(pose, model, planks, nx * back, 0, nz * back);
            }
            if (soot >= 0 && state.soot > 0) {
                putUp(pose, model, soot, 0, 0, 0, 0.25 + 0.75 * state.soot);
            }
            if (blood >= 0 && state.blood > 0) {
                putUp(pose, model, blood, 0, 0, 0, Math.max(0.12, state.blood));
            }
            if (glow >= 0 && state.burns) {
                putUp(pose, model, glow);
            }
        });
        const { isSoviet, share } = this.banner;
        for (const { allied, soviet } of share > 0 ? banners : []) {
            putUp(pose, model, isSoviet ? soviet : allied, 0, 0, 0, Math.max(0.05, smooth(share)));
        }
        pose.needsUpload = true;
    }
}
