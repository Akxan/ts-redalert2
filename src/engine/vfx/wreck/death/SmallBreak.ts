import { PACE } from "@/engine/view3d/things/proportions";
import { Ring, type GroundZero } from "../../core/GroundZeros";
import type { VfxRandom } from "../../core/VfxRandom";
import type { ObjectLook, OwnerColor } from "../art/ArtSource";
import { fillBoxes } from "../art/boxes";
import type { Footprint } from "../art/footprint";
import { cutSolid, shatterMassive, shatterSolid } from "../solid/carve";
import { fromDirection, turnVector } from "../solid/rotation";
import { scar, type Part } from "../solid/Solid";
import { VOXEL } from "../units";
import { SEEN_MARGIN, type WreckTools } from "../WreckTools";
import { getRazing, getSinge, type Blow, type Cause } from "./blow";
import { slowDown, sweepOff, throwOut, type Flight } from "./blastThrow";
import { getDustRow, getFabricTypes, getMaterial, type SmallFabric } from "./fabric";
import { throwBoards } from "./throwBoards";
export interface SmallDeath extends Footprint {
    look?: ObjectLook;
    color?: OwnerColor;
    fabric: SmallFabric;
    /** Of a wall: number of the neighbours it is connected to, as in `wallTypes`. */
    links?: number;
    /** "crush" = something drove over it. */
    cause?: Cause | "crush";
    /** What hit it, for those that the strongest explosions take. */
    blow?: Pick<Blow, "zero" | "ring">;
}
/** How the pieces leave their place: world units per second along the ground and up, radians per second. The numbers are meant as `PACE` says. */
interface Kick {
    speed: number;
    up: number;
    turn: number;
    /** Heat of the broken edges, 0 to 1. */
    heat?: number;
}
const KICKS: Record<Cause | "crush", Kick> = {
    shell: { speed: 420, up: 330, turn: 9 },
    bomb: { speed: 640, up: 560, turn: 13 },
    nuke: { speed: 1100, up: 260, turn: 16, heat: 0.7 },
    bullets: { speed: 130, up: 70, turn: 3.5 },
    laser: { speed: 100, up: 130, turn: 3, heat: 1 },
    tesla: { speed: 260, up: 340, turn: 8, heat: 0.8 },
    fire: { speed: 50, up: 10, turn: 2.5, heat: 0.7 },
    toxic: { speed: 60, up: 20, turn: 2.5 },
    sonic: { speed: 340, up: 60, turn: 5 },
    claws: { speed: 170, up: 60, turn: 4 },
    crush: { speed: 190, up: 30, turn: 5 },
};
/** Pieces of a wall across one tile, and voxels that each of them has at least. */
const PIECES: Record<SmallFabric, number> = { concrete: 6, steel: 5, wood: 7, sand: 9 };
const PIECE_VOXELS = 90;
/** Share of the height at which a pole breaks that is pushed over, and world units above the ground where shots meet it. */
const STUMP = 0.16;
const SHOT_AT = [62, 112] as const;
const HIGHEST = 0.6;
/** So many times higher than wide is a pole. */
const SLENDER = 1.6;
/** The strongest explosions tear it out and break it in the middle, into a few black pieces: they take many things at once. */
const TORN = 0.5;
const BLACK = 0.85;
const TORN_PIECES = 3;
/** Walls, fences and lamps: they break where they stand, without a fire or a collapse. */
export class SmallBreak {
    constructor(private tools: WreckTools) { }
    /** `dirX, dirZ` is the way it was pushed over. */
    crumble(death: SmallDeath, dirX: number, dirZ: number): void {
        const { ctx, art, debris } = this.tools;
        const { random, bodies, kit, weather, ground, signals, palette } = ctx;
        const { y, look, fabric } = death;
        const x = death.x + death.width / 2;
        const z = death.z + death.depth / 2;
        if (!ctx.view.contains(x, y, z, SEEN_MARGIN)) {
            return;
        }
        const isBurnt = getSinge(death) > 0, zero = getRazing(death), { speed, up } = KICKS[death.cause ?? "shell"];
        const isInBoards = fabric === "wood" && !zero && !isBurnt && throwBoards(this.tools, look, dirX, dirZ, speed, up);
        const isInPieces = isInBoards || this.breakUp(death, dirX, dirZ);
        const pictures = look && !isBurnt ? art.getBuilding(look, true) : undefined;
        const row = look && art.getRow(look, death.color);
        const height = Math.min(260, Math.max(30, death.levels * 60));
        // A thing that shows its own boards needs no others, only splinters.
        const types = fabric === "sand" ? [] : isInBoards ? [debris.splinter] : getFabricTypes(debris, fabric, isBurnt);
        for (let n = ctx.amount(isInPieces ? 4 : 8); n > 0; n--) {
            const ofImage = pictures?.fragments && row !== undefined && !isInBoards && (n > 3 || !types.length);
            const type = ofImage ? pictures.fragments : types.length ? random.pick(types) : undefined;
            if (type && zero) {
                const at = { x: x + random.spread(80), z: z + random.spread(80) }, { vx, vy, vz } = blast(zero, at, random, random.next());
                bodies.spawn(type, at.x, y + random.range(10, height), at.z, vx, vy, vz, -1, ofImage ? row : -1);
            }
            else if (type) {
                bodies.spawn(type, x + random.spread(80), y + random.range(10, height), z + random.spread(80),
                    dirX * random.range(35, 175) + random.spread(75), random.range(60, 245), dirZ * random.range(35, 175) + random.spread(75),
                    -1, ofImage ? row : -1);
            }
        }
        const dust = getDustRow(palette, fabric);
        const dry = 1 - 0.8 * weather.wetness;
        kit.burst(kit.dust, ctx.amount((fabric === "sand" ? 8 : 5) * dry), x, y + 16, z, 190, 90, 1, dust);
        if (fabric === "sand") {
            kit.burst(kit.chip, ctx.amount(9), x, y + 20, z, 220, 340, 1, dust);
        }
        signals.clatter.emit({ x, y, z, speed: 500, material: getMaterial(fabric), surface: ground.surfaceAt(x, z, y), size: 2, thing: fabric === "sand" ? "sandbag" : undefined });
    }
    /** Takes the thing itself to pieces. The lower ones stay where they are. False without a picture or on slow devices. */
    private breakUp(death: SmallDeath, dirX: number, dirZ: number): boolean {
        const { solids, art, ctx: { random } } = this.tools;
        const { look, color, fabric, links, cause = "shell" } = death, zero = getRazing(death);
        if (!look || !solids.canShowBuildings || (zero && solids.room < TORN_PIECES)) {
            return false;
        }
        const { figure } = look;
        const wall = figure || links !== undefined ? art.getWall(look, links ?? 0, fabric) : undefined;
        const shell = wall || fabric === "sand" ? undefined : art.getShell(look, death, fabric);
        const { whole, paints, height } = wall ?? shell ?? {};
        const row = paints && art.takeRow(solids.palette, look, paints, color);
        if (!whole || !height || row === undefined) {
            return false;
        }
        const { speed, up, turn, heat = 0 } = KICKS[cause];
        const wanted = Math.max(2, Math.min(zero ? TORN_PIECES : PIECES[fabric], Math.round(whole.solid.size / PIECE_VOXELS)));
        const isPushed = cause === "crush" || cause === "bomb" || cause === "nuke" || cause === "sonic";
        const stumpAt = (zero ? TORN * height : isPushed ? STUMP * height : Math.min(HIGHEST * height, random.range(...SHOT_AT) / VOXEL)) - whole.center.z;
        const glow = heat * 230;
        // The marks of the shots before stay on its pieces.
        const solid = figure && look.wounds?.marks.length ? scar(whole.solid, look.wounds.marks) : whole.solid, { half } = solid;
        const isPole = figure ? half[2] > SLENDER * Math.max(half[0], half[1]) : shell?.isTower;
        const parts = isPole ? cutSolid(solid, { x: 0, y: 0, z: 1, distance: stumpAt, ragged: 1.5, glow }, random).filter((part): part is Part => !!part)
            : wall ? shatterMassive(solid, fillBoxes(wall.boxes, wall.middle, whole), wall.inside, wanted, random, glow)
            : shatterSolid(solid, wanted, random, glow);
        const rotation = fromDirection(0);
        // The model stands where the 3D view has it, a picture in the middle of its footprint.
        const foot = figure?.place ?? { x: death.x + death.width / 2, y: death.y, z: death.z + death.depth / 2 };
        const isWood = fabric === "wood";
        const aside = PACE * speed * 0.25, sway = PACE * turn * 0.2;
        solids.makeRoom(parts.length);
        for (const { solid, center } of parts) {
            const place = turnVector(rotation, whole.center.x + center.x, whole.center.y + center.y, whole.center.z + center.z);
            const top = Math.min(1, place.y / height);
            // Whatever is higher finds less that holds it.
            const kick = PACE * (0.1 + 0.9 * top * top) * random.range(0.6, 1.25);
            const at = { x: foot.x + place.x * VOXEL, y: foot.y + place.y * VOXEL, z: foot.z + place.z * VOXEL };
            solids.palette.share(row);
            solids.add({
                members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: rotation.slice(), material: getMaterial(fabric), ...at, ...zero ? blast(zero, at, random, top) : {
                    vx: dirX * speed * kick + random.spread(aside), vy: up * kick, vz: dirZ * speed * kick + random.spread(aside),
                    wx: dirZ * turn * kick + random.spread(sway), wy: random.spread(sway), wz: -dirX * turn * kick + random.spread(sway),
                },
                friction: 0.7, bounce: isWood ? 0.3 : 0.15, heat, soot: zero ? BLACK : Math.max(getSinge(death), Math.min(1, heat * 0.3 + (figure?.soot ?? 0))), rust: figure?.rust, mud: figure?.mud, cover: figure,
                burn: isWood && heat ? random.range(1.5, 4) : 0, keep: figure ? random.range(40, 75) : random.range(10, 17),
            });
        }
        solids.palette.release(row);
        return true;
    }
}
/** How that throws a piece of it. @param top 0 = from the ground, 1 = from its top */
function blast(zero: GroundZero, at: { x: number; z: number }, random: VfxRandom, top: number): Flight {
    return slowDown(zero.ringAt(at.x, at.z) === Ring.Core ? throwOut(zero, at, random, random.range(40, 700), random.range(1, 5))
        : sweepOff(zero, at, random, 0.5 + 0.5 * top, random.range(40, 170), random.range(0.6, 2.4)));
}
