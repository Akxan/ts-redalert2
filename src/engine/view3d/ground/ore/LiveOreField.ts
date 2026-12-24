import type { GroundMap, GroundObject, OccupationChange } from '@/engine/vfx/core/GroundModel';
import { OreOverlayTypes } from '@/game/map/OreOverlayTypes';
import { LandType } from '@/game/type/LandType';
import { hash } from '../../things/hash';
import { DrillYards } from './DrillYards';
import { OreApron } from './OreApron';
import { OreKind, PLACE, PLACE_BYTES, PLACES, WORN, type OreCell, type OreField } from './OreField';
import { FRAY, FRAY_SIZE, lodeAt, LODE_LEAST, LODE_MORE, noiseAt, smoothstep } from './oreNoise';
import type { GemStones } from './GemStones';
import type { OreStones } from './OreStones';
const TILE = 256;
const PLACES_OF_CELL = PLACES * PLACES;
/** Bails of the richest cell. */
const FULL = 12;
/** Below 1 the first bails count for more than the last ones: a cell with a single one has to show that there is something. */
const FIRST_BAILS = 0.7;
const GOLD = 1, EARTH = 3;
/** Broad bends of the grid of cells, in world units to each side, and the size of the noise that makes them. */
const BENDS = [{ reach: 100, size: 4200, x: 1700, z: 300 }, { reach: 44, size: 1700, x: 90, z: 2100 }] as const;
/**
 * Where a field ends. Beside the last cell with ore its share of a place falls from 1 to 0 over a whole cell, and somewhere on this
 * way it is over: noise tells where, so that bays and tongues hide the straight sides of the cells.
 */
const LAST = { least: 0.2, more: 0.32, sizes: [6400, 2300], shares: [0.62, 0.38], from: 0.28, to: 0.72, fades: 0.22 } as const;
/** How far a cell makes up for poor lodes below it, so that equal cells look equally rich: 0 not at all, 1 completely. */
const EVENS_OUT = 0.6;
/** How far beyond that feet and dust have worn the ground, as a share too: in tongues, between nothing and this. */
const WORN_MORE = 0.7;
/** Where all of it ends for sure. */
const ENDS = 0.12;
/** The trodden earth ends up to this much earlier here and there, or its outline would be the straight side of a row of cells. The noise of that lies askew to them. */
const NIBBLED = 0.62, NIBBLE = { size: 8200, x: 0.829, z: 0.559, from: 0.25, to: 0.75 } as const;
/** Seconds until the neighbours of an emptied cell notice that nothing is there any more. */
const FORGOTTEN = 6;
/** That is too slow to be painted anew each time: steps in which it shows. */
const BODY_STEPS = 24;
/** Seconds in which one bail leaves the picture, and in which a new one comes up out of the earth. */
const TAKEN = 0.9, GROWN = 4;
/** Seconds between two steps of the picture. */
const STEP = 1 / 15;
/** Seconds after which hardly anything is left of a call of `dig`. */
const DIG_FADES = 0.9;
/** How much a place where nobody digs loses, compared with one where somebody does. */
const ELSEWHERE = 0.04;
/** Seconds until grass has grown back over earth without ore. A cell is looked at this often meanwhile. */
const HEALED = 540, HEAL_EVERY = 10;
/** Cells whose bails are compared with the match in a frame, at least. All get their turn four times a second. */
const LEAST_LOOKS = 24;
/** Below this there is nothing. */
const NOTHING = 0.004;
const NO_CELLS: readonly OreCell[] = [];
interface OreOverlay extends GroundObject {
    isTiberium?(): boolean;
    overlayId: number;
    /** Bails less one. */
    value: number;
}
/** A cell with ore, or with the earth that is left when it has been taken. */
interface Spot extends OreCell {
    index: number;
    kind: OreKind;
    /** As long as the match has ore here. */
    thing?: OreOverlay;
    /** What the match has counted the last time, as a share of the richest cell. */
    goal: number;
    /** Richness of the places from which nothing has been taken. */
    most: number;
    /** By how much more is shown, because the lodes pass it by. */
    readonly gain: number;
    /** 0..1, how much of the field the cell is. It takes a while to become a part of it, or to stop being one. */
    body: number;
    /** Share of it that is left, and earth laid bare, for every place, 0..1. */
    left: Float32Array;
    bare: Float32Array;
    /** Where somebody digs right now. */
    pull: Float32Array;
    isDug: boolean;
}
/**
 * Reads the ore of the match and makes one field of it. Every cell spreads what it has over its surroundings, on a grid that is
 * bent by noise, so that its borders are nowhere to be seen. The field never writes into the match.
 */
