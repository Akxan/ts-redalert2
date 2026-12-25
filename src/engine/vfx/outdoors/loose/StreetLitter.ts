import { AirKind, type Flow } from "../../air/AirField";
import { Surface } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { Flyers, LooseKind } from "./Flyers";
import type { LooseName } from "./looseKinds";
/** Places that are looked at per second, by quality level from Minimal to Ultra. */
const LOOKS = [0, 0, 60, 130, 220, 320];
/** Share of the tiles of a street where something lies, how much of it, and seconds until there is something again. */
const FOUND = 0.42;
const PIECES = [1, 3] as const;
const EMPTY_SECONDS = [70, 160] as const;
/** World units per second that lift paper off the ground. */
const LIFTING = 290;
/** Seconds that an edge flutters before it goes, in air that is only just fast enough. */
const HESITATING = 0.5;
/** In a storm `WindLitter` fills the streets, and wet paper sticks to the ground. */
const STORMY = 0.35;
const SOAKED = 0.5;
/** Share of the room for flying things that it leaves to others. */
const ROOM = 0.6;
const TILE = 256;
const spot: Point = { x: 0, y: 0, z: 0 };
const flow: Flow = { x: 0, y: 0, z: 0 };
/**
 * Papers, rags and small rubbish in gutters and yards that nobody notices, until a rotor, a low jet or the front of an explosion
 * lifts them. Each place gives away what it has, then it is empty for a while.
 */
export class StreetLitter {
    /** By tile: when something lies there again. */
    private readonly emptied = new Map<number, number>();
    private time = 0;
    private looks = 0;
    constructor(private readonly ctx: VfxContext, private readonly flyers: Flyers, private readonly kinds: Readonly<Record<LooseName, LooseKind>>) { }
    update(dt: number): void {
        const { ctx: { air, weather, quality } } = this;
        this.time += dt;
        if (!(air.hasWash || air.isShaken || air.countOf(AirKind.Jet) || air.countOf(AirKind.Wake) || air.countOf(AirKind.Whirl)) || weather.gale > STORMY || weather.wetness > SOAKED || weather.snow > 0.3) {
            this.looks = 0;
            return;
        }
        this.looks = Math.min(LOOKS[quality.tier] * 0.1, this.looks + LOOKS[quality.tier] * dt);
        if (this.looks >= 1) {
            air.forEachSource(this.search);
        }
    }
    clear(): void {
        this.emptied.clear();
    }
    private readonly search = (x: number, z: number, reach: number, strength: number, kind: AirKind, before: number): void => {
        const { ctx: { random, view, ground } } = this;
        if (kind === AirKind.Heat || strength < 0.12 || this.looks < 1 || !view.contains(x, ground.groundY(x, z), z, reach * 0.12)) {
            return;
        }
        // The front of an explosion only finds what it passes right now.
        const isFront = kind === AirKind.Blast, from = isFront ? before : 0;
        for (let i = isFront ? 5 : 2; i > 0 && this.looks >= 1; i--) {
            this.looks--;
            const angle = random.next() * Math.PI * 2, far = isFront ? random.range(from, reach) : reach * Math.sqrt(random.next());
            this.lift(x + Math.cos(angle) * far, z + Math.sin(angle) * far);
        }
    };
    private lift(x: number, z: number): void {
        const { emptied, time, flyers, kinds, ctx: { air, ground, random, view } } = this;
        const column = Math.floor(x / TILE), row = Math.floor(z / TILE), key = row * 4096 + column;
        if (chanceOf(column, row) > FOUND || (emptied.get(key) ?? 0) > time || flyers.load > ROOM) {
            return;
        }
        const y = ground.groundY(x, z);
        if (ground.surfaceAt(x, z) !== Surface.Hard || ground.hasRoof(x, z) || !view.contains(x, y, z, 30)) {
            return;
        }
        flow.x = flow.y = flow.z = 0;
        air.sourcesAt(x, y + 8, z, flow);
        const speed = Math.hypot(flow.x, flow.z);
        if (speed < LIFTING) {
            return;
        }
        emptied.set(key, time + random.range(...EMPTY_SECONDS));
        for (let i = random.int(...PIECES); i > 0; i--) {
            spot.x = x + random.spread(70);
            spot.z = z + random.spread(70);
            spot.y = ground.groundY(spot.x, spot.z) + 2;
            if (!ground.hasRoof(spot.x, spot.z)) {
                flyers.launch(random.chance(0.86) ? kinds.paper : kinds.cloth, spot, random.next() * HESITATING * Math.min(1, LIFTING / speed));
            }
        }
    }
}
/** The same number for the same tile, 0 to 1. */
function chanceOf(column: number, row: number): number {
    return (Math.imul(column * 73856093 ^ row * 19349663, 0x9e3779b1) >>> 0) / 0xffffffff;
}
