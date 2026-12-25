import type { VehicleArt } from "../art/vehicleArt";
import { Film } from "../../core/OpenWater";
import type { Look } from "../../gore/SoldierArt";
import { Crew } from "../../sea/Crew";
import { Jetsam } from "../../sea/Jetsam";
import { SEEN_MARGIN, type WreckTools } from "../WreckTools";
import { DockWreck } from "./ship/DockWreck";
import type { DrawnShip } from "./ship/HullShape";
import { ShipDeaths } from "./ship/ShipDeaths";
import { getCargo, Vessel, type Blow } from "./ship/vessel";
import { toWorld, type VehicleDeath } from "./VehicleWreck";
/** The game lets a hull go down in this time. */
const SINK_SECONDS = 3;
const OIL_PORTIONS = 6;
const OIL_SECONDS = 1.7;
/** Half the length of a ship without pictures, in pixels. */
const USUAL_REACH = 22;
/** Things and people on board, for each unit of its size. */
const SHIP_LOAD = { things: 14, people: 3, torn: 1.5 };
const AIRCRAFT_LOAD = { things: 4, people: 0.6, torn: 0.6 };
export interface ShipDeath extends VehicleDeath {
    /** Pulled down by something without an explosion. */
    isQuiet?: boolean;
    vessel?: Vessel;
    /** How it was hit, as far as a hull cares. */
    strike?: Blow;
    /** Aircraft on its deck. */
    planes?: number;
    /** What the people on it look like. */
    crew?: Look;
    /** What the match draws for it. */
    drawn?: DrawnShip;
    /** Where the last shot came from. */
    from?: { x: number; z: number };
}
/** Breaks up a ship: pieces splash down, light things float, air and oil keep coming up where it sank. */
export class ShipWreck {
    /** Buildings that stood on the water. */
    readonly docks: DockWreck;
    private jetsam: Jetsam;
    private crew: Crew;
    private deaths: ShipDeaths;
    constructor(private tools: WreckTools) {
        this.jetsam = new Jetsam(tools.ctx);
        this.crew = new Crew(tools.ctx);
        this.deaths = new ShipDeaths(tools, this.jetsam, this.crew);
        this.docks = new DockWreck(this.deaths.yard);
    }
    /** As `prepare`, before there is any ship. */
    rehearse(): void {
        this.deaths.rehearse();
    }
    /** Call it with any ship on the screen until `isReady`. */
    prepare(drawn: DrawnShip | undefined): void {
        this.deaths.prepare(drawn);
    }
    get isReady(): boolean {
        return this.deaths.isReady;
    }
    update(dt: number): void {
        this.deaths.update(dt);
    }
    dispose(): void {
        this.deaths.dispose();
    }
    sink(death: ShipDeath): void {
        const { ctx, art } = this.tools;
        const { x, z, size, look, isQuiet } = death;
        const level = ctx.ground.groundY(x, z);
        if (ctx.view.contains(x, level, z, SEEN_MARGIN) && this.deaths.begin(death)) {
            return;
        }
        if (!isQuiet && death.hasBlast) {
            ctx.signals.blast.emit({ x, y: level + 30, z, power: size, kind: "shell" });
        }
        if (!ctx.view.contains(x, level, z, SEEN_MARGIN)) {
            return;
        }
        const pictures = look && art.getVehicle(look);
        const reach = pictures ? pictures.length / 2 : USUAL_REACH;
        if (!isQuiet) {
            this.throwPieces(death, level, pictures);
            this.spillOil(death, reach);
        }
        this.churn(death, level, reach);
    }
    private throwPieces(death: ShipDeath, level: number, pictures: VehicleArt | undefined): void {
        const { ctx, art } = this.tools;
        const { random, bodies, water } = ctx;
        const { x, z, size, look, crew, vessel } = death;
        const { things, people, torn } = vessel === Vessel.Aircraft ? AIRCRAFT_LOAD : SHIP_LOAD;
        const row = look && art.getRow(look, death.color);
        if (pictures && row !== undefined) {
            pictures.centers.forEach((center, i) => {
                if (ctx.amount(1)) {
                    const offset = toWorld(center, i < pictures.turretChunks ? death.direction : death.turretDirection ?? death.direction);
                    const length = Math.hypot(offset.x, offset.z) || 1;
                    const speed = random.range(45, 185);
                    bodies.spawn(random.chance(0.4) ? pictures.burning : pictures.cold, x + offset.x, level + offset.y + 20, z + offset.z,
                        (offset.x / length) * speed, random.range(220, 500), (offset.z / length) * speed, i, row);
                }
            });
        }
        this.jetsam.scatter(getCargo(vessel), ctx.amount(things * size), x, level + 40, z, 70, 245, 405);
        if (crew) {
            this.crew.throwOut(crew, ctx.amount(people * size), ctx.amount(torn * size), x, level + 40, z, 60, 175, 370);
        }
        if (size > 0.8) {
            water.ignite(x + random.spread(60), z + random.spread(60), 0.8, random.range(9, 15));
        }
    }
    /** Foam along the water line while the hull goes down, bubbles as long as air is left. `reach` in pixels. */
    private churn({ x, z, size, direction, isQuiet }: ShipDeath, y: number, reach: number): void {
        const { ctx, schedule, debris } = this.tools;
        const { random, particles, kit } = ctx;
        const steps = 14;
        for (let i = 0; i < steps; i++) {
            schedule.after((i / steps) * (SINK_SECONDS + 1.6), () => {
                const left = 1 - i / steps;
                for (let n = random.round((reach / USUAL_REACH) * (0.4 + 0.9 * left)); n > 0; n--) {
                    const spot = toWorld([random.spread(reach) * (0.35 + 0.65 * left), random.spread(9), 0], direction);
                    particles.spawn(debris.foam, x + spot.x, y + 2, z + spot.z, 0, 0, 0);
                }
                for (let n = ctx.amount(7 * Math.max(0.4, left)); n > 0; n--) {
                    const spot = toWorld([random.spread(reach), random.spread(12), 0], direction);
                    particles.spawn(debris.bubble, x + spot.x, y + 3, z + spot.z, 0, 0, 0);
                }
            });
        }
        schedule.after(SINK_SECONDS, () => {
            // The last air leaves the hull.
            debris.plunge(x, y, z, 1.4 + size);
            kit.burst(kit.steam, ctx.amount(isQuiet ? 0 : 5 * size), x, y + 8, z, 90, 170);
        });
    }
    /** The bunkers run out for a while after the hull is gone. */
    private spillOil({ x, z, size, direction }: ShipDeath, reach: number): void {
        const { ctx, schedule } = this.tools;
        const { random, water } = ctx;
        for (let i = 0; i < OIL_PORTIONS; i++) {
            schedule.after(0.6 + i * OIL_SECONDS, () => {
                const spot = toWorld([random.spread(reach * 0.8), random.spread(8), 0], direction);
                water.spill(Film.Oil, x + spot.x, z + spot.z, (0.7 * size) / (1 + i * 0.3));
            });
        }
    }
}