export class LiveOreField implements OreField {
    /** `PLACE_BYTES` for every place of the map, row by row: also a picture for the graphics card. The first byte belongs to others. */
    readonly places: Uint8Array<ArrayBuffer>;
    /** The stones and the crystals that are drawn, in the 3D view only. Whoever takes one out of the field goes on with this very one. */
    stones?: OreStones;
    gems?: GemStones;
    /** Places along both sides. */
    readonly wide: number;
    readonly high: number;
    /** First and last place that has changed in every row since `takeRows`. */
    private readonly firstChanged: Uint16Array;
    private readonly lastChanged: Uint16Array;
    private hasRows = false;
    private readonly spots = new Map<number, Spot>();
    private readonly yards = new DrillYards();
    /** Worn earth around the drills for every place, 0..255. It stays the same as long as they stand. */
    private readonly yardWorn: Uint8Array;
    private apron?: OreApron;
    /** The same by the number of the cell: painting asks for them all the time. */
    private readonly grid: (Spot | undefined)[];
    private readonly busy = new Set<Spot>();
    /** Cells that have to be painted at the end of this step. Many neighbours at work ask for the same one. */
    private readonly stale = new Set<number>();
    /** The same in a row, to look at them one after the other. */
    private list: Spot[] = [];
    private cursor = 0;
    /** Turns that are due to cells without ore, and who had the last one. */
    private healing = 0;
    private healed = 0;
    private due = 0;
    private readonly versions: Uint32Array;
    /** Height of every cell in steps, and whether a stone can lie there. */
    private readonly levels: Int8Array;
    private readonly firm: Uint8Array;
    private readonly readers = new Map<object, Set<number>>();
    private readonly everybody = {};
    private hasFailed = false;
    /** @param width Cells along x of the map, `height` along z */
    constructor(private readonly map: GroundMap, private readonly width: number, private readonly height: number) {
        this.wide = width * PLACES;
        this.high = height * PLACES;
        this.places = new Uint8Array(this.wide * this.high * PLACE_BYTES);
        this.yardWorn = new Uint8Array(this.wide * this.high);
        this.firstChanged = new Uint16Array(this.high).fill(0xffff);
        this.lastChanged = new Uint16Array(this.high);
        this.versions = new Uint32Array(width * height);
        this.grid = new Array(width * height).fill(undefined);
        this.levels = new Int8Array(width * height);
        this.firm = new Uint8Array(width * height);
        this.guard(() => {
            for (const tile of map.tiles.getAll()) {
                const index = tile.rx + tile.ry * width;
                this.levels[index] = tile.z;
                this.firm[index] = tile.landType !== LandType.Water && tile.landType !== LandType.Cliff ? 1 : 0;
                for (const object of map.tileOccupation.getObjectsOnTile(tile)) {
                    if (isOre(object)) {
                        const spot = this.addSpot(tile.rx, tile.ry, object);
                        // What is there when the match begins has always been there.
                        spot.most = spot.goal;
                        spot.body = 1;
                    }
                    else if (DrillYards.isDrill(object)) {
                        this.yards.add(object, tile.rx, tile.ry, tile.z);
                    }
                }
            }
            this.apron = new OreApron(this.list, width, height, this.levels);
            this.yards.forEachCell((rx, ry) => this.wearYard(rx, ry));
            this.paintAll();
        });
        map.tileOccupation.onChange?.subscribe(this.handleOccupation);
    }
    dispose(): void {
        this.map.tileOccupation.onChange?.unsubscribe(this.handleOccupation);
    }
    richnessAt(x: number, z: number, kind?: OreKind): number {
        const px = (x + (noiseAt(x, z, FRAY_SIZE, 0) - 0.5) * FRAY) / PLACE - 0.5, pz = (z + (noiseAt(x, z, FRAY_SIZE, 1) - 0.5) * FRAY) / PLACE - 0.5;
        const lies = kind === undefined ? Math.max(this.read(px, pz, GOLD), this.read(px, pz, GOLD + 1)) : this.read(px, pz, GOLD + kind);
        return lies > 0 ? Math.min(1, lies * (LODE_LEAST + LODE_MORE * lodeAt(x, z))) : 0;
    }
    /** Share of a place that lies below a building or a bridge. */
    builtAt(x: number, z: number): number {
        return this.read(x / PLACE - 0.5, z / PLACE - 0.5, 0);
    }
    bareAt(x: number, z: number): number {
        return Math.max(0, (this.read(x / PLACE - 0.5, z / PLACE - 0.5, EARTH) - WORN) / (1 - WORN));
    }
    wornAt(x: number, z: number): number {
        return Math.min(1, this.read(x / PLACE - 0.5, z / PLACE - 0.5, EARTH) / WORN);
    }
    /** How much lies on a place, without fray and lodes: what a stone compares with its need. */
    liesAt(x: number, z: number, kind = OreKind.Gold): number {
        return this.read(x / PLACE - 0.5, z / PLACE - 0.5, GOLD + kind);
    }
    versionAt(rx: number, ry: number): number {
        return rx >= 0 && ry >= 0 && rx < this.width && ry < this.height ? this.versions[rx + ry * this.width] : 0;
    }
    dig(x: number, z: number, reach: number, share: number): void {
        if (!(reach > 0 && share > 0)) {
            return;
        }
        // The cells are bent on the picture: what is seen here lies somewhere else in them.
        const { x: middleX, z: middleZ } = bend(x, z);
        for (let ry = Math.floor((middleZ - reach) / TILE); ry <= Math.floor((middleZ + reach) / TILE); ry++) {
            for (let rx = Math.floor((middleX - reach) / TILE); rx <= Math.floor((middleX + reach) / TILE); rx++) {
                const spot = this.isInside(rx, ry) ? this.spots.get(rx + ry * this.width) : undefined;
                for (let i = 0; spot && i < PLACES_OF_CELL; i++) {
                    const away = Math.hypot(rx * TILE + (i % PLACES + 0.5) * PLACE - middleX, ry * TILE + (Math.floor(i / PLACES) + 0.5) * PLACE - middleZ) / (reach + PLACE / 2);
                    if (away < 1) {
                        spot.pull[i] = Math.max(spot.pull[i], share * (1 - away * away));
                        spot.isDug = true;
                        this.busy.add(spot);
                    }
                }
            }
        }
    }
    takeChanges(reader: object = this.everybody): readonly OreCell[] {
        const { readers, width } = this;
        let changes = readers.get(reader);
        if (!changes) {
            readers.set(reader, (changes = this.listCells()));
        }
        if (!changes.size) {
            return NO_CELLS;
        }
        const cells = Array.from(changes, (index) => ({ rx: index % width, ry: Math.floor(index / width) }));
        changes.clear();
        return cells;
    }
    /** Whoever does not come back has to say so, or its changes would be collected until the match ends. */
    forget(reader: object): void {
        this.readers.delete(reader);
    }
    /** The cells around the ore of the beginning that are worn, further out than anything ever changes. */
    listWorn(): OreCell[] {
        return Array.from(this.apron?.cells ?? [], (index) => ({ rx: index % this.width, ry: Math.floor(index / this.width) }));
    }
    /** Whether a cell itself has ore, or had it a moment ago, and not only what reaches over from beside it. */
    isHome(rx: number, ry: number): boolean {
        return this.isInside(rx, ry) && (this.spots.get(rx + ry * this.width)?.body ?? 0) > 0;
    }
    /** Not on water, and not in the wall of a cliff. */
    carriesStones(rx: number, ry: number): boolean {
        return this.isInside(rx, ry) && this.firm[rx + ry * this.width] === 1;
    }
    /** Fills in what lies on the places of a cell and right beside it, row by row, 0..255. */
    readAround(rx: number, ry: number, target: Uint8Array, kind = OreKind.Gold): void {
        const { places, wide, high } = this;
        for (let row = ry * PLACES - 1, i = 0; row <= (ry + 1) * PLACES; row++) {
            for (let column = rx * PLACES - 1; column <= (rx + 1) * PLACES; column++, i++) {
                target[i] = row >= 0 && column >= 0 && row < high && column < wide ? places[(column + row * wide) * PLACE_BYTES + GOLD + kind] : 0;
            }
        }
    }
    /** The most that lies on any place of a cell or right beside it, 0..1, without the lodes. */
    mostIn(rx: number, ry: number, kind = OreKind.Gold): number {
        const { places, wide, high } = this;
        let most = 0;
        for (let row = Math.max(0, ry * PLACES - 1); row <= Math.min(high - 1, (ry + 1) * PLACES); row++) {
            for (let column = Math.max(0, rx * PLACES - 1); column <= Math.min(wide - 1, (rx + 1) * PLACES); column++) {
                most = Math.max(most, places[(column + row * wide) * PLACE_BYTES + GOLD + kind]);
            }
        }
        return most / 255;
    }
    /** Hands over the parts of the rows of `places` that have changed since the last call. */
    takeRows(send: (row: number, first: number, last: number) => void): void {
        if (!this.hasRows) {
            return;
        }
        this.hasRows = false;
        const { firstChanged, lastChanged } = this;
        for (let row = 0; row < this.high; row++) {
            if (firstChanged[row] <= lastChanged[row]) {
                send(row, firstChanged[row], lastChanged[row]);
                firstChanged[row] = 0xffff;
                lastChanged[row] = 0;
            }
        }
    }
    /** Cells that have ore, or had it a short time ago. */
    get size(): number {
        return this.spots.size;
    }
    /** @param dt Seconds of the match since the last frame */
    update(dt: number): void {
        if (this.hasFailed) {
            return;
        }
        this.guard(() => {
            this.lookAtMatch(dt);
            this.due += dt;
            if (this.due >= STEP) {
                const step = Math.min(1, this.due);
                this.due = 0;
                for (const spot of this.busy) {
                    if (!this.follow(spot, step)) {
                        this.busy.delete(spot);
                    }
                }
                this.heal(step);
                this.paintStale();
            }
        });
    }
    private lookAtMatch(dt: number): void {
        const { list } = this;
        for (let i = Math.min(list.length, Math.max(LEAST_LOOKS, Math.ceil(list.length * dt * 4))); i > 0; i--) {
            this.cursor = (this.cursor + 1) % list.length;
            this.compare(list[this.cursor]);
        }
    }
    private compare(spot: Spot): void {
        const { thing } = spot, goal = thing ? shareOf(thing) : 0;
        if (goal !== spot.goal) {
            spot.goal = goal;
            this.busy.add(spot);
        }
    }
    private readonly handleOccupation = ({ type, tiles, object }: OccupationChange): void => {
        if (!this.hasFailed && DrillYards.isDrill(object)) {
            this.guard(() => tiles.forEach(({ rx, ry }) => this.changeYard(object, rx, ry, type === 'added')));
        }
        if (this.hasFailed || !isOre(object)) {
            return;
        }
        this.guard(() => {
            for (const { rx, ry } of tiles) {
                const spot = this.spots.get(rx + ry * this.width);
                if (type === 'added') {
                    this.busy.add(this.addSpot(rx, ry, object));
                }
                else if (spot?.thing === object) {
                    spot.thing = undefined;
                    this.compare(spot);
                }
            }
        });
    };
    private changeYard(drill: GroundObject, rx: number, ry: number, isAdded: boolean): void {
        if (isAdded) {
            this.yards.add(drill, rx, ry, this.levels[rx + ry * this.width]);
        }
        else {
            this.yards.remove(drill);
        }
        for (let i = 0; i < 25; i++) {
            this.wearYard(rx - 2 + i % 5, ry - 2 + Math.floor(i / 5));
        }
        this.paint(rx - 2, ry - 2, rx + 2, ry + 2);
        for (let i = 0; i < 4; i++) {
            this.noteChange({ rx: rx + (i & 1) * 2 - 1, ry: ry + (i >> 1) * 2 - 1 });
        }
    }
    private wearYard(rx: number, ry: number): void {
        for (let i = 0; i < PLACES_OF_CELL && this.isInside(rx, ry); i++) {
            const column = rx * PLACES + i % PLACES, row = ry * PLACES + Math.floor(i / PLACES);
            this.yardWorn[column + row * this.wide] = toByte(this.yards.wornAt((column + 0.5) * PLACE, (row + 0.5) * PLACE, this.levels[rx + ry * this.width]));
        }
    }
    private addSpot(rx: number, ry: number, thing: OreOverlay): Spot {
        const index = rx + ry * this.width, kind = OreOverlayTypes.isCruentus(thing.overlayId) ? OreKind.Gems : OreKind.Gold;
        let spot = this.spots.get(index);
        if (!spot) {
            spot = {
                rx, ry, index, kind, gain: gainAt(rx, ry), goal: 0, most: 0, body: 0, isDug: false,
                left: new Float32Array(PLACES_OF_CELL).fill(1), bare: new Float32Array(PLACES_OF_CELL), pull: new Float32Array(PLACES_OF_CELL),
            };
            this.spots.set(index, spot);
            this.grid[index] = spot;
            this.list.push(spot);
        }
        else if (spot.kind !== kind || spot.most * mean(spot.left) < NOTHING) {
            spot.kind = kind;
            spot.most = 0;
            spot.left.fill(1);
        }
        spot.thing = thing;
        spot.goal = shareOf(thing);
        return spot;
    }
    /** Brings a cell a little closer to what the match counts. @returns Whether there is more to do */
    private follow(spot: Spot, dt: number): boolean {
        const seen = spot.most * mean(spot.left), away = spot.goal - seen;
        const isLevel = Math.abs(away) < NOTHING, body = isLevel && !spot.goal ? 0 : 1, isDone = isLevel && spot.body === body;
        if (!isLevel) {
            const way = Math.min(Math.abs(away), Math.max(1 / FULL, Math.abs(away)) * dt / (away < 0 ? TAKEN : GROWN));
            if (away < 0) {
                takeAway(spot, way);
            }
            else {
                growBack(spot, way);
            }
        }
        if (spot.isDug) {
            const fades = Math.exp(-dt / DIG_FADES);
            spot.isDug = false;
            for (let i = 0; i < PLACES_OF_CELL; i++) {
                spot.pull[i] *= fades;
                spot.isDug ||= spot.pull[i] > 0.02;
            }
        }
        if (!isDone) {
            const step = Math.floor(spot.body * BODY_STEPS), before = spot.body;
            spot.body += Math.min(dt / FORGOTTEN, Math.abs(body - spot.body)) * Math.sign(body - spot.body);
            spot.most = spot.body > 0 ? spot.most : 0;
            const isStep = step !== Math.floor(spot.body * BODY_STEPS) || (spot.body === body && before !== body);
            if (!isLevel || spot.body === body || isStep) {
                this.noteChange(spot, true);
            }
            if (isStep) {
                this.paintHoles(spot);
            }
        }
        return !isDone || spot.isDug;
    }
    /** A cell tells whether the gaps next to it belong to the field, see `holeAt`. That is seen one cell further away than the cell itself. */
    private paintHoles({ rx, ry, index }: Spot): void {
        for (let i = 0; i < 4; i++) {
            const x = rx + (i < 2 ? i * 2 - 1 : 0), y = ry + (i < 2 ? 0 : i * 2 - 5), body = this.isInside(x, y) ? this.grid[x + y * this.width]?.body ?? 0 : 1;
            // Whoever comes or goes itself is painted anyway.
            if (body === 0 && this.sidesOf(x, y, this.levels[index]) > 2 - 3 / BODY_STEPS) {
                this.noteChange({ rx: x, ry: y }, true);
            }
        }
    }
    /** Grass comes back to earth without ore, one cell after the other. */
    private heal(dt: number): void {
        this.healing = Math.min(this.list.length, this.healing + this.list.length * dt / HEAL_EVERY);
        for (; this.healing >= 1 && this.list.length; this.healing--) {
            const at = this.healed = (this.healed + 1) % this.list.length, spot = this.list[at];
            if (spot.thing || this.busy.has(spot)) {
                continue;
            }
            let isBare = false;
            for (let j = 0; j < PLACES_OF_CELL; j++) {
                spot.bare[j] = Math.max(0, spot.bare[j] - HEAL_EVERY / HEALED);
                isBare ||= spot.bare[j] > 0;
            }
            if (!isBare) {
                this.spots.delete(spot.index);
                this.grid[spot.index] = undefined;
                this.list[at] = this.list[this.list.length - 1];
                this.list.pop();
            }
            this.noteChange(spot, true);
        }
    }
    /** @param isStale The cells around it have to be painted as well */
    private noteChange({ rx, ry }: OreCell, isStale = false): void {
        for (let y = Math.max(0, ry - 1); y <= Math.min(this.height - 1, ry + 1); y++) {
            for (let x = Math.max(0, rx - 1); x <= Math.min(this.width - 1, rx + 1); x++) {
                const index = x + y * this.width;
                this.versions[index]++;
                if (isStale) {
                    this.stale.add(index);
                }
                this.readers.forEach((changes) => changes.add(index));
            }
        }
    }
    private paintStale(): void {
        this.stale.forEach((index) => {
            const rx = index % this.width, ry = Math.floor(index / this.width);
            this.paint(rx, ry, rx, ry);
        });
        this.stale.clear();
    }
    private paintAll(): void {
        for (const index of new Set([...this.listCells(), ...this.apron?.cells ?? []])) {
            const rx = index % this.width, ry = Math.floor(index / this.width);
            this.paint(rx, ry, rx, ry);
        }
    }
    /** All cells with ore, and those next to them: it reaches over the borders. And the yards of the drills. */
    private listCells(): Set<number> {
        const cells = new Set<number>();
        for (const { rx, ry } of this.spots.values()) {
            for (let y = ry - 1; y <= ry + 1; y++) {
                for (let x = rx - 1; x <= rx + 1; x++) {
                    if (this.isInside(x, y)) {
                        cells.add(x + y * this.width);
                    }
                }
            }
        }
        this.yards.forEachCell((x, y) => {
            if (this.isInside(x, y)) {
                cells.add(x + y * this.width);
            }
        });
        return cells;
    }
    /** Works out all places of these cells anew. */
    private paint(left: number, top: number, right: number, bottom: number): void {
        const { places, wide, firstChanged, lastChanged } = this;
        const first = Math.max(0, left) * PLACES, last = Math.min(this.width, right + 1) * PLACES - 1;
        for (let row = Math.max(0, top) * PLACES; row < Math.min(this.height, bottom + 1) * PLACES; row++) {
            for (let column = first; column <= last; column++) {
                const place = column + row * wide, at = place * PLACE_BYTES;
                this.gather((column + 0.5) * PLACE, (row + 0.5) * PLACE, Math.max(this.yardWorn[place], this.apron?.worn[place] ?? 0));
                if (places[at + 1] !== found[0] || places[at + 2] !== found[1] || places[at + 3] !== found[2]) {
                    places[at + 1] = found[0];
                    places[at + 2] = found[1];
                    places[at + 3] = found[2];
                    firstChanged[row] = Math.min(firstChanged[row], column);
                    lastChanged[row] = Math.max(lastChanged[row], column);
                    this.hasRows = true;
                }
            }
        }
    }
    /**
     * What the four cells around a place leave there, as bytes in `found`: gold, gems, worn earth.
     * @param trodden How worn the ground is there in any case, as a byte
     */
    private gather(x: number, z: number, trodden: number): void {
        const { x: bentX, z: bentZ } = bend(x, z);
        // Ore that lies on a cliff does not go on at its foot, nor the other way round.
        const level = this.levels[Math.floor(x / TILE) + Math.floor(z / TILE) * this.width];
        const own = this.spotAt(bentX, bentZ, level), ownPlace = own ? placeOf(own, bentX, bentZ) : 0, bare = own ? own.bare[ownPlace] : 0;
        // Whoever has dug here has also taken what the neighbours had thrown over, but for a few crumbs.
        const kept = 1 - bare * (0.95 - 0.5 * hash(Math.floor(x), Math.floor(z)));
        const cx = bentX / TILE - 0.5, cz = bentZ / TILE - 0.5, left = Math.floor(cx), top = Math.floor(cz);
        let gold = 0, gems = 0, all = 0, worn = 0;
        for (let i = 0; i < 4; i++) {
            const rx = left + (i & 1), ry = top + (i >> 1), spot = this.spotOn(rx, ry, level), body = spot?.body ?? 0;
            const share = ease(1 - Math.abs(cx - rx)) * ease(1 - Math.abs(cz - ry));
            if (spot && body > 0) {
                const lies = share * body * spot.most * spot.gain * spot.left[placeOf(spot, bentX, bentZ)] * (spot === own ? 1 : kept);
                gold += spot.kind === OreKind.Gems ? 0 : lies;
                gems += spot.kind === OreKind.Gems ? lies : 0;
            }
            // Where an ore drill stands or a miner has been busy there is no ore, but no meadow either.
            all += share * (body < 1 ? Math.max(body, this.holeAt(rx, ry, level)) : 1);
        }
        if (all > 0) {
            const { least, more, sizes, shares, from, to, fades } = LAST;
            const bay = smoothstep(from, to, shares[0] * noiseAt(x, z + 900, sizes[0], 0) + shares[1] * noiseAt(x + 500, z, sizes[1], 1));
            const last = least + more * bay;
            const ends = smoothstep(0, ENDS, all), inside = smoothstep(last - fades, last + fades, all) * ends / all;
            gold *= inside;
            gems *= inside;
            const { size, x: right, z: down } = NIBBLE;
            const nibbled = all < 1 ? smoothstep(0, ENDS + NIBBLED * smoothstep(NIBBLE.from, NIBBLE.to, noiseAt(x * right + z * down, z * right - x * down, size, 2)), all) : 1;
            worn = Math.sqrt(smoothstep(last - fades - WORN_MORE * (1 - bay), last + fades, all) * nibbled) * WORN;
        }
        found[0] = toByte(gold);
        found[1] = toByte(gems);
        found[2] = Math.max(trodden, toByte(Math.max(worn, bare > 0 ? WORN + (1 - WORN) * bare : 0)));
    }
    /** 1 for a cell without ore that has some on three sides at least, 0 if only two are left. In between while one of them comes or goes. */
    private holeAt(rx: number, ry: number, level: number): number {
        return Math.min(1, Math.max(0, this.sidesOf(rx, ry, level) - 2));
    }
    /** How many of the four neighbours of a cell have ore. */
    private sidesOf(rx: number, ry: number, level: number): number {
        let sides = 0;
        for (let i = 0; i < 4; i++) {
            const across = i < 2 ? i * 2 - 1 : 0, along = i < 2 ? 0 : i * 2 - 5;
            sides += this.spotOn(rx + across, ry + along, level)?.body ?? 0;
        }
        return sides;
    }
    private spotAt(x: number, z: number, level: number): Spot | undefined {
        return this.spotOn(Math.floor(x / TILE), Math.floor(z / TILE), level);
    }
    /** @param level Height of whoever asks. A slope is one step high, a cliff more. */
    private spotOn(rx: number, ry: number, level: number): Spot | undefined {
        const spot = this.isInside(rx, ry) ? this.grid[rx + ry * this.width] : undefined;
        return spot && Math.abs(this.levels[spot.index] - level) <= 1 ? spot : undefined;
    }
    private isInside(rx: number, ry: number): boolean {
        return rx >= 0 && ry >= 0 && rx < this.width && ry < this.height;
    }
    /** Between four places, as the graphics card reads the picture. */
    private read(column: number, row: number, channel: number): number {
        const { places, wide, high } = this;
        const left = Math.floor(column), top = Math.floor(row);
        if (left < 0 || top < 0 || left >= wide - 1 || top >= high - 1) {
            return 0;
        }
        const right = column - left, down = row - top, at = (left + top * wide) * PLACE_BYTES + channel, below = at + wide * PLACE_BYTES;
        return ((places[at] * (1 - right) + places[at + PLACE_BYTES] * right) * (1 - down)
            + (places[below] * (1 - right) + places[below + PLACE_BYTES] * right) * down) / 255;
    }
    /** An error leaves the field as it is, and the match goes on. */
    private guard(action: () => void): void {
        try {
            action();
        }
        catch (error) {
            this.hasFailed = true;
            console.error('The ore stays as it looks now', error);
        }
    }
}
const found = [0, 0, 0];
const bent = { x: 0, z: 0 };
/** Which place of the grid of cells is seen at a place of the world. The result is used again by the next call. */
function bend(x: number, z: number): Readonly<typeof bent> {
    bent.x = x;
    bent.z = z;
    for (const { reach, size, x: asideX, z: asideZ } of BENDS) {
        bent.x += (noiseAt(x + asideX, z, size, 0) - 0.5) * 2 * reach;
        bent.z += (noiseAt(x, z + asideZ, size, 0) - 0.5) * 2 * reach;
    }
    return bent;
}
function isOre(object: GroundObject): object is OreOverlay {
    return object.isOverlay() && !!(object as OreOverlay).isTiberium?.();
}
/** What a cell shows for its bails, 0..1. */
function shareOf({ value }: OreOverlay): number {
    return Math.pow(Math.min(1, Math.max(0, (value + 1) / FULL)), FIRST_BAILS);
}
function gainAt(rx: number, ry: number): number {
    let sum = 0;
    for (let i = 0; i < PLACES_OF_CELL; i++) {
        sum += lodeAt(rx * TILE + (i % PLACES + 0.5) * PLACE, ry * TILE + (Math.floor(i / PLACES) + 0.5) * PLACE);
    }
    return Math.pow(LODE_LEAST + LODE_MORE * sum / PLACES_OF_CELL, -EVENS_OUT);
}
/** The place of a cell that is nearest to a place of the world. */
function placeOf({ rx, ry }: OreCell, x: number, z: number): number {
    const column = Math.min(PLACES - 1, Math.max(0, Math.floor(x / PLACE) - rx * PLACES)), row = Math.min(PLACES - 1, Math.max(0, Math.floor(z / PLACE) - ry * PLACES));
    return column + row * PLACES;
}
/** Half a straight line, half a soft one: neither a fold through the middle of the cells nor a level spot around it. */
function ease(t: number): number {
    const share = Math.max(0, t);
    return 0.5 * share + 0.5 * share * share * (3 - 2 * share);
}
function mean(values: Float32Array): number {
    let sum = 0;
    for (const value of values) {
        sum += value;
    }
    return sum / values.length;
}
function toByte(share: number): number {
    return Math.min(255, Math.round(share * 255));
}
/** @param way How much poorer the cell gets on the mean */
function takeAway({ most, left, bare, pull }: Spot, way: number): void {
    let all = 0;
    for (let i = 0; i < PLACES_OF_CELL; i++) {
        all += left[i] * (ELSEWHERE + pull[i]);
    }
    for (let i = 0; i < PLACES_OF_CELL; i++) {
        const taken = Math.min(left[i], way / most * PLACES_OF_CELL * left[i] * (ELSEWHERE + pull[i]) / Math.max(all, 0.0001));
        left[i] -= taken;
        bare[i] = Math.min(1, bare[i] + taken * Math.min(1, 0.45 + most));
    }
}
/** @param way How much richer the cell gets on the mean */
function growBack(spot: Spot, way: number): void {
    const { left, bare } = spot;
    let gaps = 0;
    for (let i = 0; i < PLACES_OF_CELL; i++) {
        gaps += 1 - left[i];
    }
    const filled = Math.min(gaps * spot.most / PLACES_OF_CELL, way);
    for (let i = 0; filled > 0 && i < PLACES_OF_CELL; i++) {
        const grown = (1 - left[i]) * filled * PLACES_OF_CELL / (gaps * spot.most);
        left[i] += grown;
        bare[i] = Math.max(0, bare[i] - grown);
    }
    spot.most = Math.min(1, spot.most + way - filled);
}
