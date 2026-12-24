import { PACE } from "@/engine/view3d/things/proportions";
import { OPENING_GLOW } from "../../art/shellArt";
import { cutSolid, separate, shatterSolid, sortOut, type Cut } from "../../solid/carve";
import { encodeDirection } from "../../solid/directions";
import { CHAR } from "../../solid/paints";
import type { Piece, PieceOptions } from "../../solid/Piece";
import { fromDirection, rotateBy, turnVector } from "../../solid/rotation";
import { Silhouette } from "../../solid/Silhouette";
import type { Part, Place, Solid } from "../../solid/Solid";
import { VOXEL } from "../../units";
import type { WreckTools } from "../../WreckTools";
import { findRoof, findSide, ROOF_HEIGHT, SIDES } from "./skinCuts";
const ROOF = encodeDirection(0, 0, 1);
/** Its picture is drawn again when it has turned by this angle, in radians. */
const PICTURE_ANGLE = 0.03;
/** Rooms behind the windows are this large, in voxels. */
const ROOM = { width: 11, height: 9 };
const ORIGIN: Place = { x: 0, y: 0, z: 0 };
/** A cut that takes less than this share off something goes around it instead. */
const LEAST_SHARE = 0.07;
/** World units that a piece is pressed into the ground before it breaks out. */
const CRUSHED = 10;
/** Every so many voxels are looked at to find out how far a block has to go behind something, and for this share of them it is far enough. */
const COVER_STEP = 8;
const COVERED_SHARE = 0.97;
const FARTHEST_COVER = 60;
/** Where a piece that breaks off is, in the world. */
export interface Spot extends Place {
    /** Direction from the middle of its block along the ground. */
    outX: number;
    outZ: number;
    /** 0 = at the ground, 1 = the top of the building. */
    up: number;
}
/** How a block leans and sinks. */
export interface Pose {
    /** Direction on the map in which it leans. */
    dirX?: number;
    dirZ?: number;
    /** Radians. */
    angle?: number;
    /** World units it went down into the ground. */
    sunk?: number;
}
type Placed = readonly [Piece, Place];
/** What a piece that comes loose does in addition to how it moved already. Its speed is meant as `PACE` says. */
type Push = (spot: Spot) => Partial<PieceOptions>;
/** One side of a building, and where it falls on the map. */
export interface Side {
    wall: Block;
    dirX: number;
    dirZ: number;
}
/** A part of a building that still holds together. Its own space is that of `ShellArt`: voxels to the front, to the left and up from the foot. */
export class Block {
    private pose: Required<Pose> = { dirX: 1, dirZ: 0, angle: 0, sunk: 0 };
    private posedAt = 0;
    /** Radians and world units per second. */
    private turning = 0;
    private sinking = 0;
    private drawnAngle = 0;
    /** @param foot Middle of the building on the ground in the world */
    constructor(private tools: WreckTools, readonly foot: Place, private placed: readonly Placed[], readonly height: number, private pivot = ORIGIN) { }
    get pieces(): Piece[] {
        return this.placed.map(([piece]) => piece).filter((piece) => !piece.isGone);
    }
    get voxels(): number {
        return this.pieces.reduce((sum, piece) => sum + piece.voxels, 0);
    }
    /** Voxels from the ground to its highest point as it stood. */
    get top(): number {
        return Math.min(this.height, this.placed.reduce((top, [piece, { z }]) => piece.isGone ? top : Math.max(top, z + piece.members[0].solid.half[2]), 0));
    }
    /** Middle of its voxels when it stood upright, in its own space. */
    get center(): Place {
        const total = this.voxels || 1;
        const sum = { x: 0, y: 0, z: 0 };
        for (const [piece, place] of this.placed) {
            const share = piece.isGone ? 0 : piece.voxels / total;
            sum.x += place.x * share;
            sum.y += place.y * share;
            sum.z += place.z * share;
        }
        return sum;
    }
    /** Leans it around its pivot and lets it sink. */
    move(pose: Pose): void {
        const { schedule } = this.tools;
        const before = this.pose;
        const { dirX, dirZ, angle, sunk } = (this.pose = { ...before, ...pose });
        const seconds = schedule.now - this.posedAt;
        if (seconds > 0 && this.posedAt > 0) {
            this.turning = (angle - before.angle) / seconds;
            this.sinking = (sunk - before.sunk) / seconds;
        }
        this.posedAt = schedule.now;
        const rotation = fromDirection(0);
        const hinge = turnVector(rotation, this.pivot.x, this.pivot.y, this.pivot.z);
        rotateBy(rotation, dirZ * angle, 0, -dirX * angle);
        const hasTurned = Math.abs(angle - this.drawnAngle) > PICTURE_ANGLE;
        this.drawnAngle = hasTurned ? angle : this.drawnAngle;
        for (const [piece, place] of this.placed) {
            const { body } = piece;
            const offset = turnVector(rotation, place.x - this.pivot.x, place.y - this.pivot.y, place.z - this.pivot.z);
            const y = this.foot.y + (hinge.y + offset.y) * VOXEL - sunk;
            piece.isStale ||= hasTurned || Math.floor(y / VOXEL) !== Math.floor(body.y / VOXEL);
            body.rotation.set(rotation);
            body.x = this.foot.x + (hinge.x + offset.x) * VOXEL;
            body.y = y;
            body.z = this.foot.z + (hinge.z + offset.z) * VOXEL;
        }
    }
    /** Shakes only the picture. */
    shift(x: number, y: number): void {
        for (const piece of this.pieces) {
            piece.shiftX = x;
            piece.shiftY = y;
        }
    }
    /** Turns everything around another place from now on, in its own space. */
    hingeAt(pivot: Place): Block {
        this.pivot = pivot;
        return this;
    }
    /** Changes the look of its voxels. `run` gets their places in the space of the block. */
    paint(run: (solid: Solid, voxel: number, x: number, y: number, z: number) => void): void {
        for (const [piece, place] of this.placed) {
            const { solid } = piece.members[0];
            for (let i = 0; i < solid.count; i++) {
                run(solid, i, solid.places[i * 3] + place.x, solid.places[i * 3 + 1] + place.y, solid.places[i * 3 + 2] + place.z);
            }
            solid.changes++;
            piece.isStale = true;
        }
    }
    /** Lets this share of its windows and doors shine when it is hot. */
    lightWindows(share: number): void {
        const phase = this.tools.ctx.random.int(0, 99);
        this.paint((solid, voxel, x, y, z) => {
            const { glow } = solid;
            if (glow[voxel] !== OPENING_GLOW) {
                return;
            }
            const room = Math.floor((x - y) / ROOM.width) * 31 + Math.floor(z / ROOM.height) * 17 + phase;
            const luck = Math.imul(room, 2654435761) >>> 24;
            if (luck < share * 256) {
                glow[voxel] = 150 + (luck % 100);
            }
        });
    }
    /** Dark cracks that run outwards from a place in its own space. */
    crack({ x, y, z }: Place, reach: number, count: number): void {
        const { random } = this.tools.ctx;
        const start = random.next() * Math.PI;
        const lines = Array.from({ length: count }, (_, i) => start + ((i + random.spread(0.3)) / count) * Math.PI * 2);
        if (this.pieces.some((piece) => piece.isSkinned)) {
            // The parts of a model are too large for that.
            return;
        }
        this.paint((solid, voxel, vx, vy, vz) => {
            const along = vx - x - (vy - y);
            const up = (vz - z) * 1.3;
            const distance = Math.hypot(along, up);
            if (distance > reach || solid.facings[voxel] === ROOF) {
                return;
            }
            const angle = Math.atan2(up, along) + Math.sin(distance * 0.45) * 0.28;
            for (const line of lines) {
                const off = Math.abs(((angle - line + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * distance;
                if (off < 1.5 - distance / reach) {
                    solid.paints[voxel] = CHAR;
                }
            }
        });
    }
    /** Lets the paint burn off within some seconds. */
    char(seconds: number, limit: number): void {
        for (const piece of this.pieces) {
            piece.sootLimit = limit;
            piece.sooting = Math.max(0, limit - piece.wear.soot) / seconds;
        }
    }
    /** @param level 0 to 1, how bright its hot places shine */
    heat(level: number, cooling = 1): void {
        for (const piece of this.pieces) {
            piece.wear.heat = level * 255;
            piece.cooling = cooling;
            piece.isStale = true;
        }
    }
    /** @param share Of the light that falls on it */
    dim(share: number): void {
        for (const piece of this.pieces) {
            piece.shade = share;
        }
    }
    /** Lets parts of its walls drop out. */
    thin(share: number): void {
        for (const piece of this.pieces) {
            piece.wear.gone = share * 255;
            piece.isStale = true;
        }
    }
    /** Cuts it along a plane in its own space. Both blocks stay where they are. The first one lies in the direction of the cut. */
    cut(cut: Cut): Block[] {
        const { random } = this.tools.ctx;
        return this.split((solid, place) => {
            const own = cut.distance - (cut.x * place.x + cut.y * place.y + cut.z * place.z);
            if (Math.abs(own) > solid.radius) {
                return own < 0 ? [whole(solid), undefined] : [undefined, whole(solid)];
            }
            const [first, second] = cutSolid(solid, { ...cut, distance: own }, random);
            const least = solid.count * LEAST_SHARE;
            return (first?.solid.count ?? 0) < least ? [undefined, whole(solid)] : (second?.solid.count ?? 0) < least ? [whole(solid), undefined] : [first, second];
        });
    }
    /** Takes the roof off its walls: first the roof, then the rest. */
    openRoof(): Block[] {
        return this.split((solid, place) => {
            const isRoof = solid.skin ? findRoof(solid, place) : (voxel: number) => solid.facings[voxel] === ROOF && solid.places[voxel * 3 + 2] + place.z > ROOF_HEIGHT;
            return sortOut(solid, 2, (voxel) => isRoof(voxel) ? 0 : 1);
        });
    }
    /**
     * Its walls, each of them can fall over its own foot. Of a picture those are the two that can be seen.
     * @param width, depth Of the building on the map, in world units
     */
    openCorner(width: number, depth: number): Side[] {
        const isSkinned = this.pieces.some((piece) => piece.isSkinned);
        const rear = encodeDirection(-1, 0, 0);
        const reach = { x: depth / 2 / VOXEL, y: width / 2 / VOXEL };
        const walls = this.split((solid, place) => sortOut(solid, SIDES.length, isSkinned ? findSide(solid, place, reach) : (voxel) => solid.facings[voxel] === rear ? 2 : 3), SIDES.length);
        return walls.flatMap((wall, side): Side[] => {
            const [dirX, dirZ] = SIDES[side];
            const { x, y } = isSkinned ? wall.center : { x: -reach.x, y: -reach.y };
            return wall.pieces.length ? [{ wall: wall.hingeAt(side % 2 ? { x: 0, y, z: 0 } : { x, y: 0, z: 0 }), dirX, dirZ }] : [];
        });
    }
    /** Breaks it into about so many pieces that still hold together. Nobody sees that, but from now on it can come apart anywhere. */
    fracture(count: number): Block {
        const { tools: { solids, ctx: { random } }, voxels } = this;
        this.placed = this.placed.flatMap(([piece, place]): Placed[] => {
            const wanted = piece.isGone ? 0 : Math.round((count * piece.voxels) / voxels);
            if (wanted < 2) {
                return [[piece, place]];
            }
            const parts = shatterSolid(piece.members[0].solid, wanted, random, 0);
            return solids.divide(piece, parts, () => ({})).map((one): Placed => {
                const { center } = parts.find(({ solid }) => solid === one.members[0].solid)!;
                return [one, { x: place.x + center.x, y: place.y + center.y, z: place.z + center.z }];
            });
        });
        return this;
    }
    /** Lets go of every piece that has reached the ground, or the rubble there. The weight of the others pushes it aside. */
    crush(getOptions: Push): Piece[] {
        const { tools: { solids } } = this;
        const isLoose = ([piece]: Placed) => piece.isGone || piece.bottom < solids.getFloor(piece.body) - CRUSHED;
        const loose = this.placed.filter(isLoose).filter(([{ isGone }]) => !isGone);
        if (loose.length) {
            const middle = this.locateCenter();
            loose.forEach(([piece]) => piece.letGo(this.launch(piece.body, middle, getOptions)));
            this.placed = this.placed.filter((one) => !loose.includes(one));
        }
        return loose.map(([piece]) => piece);
    }
    /** Voxels it has to go away from the viewer so that something upright hides it when it lies on the ground. */
    findCover(upright: Part): number {
        const cover = new Silhouette(upright);
        const ways: number[] = [];
        for (const [piece, place] of this.placed) {
            const { places } = piece.members[0].solid;
            for (let i = 0; i < places.length; i += COVER_STEP * 3) {
                let way = 0;
                while (way < FARTHEST_COVER && !cover.hides(places[i] + place.x + way, places[i + 1] + place.y + way, 0)) {
                    way++;
                }
                ways.push(way);
            }
        }
        return ways.sort((a, b) => a - b)[Math.floor(ways.length * COVERED_SHARE)] ?? 0;
    }
    /** Takes everything along that belongs to another block. */
    join(other: Block): void {
        this.placed = [...this.placed, ...other.placed];
    }
    /** Lets go of another block, which moves for itself from now on. */
    part(other: Block): void {
        const { pieces } = other;
        this.placed = this.placed.filter(([piece]) => !pieces.includes(piece));
    }
    /**
     * Breaks it into about so many pieces that move on as it moved. Whatever is below the ground is gone.
     * @param getOptions What each piece does in addition
     */
    shatter(count: number, getOptions: Push, glow = 0): Piece[] {
        const { tools: { solids, ctx: { random } }, foot, voxels, pieces } = this;
        const middle = this.locateCenter();
        const loose = pieces.flatMap((piece) => {
            const wanted = Math.round((count * piece.voxels) / voxels);
            if (piece.isSkinned && wanted < 2 && piece.bottom > foot.y - CRUSHED * 3) {
                // It was cut before, so it only has to come loose.
                piece.letGo(this.launch(piece.body, middle, getOptions));
                return [piece];
            }
            const above = cutBelow(piece, foot.y);
            if (!above) {
                solids.remove(piece);
                return [];
            }
            const parts = wanted > 1 ? shatterSolid(above.solid, wanted, random, glow).map((part) => shiftPart(part, above.center)) : [above];
            return solids.divide(piece, parts, ({ center }) => this.launch(piece.locate(center.x, center.y, center.z), middle, getOptions));
        });
        this.placed = [];
        return loose;
    }
    /** How a piece at this place in the world leaves the block. */
    private launch(place: Place, middle: Place, getOptions: Push): Partial<PieceOptions> {
        const { foot, pivot, pose: { dirX, dirZ, sunk }, turning, sinking } = this;
        const hinge = turnVector(fromDirection(0), pivot.x, pivot.y, pivot.z);
        const turnX = dirZ * turning;
        const turnZ = -dirX * turning;
        const rx = place.x - foot.x - hinge.x * VOXEL;
        const ry = place.y - foot.y - hinge.y * VOXEL + sunk;
        const rz = place.z - foot.z - hinge.z * VOXEL;
        const flat = Math.hypot(place.x - middle.x, place.z - middle.z) || 1;
        const options = getOptions({
            x: place.x, y: place.y, z: place.z, outX: (place.x - middle.x) / flat, outZ: (place.z - middle.z) / flat, up: (place.y - foot.y) / (this.height * VOXEL),
        });
        const { vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0 } = options;
        return {
            isHeld: false, ...options, vx: vx * PACE - turnZ * ry, vy: vy * PACE + turnZ * rx - turnX * rz - sinking, vz: vz * PACE + turnX * ry,
            wx: turnX + wx * PACE, wy: wy * PACE, wz: turnZ + wz * PACE,
        };
    }
    private locateCenter(): Place {
        const { pieces, voxels } = this;
        const sum = { x: 0, y: 0, z: 0 };
        for (const { body, voxels: own } of pieces) {
            sum.x += (body.x * own) / voxels;
            sum.y += (body.y * own) / voxels;
            sum.z += (body.z * own) / voxels;
        }
        return sum;
    }
    /** @param divide Parts of a solid for each of the blocks, with centres from that of the solid */
    private split(divide: (solid: Solid, place: Place) => (Part | undefined)[], count = 2): Block[] {
        const { solids } = this.tools;
        const sides = Array.from({ length: count }, (): Placed[] => []);
        for (const [piece, place] of this.placed) {
            const parts = piece.isGone ? [] : divide(piece.members[0].solid, place);
            const present = parts.filter((part): part is Part => !!part);
            const { behind } = piece;
            const added = solids.divide(piece, present, () => ({ behind }));
            added.forEach((one) => {
                const part = present.find(({ solid }) => solid === one.members[0].solid)!;
                sides[parts.indexOf(part)].push([one, { x: place.x + part.center.x, y: place.y + part.center.y, z: place.z + part.center.z }]);
            });
        }
        return sides.map((side) => this.derive(side));
    }
    /** Another block that stands and moves like this one. */
    private derive(placed: readonly Placed[]): Block {
        const block = new Block(this.tools, { ...this.foot }, placed, this.height, this.pivot);
        block.pose = this.pose;
        block.posedAt = this.posedAt;
        block.turning = this.turning;
        block.sinking = this.sinking;
        return block;
    }
}
function whole(solid: Solid): Part {
    return { solid, center: { x: 0, y: 0, z: 0 } };
}
function shiftPart({ solid, center }: Part, { x, y, z }: Place): Part {
    return { solid, center: { x: center.x + x, y: center.y + y, z: center.z + z } };
}
/** What of a piece is above the ground. */
function cutBelow(piece: Piece, ground: number): Part | undefined {
    const { members: [{ solid }], body: { rotation, y } } = piece;
    const floor = (ground - y) / VOXEL;
    const { places } = solid;
    return separate(solid, (voxel) =>
        rotation[3] * places[voxel * 3] + rotation[4] * places[voxel * 3 + 1] + rotation[5] * places[voxel * 3 + 2] > floor)[0];
}
