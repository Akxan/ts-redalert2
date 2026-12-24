import { TheaterType } from "@/engine/TheaterType";
import { Surface } from "../../core/GroundModel";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { SmokeColumns } from "../smoke/SmokeColumns";
import { Trace, type WarMap } from "../WarMap";
import { Relic } from "../warSprites";
import type { Relics } from "./Relics";
const TILE = 256;
/** Tiles of the map for each battlefield, and the least and the most of them. */
const TILES_PER_FIELD = 4200;
const FIELDS: readonly [number, number] = [2, 6];
/** Tiles to the start of a player, to the next field and to a building. */
const TO_START = 13;
const TO_FIELD = 13;
const TO_BUILDING = 3;
/** The first one that a player finds is so many tiles away from him. */
const NEAREST: readonly [number, number] = [14, 18];
const TRIES = 25;
/** Tiles from the line between two players, and how far from it he may find the first one, in radians. */
const ASIDE = 9;
const TURN = 1.1;
/** World units from the middle to the edge. */
const RADIUS = 1050;
/** Pixels outside the view at which a field is made. */
const MARGIN = 420;
const SMOKE_CHANCE = 0.6;
const THINGS = [Relic.Rifle, Relic.Rifle, Relic.Cross, Relic.Cross, Relic.Crate, Relic.Drum, Relic.Shells, Relic.Shells, Relic.Tyre, Relic.Sandbags];
interface Field {
    x: number;
    z: number;
    /** The ground was changed when the camera came near. */
    isMade: boolean;
    /** Something there still smoulders until the player gets there. */
    isSmoking: boolean;
}
interface Start {
    x: number;
    y: number;
}
/** Somebody fought here before the match began: craters, burnt ground and lost things between the players. */
export class OldFields {
    private fields: Field[] = [];
    private world?: VfxWorld;
    constructor(private ctx: VfxContext, private map: WarMap, private columns: SmokeColumns, private relics: Relics) { }
    get count(): number {
        return this.fields.length;
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const { ground, source } = this.ctx;
        if (source.theater === TheaterType.Lunar) {
            return;
        }
        const starts: Start[] = world.game.map.startingLocations ?? [];
        const [least, most] = FIELDS;
        const count = Math.min(most, Math.max(least, Math.round((ground.width * ground.height) / TILES_PER_FIELD)));
        if (starts.length > 1) {
            starts.forEach((start) => this.place(starts, 1, () => this.pickNear(start, starts)));
        }
        this.place(starts, count, () => this.pickBetween(starts));
    }
    update(isRich: boolean): void {
        const { ctx, world } = this;
        for (const field of isRich ? this.fields : []) {
            const { x, z } = field;
            if (field.isMade && !field.isSmoking) {
                continue;
            }
            const y = ctx.ground.groundY(x, z);
            if (!field.isMade && ctx.view.contains(x, y, z, MARGIN)) {
                field.isMade = true;
                this.make(x, z);
            }
            if (field.isSmoking && ctx.view.contains(x, y, z, 0) && world?.isRevealed(x, z)) {
                field.isSmoking = false;
                this.columns.addOld({ x, y, z, size: 0.8, seconds: ctx.random.range(25, 60), soot: ctx.random.range(0.4, 0.9) });
            }
        }
    }
    /** Looks for free places until there are so many more fields. */
    private place(starts: readonly Start[], count: number, pick: () => Start): void {
        const goal = this.fields.length + count;
        for (let i = 0; i < count * TRIES && this.fields.length < goal; i++) {
            const { x, y } = pick();
            const rx = Math.round(x);
            const ry = Math.round(y);
            if (this.isFree(rx, ry, starts)) {
                this.fields.push({ x: (rx + 0.5) * TILE, z: (ry + 0.5) * TILE, isMade: false, isSmoking: this.ctx.random.chance(SMOKE_CHANCE) });
            }
        }
    }
    /** On the way from a player to one of the others. */
    private pickNear(start: Start, starts: readonly Start[]): Start {
        const { random } = this.ctx;
        const goal = random.pick(starts.filter((other) => other !== start));
        const angle = Math.atan2(goal.y - start.y, goal.x - start.x) + random.spread(TURN);
        const distance = random.range(...NEAREST);
        return { x: start.x + Math.cos(angle) * distance, y: start.y + Math.sin(angle) * distance };
    }
    /** Somewhere between two players, or anywhere if there are none. */
    private pickBetween(starts: readonly Start[]): Start {
        const { random, ground } = this.ctx;
        if (starts.length < 2) {
            return { x: random.int(0, ground.width - 1), y: random.int(0, ground.height - 1) };
        }
        const from = random.int(0, starts.length - 1);
        const a = starts[from];
        const b = starts[(from + random.int(1, starts.length - 1)) % starts.length];
        const share = random.range(0.3, 0.7);
        return { x: a.x + (b.x - a.x) * share + random.spread(ASIDE), y: a.y + (b.y - a.y) * share + random.spread(ASIDE) };
    }
    private isFree(rx: number, ry: number, starts: readonly Start[]): boolean {
        if (starts.some(({ x, y }) => Math.hypot(x - rx, y - ry) < TO_START) ||
            this.fields.some(({ x, z }) => Math.hypot(x / TILE - rx, z / TILE - ry) < TO_FIELD)) {
            return false;
        }
        const { tiles, tileOccupation } = this.ctx.source.map;
        for (let dy = -TO_BUILDING; dy <= TO_BUILDING; dy++) {
            for (let dx = -TO_BUILDING; dx <= TO_BUILDING; dx++) {
                const tile = tiles.getByMapCoords(rx + dx, ry + dy);
                if (!tile || tileOccupation.getObjectsOnTile(tile).some((object) => object.isBuilding())) {
                    return false;
                }
            }
        }
        return this.isSoil((rx + 0.5) * TILE, (ry + 0.5) * TILE);
    }
    private isSoil(x: number, z: number): boolean {
        const surface = this.ctx.ground.surfaceAt(x, z);
        return surface !== Surface.Water && surface !== Surface.Rock;
    }
    private make(x: number, z: number): void {
        const { ctx, map, relics } = this;
        const { random, terrain } = ctx;
        const somewhere = (share: number, use: (px: number, pz: number) => void) => {
            const angle = random.next() * Math.PI * 2;
            const distance = RADIUS * share * Math.sqrt(random.next());
            const px = x + Math.cos(angle) * distance;
            const pz = z + Math.sin(angle) * distance;
            if (this.isSoil(px, pz)) {
                use(px, pz);
            }
        };
        for (let i = 0; i < 4; i++) {
            somewhere(0.8, (px, pz) => {
                map.add(Trace.Burn, px, pz, random.range(0.3, 0.5), RADIUS * 0.8);
                map.add(Trace.Litter, px, pz, random.range(0.2, 0.4), RADIUS);
                map.add(Trace.Ash, px, pz, random.range(0.08, 0.16), RADIUS * 1.3);
            });
        }
        for (let i = random.int(4, 7); i > 0; i--) {
            somewhere(1, (px, pz) => terrain.dig(px, pz, random.range(70, 165), undefined, true));
        }
        for (let i = random.int(7, 12); i > 0; i--) {
            somewhere(1.1, (px, pz) => relics.add(px, pz, random.pick(THINGS)));
        }
        relics.add(x, z, Relic.Embers);
    }
}
