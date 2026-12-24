import type { Jolt } from "../../core/Underfoot";
import type { Footing } from "../Footing";
import type { Mover } from "../Mover";
import type { TrafficKit } from "../TrafficKit";
import { Drive } from "../UnitProfile";
import { Bystanders } from "./Bystanders";
import { FootSplash } from "./FootSplash";
import { GroundReport } from "./GroundReport";
import { HullSplash } from "./HullSplash";
import { SnowThrow } from "./SnowThrow";
/** Pixels around the screen in which water still flies. */
const MARGIN = 60;
const DRIP_SECONDS = 0.07;
/** Everything that units throw up when they go through water, slush, snow and blood, and the messages about it. */
export class Splashes {
    readonly feet: FootSplash;
    private hulls: HullSplash;
    private snow: SnowThrow;
    private bystanders: Bystanders;
    private report: GroundReport;
    constructor(private kit: TrafficKit) {
        const { splash } = kit;
        this.bystanders = new Bystanders(kit, splash);
        this.feet = new FootSplash(kit, splash);
        this.hulls = new HullSplash(kit, splash, this.bystanders);
        this.snow = new SnowThrow(kit, splash);
        this.report = new GroundReport(kit);
    }
    /** Call once per frame, before the units move on. */
    begin(movers: ReadonlyMap<number, Mover>, dt: number): void {
        this.kit.splash.landings.update(dt);
        this.bystanders.update(movers, dt);
        this.report.update(dt);
    }
    update(mover: Mover): void {
        const { x, y, z, unit: { profile: { drive } } } = mover;
        if (!this.kit.ctx.view.contains(x, y, z, MARGIN)) {
            return;
        }
        this.report.roll(mover);
        this.drip(mover);
        if (drive === Drive.Tracks || drive === Drive.Wheels) {
            this.hulls.update(mover);
            this.snow.update(mover);
        }
    }
    /** A foot comes down at (x, z), which `footing` has just read. */
    step(mover: Mover, footing: Footing, side: number, x: number, z: number, dirX: number, dirZ: number): void {
        this.report.step(mover, footing, x, z);
        this.feet.fall(mover, footing, side, x, z, dirX, dirZ);
    }
    /** Something wet flies from (x, z) in this direction and may hit a unit there. */
    spatter(mover: Mover, x: number, z: number, outX: number, outZ: number, force: number, palette: number): void {
        this.bystanders.reach(mover, x, z, outX, outZ, force, palette);
    }
    /** Tells the others about a moment on rough ground at (x, z), which `footing` has just read. */
    jolt(mover: Mover, footing: Footing, x: number, z: number, what: Jolt["what"], force: number): void {
        this.report.jolt(mover, footing, x, z, what, force);
    }
    /** What is wet loses drops from the edge of its hull or its clothes, wherever it stands. */
    private drip(mover: Mover): void {
        const { kit } = this;
        const { random } = kit.ctx;
        const { clock, dirX, dirZ, unit: { profile } } = mover;
        if (mover.dripping <= 0) {
            return;
        }
        mover.dripping -= clock.length;
        for (let mark = clock.first(DRIP_SECONDS); mark <= clock.last(DRIP_SECONDS); mark++) {
            if (random.chance(Math.min(1, mover.dripping)) && kit.amount(0.7)) {
                const along = random.spread(profile.front) * 0.8;
                const across = random.sign() * profile.side * 0.85;
                const x = mover.x + dirX * along - dirZ * across;
                const z = mover.z + dirZ * along + dirX * across;
                const y = kit.footing.read(x, mover.y, z).y + Math.min(45, profile.top * 0.35) * random.range(0.4, 1);
                kit.splash.drip(x, y, z, mover.vx * 0.4, mover.vz * 0.4, mover.dripRow);
            }
        }
    }
}
