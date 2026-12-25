import { PACE } from "@/engine/view3d/things/proportions";
import type { BodyType } from "../../core/BodyPool";
import { Ring, type Area, type GroundZero } from "../../core/GroundZeros";
import type { ObjectLook, OwnerColor } from "../art/ArtSource";
import type { BuildingArt } from "../art/buildingArt";
import { locatePixel, type Footprint } from "../art/footprint";
import type { ShellArt } from "../art/shellArt";
import type { VehicleLook } from "../art/WreckArt";
import type { Fabric } from "../sprites/rubbleSprites";
import type { Glow } from "../solid/paints";
import { scar } from "../solid/Solid";
import { SEEN_MARGIN, type WreckTools } from "../WreckTools";
import { getRazing, getSinge, type Blow } from "./blow";
import { COLLAPSES, type Collapse } from "./building/acts";
import { leaveTrail, sweepAway, tearAway } from "./building/blastActs";
import { BuildingScene } from "./building/BuildingScene";
import { getCollapses, type Purpose } from "./building/fates";
import { pileUp } from "./building/heaps";
import { getDustRow, getFabricTypes, getMaterial } from "./fabric";
import { VOXEL } from "../units";
import { Variety } from "./Variety";
const TILE = 256;
/** Seconds the collapse needs to run through the building. */
const WAVE_SECONDS = 0.34;
/** World units per level of the map. */
const LEVEL = 104.5;
/** A building that is not finished so far has nothing yet that could fall. */
const FINISHED = 0.9;
/** How much further rubble flies that the strongest explosions throw. */
const SWEPT = 4;
/** What shines inside of a building when it is hot. */
const GLOWS: Partial<Record<Collapse, Glow>> = { discharge: "electric", meltdown: "toxic" };
export interface BuildingDeath extends Footprint {
    look?: ObjectLook;
    color?: OwnerColor;
    fabric: Fabric;
    /** Cables and switchgear inside. */
    isPowered: boolean;
    /** The game itself shows a ruin afterwards. */
    leavesRuin: boolean;
    /** Its place if it stands on earth that goes down into a hole after it, see `GroundZeros.burden`. Nothing can stay there then. */
    load?: Area;
    /** False when its own weapon goes off and makes the explosion. */
    hasBlast: boolean;
    /** Model of the gun on top. */
    gun?: VehicleLook;
    /** Degrees as in the match. */
    gunDirection?: number;
    /** What hit it. Without that it just collapses. */
    blow?: Blow;
    /** Name of its type, the same one does not end the same way again and again. */
    type?: string;
    purpose?: Purpose;
}
/** Lets a building fall apart into slabs of its own image, with dust, fires and a heap of rubble. */
export class BuildingCollapse {
    private fates: Variety<Collapse>;
    /** They still stand as they were. */
    private waiting: (() => void)[] = [];
    constructor(private tools: WreckTools) {
        this.fates = new Variety(tools.ctx.random);
    }
    /** Cuts one of them to pieces per frame, because that takes some milliseconds and a bomb can take a whole base. */
    update(): void {
        this.waiting.shift()?.();
    }
    collapse(death: BuildingDeath): void {
        const { ctx, art, schedule } = this.tools;
        if (this.play(death)) {
            return;
        }
        const zero = getRazing(death);
        if (zero) {
            this.raze(death, zero);
            return;
        }
        const { signals, terrain } = ctx;
        const tiles = getTiles(death);
        const x = death.x + death.width / 2;
        const z = death.z + death.depth / 2;
        const { y, look } = death;
        const isSmall = tiles <= 1;
        if (death.hasBlast) {
            signals.blast.emit({ x, y: y + 40, z, power: Math.min(3.2, 0.5 + 0.28 * tiles), kind: "building" });
        }
        const pictures = look && art.getBuilding(look, false);
        const row = look && art.getRow(look, death.color);
        const isSeen = ctx.view.contains(x, y, z, SEEN_MARGIN + tiles * 12);
        if (isSeen) {
            signals.downfall.emit({ x, y, z, what: "house", fabric: death.fabric, size: Math.sqrt(tiles) / 2, seconds: isSmall ? 0.15 : 0.45 });
            if (pictures && row !== undefined) {
                this.dropSlabs(death, pictures, row);
            }
            this.throwRubble(death, tiles, pictures?.fragments, row);
            if (!look?.figure) {
                this.throwGun(death, x, z);
            }
            this.rollDust(death, tiles, isSmall ? 0.05 : 0.35);
            if (death.isPowered) {
                this.throwArcs(death);
            }
            for (let n = isSmall ? 0 : Math.min(4, Math.round(tiles / 3)); n > 0; n--) {
                schedule.after(ctx.random.range(0.15, 1.1), () => {
                    const place = this.pickPlace(death);
                    signals.blast.emit({ x: place.x, y: y + 40, z: place.z, power: ctx.random.range(0.5, 0.9), kind: "building" });
                });
            }
        }
        // The game takes the building off the map after this event.
        schedule.after(isSmall ? 0.15 : 0.45, () => {
            this.leaveRemains(death, tiles);
            death.load && ctx.zeros.relieve(death.load);
            terrain.scorch(x, z, 90 + 60 * Math.sqrt(tiles), 0.6);
        });
    }
    /** The same for one that nobody sees or that cannot be cut to pieces here, near the centre of one of the strongest explosions. */
    private raze(death: BuildingDeath, zero: GroundZero): void {
        const { x, y, z, width, depth, blow } = death;
        const tiles = getTiles(death);
        if (this.tools.ctx.view.contains(x + width / 2, y, z + depth / 2, SEEN_MARGIN + tiles * 12)) {
            this.throwRubble(death, tiles, undefined, undefined, zero);
        }
        if (blow!.ring === Ring.Flat) {
            leaveTrail(this.tools, death, zero);
        }
    }
    /** Takes the building down step by step. False if that is not possible here, then it simply falls to pieces. */
    private play(death: BuildingDeath): boolean {
        const { ctx, art, solids } = this.tools;
        const { x, y, z, width, depth, look, color, blow, type = "", purpose = "hall", fabric } = death;
        const isSeen = ctx.view.contains(x + width / 2, y, z + depth / 2, SEEN_MARGIN + (getTiles(death) + 4) * 12);
        if (!look || !blow || !solids.canShowBuildings || !isSeen || (look.figure && look.figure.built < FINISHED)) {
            return false;
        }
        const shell = keepScars(art.getShell(look, death, fabric), look), zero = getRazing(death);
        const way = shell && !zero ? this.fates.choose(type, getCollapses(blow.cause, purpose, shell.isTower)) : undefined;
        const act = zero ? (scene: BuildingScene) => blow.ring === Ring.Core ? tearAway(scene, zero) : sweepAway(scene, zero) : way && COLLAPSES[way];
        const row = shell && act ? art.takeRow(solids.palette, look, shell.paints, color, way ? GLOWS[way] : undefined) : undefined;
        if (!shell || !act || row === undefined) {
            return false;
        }
        const scene = BuildingScene.create(this.tools, shell, row, { ...death, blow });
        if (!scene) {
            solids.palette.release(row);
            return false;
        }
        this.waiting.push(() => {
            scene.start(act);
            solids.palette.release(row);
        });
        if (!shell.gun && !look.figure) {
            this.throwGun(death, x + width / 2, z + depth / 2);
        }
        if (death.isPowered && way !== "discharge") {
            this.throwArcs(death);
        }
        return true;
    }
    private dropSlabs(death: BuildingDeath, pictures: BuildingArt, row: number): void {
        const { ctx, slabs } = this.tools;
        const { random } = ctx;
        if (!pictures.slabs || death.look?.figure) {
            return;
        }
        const angle = random.next() * Math.PI * 2;
        const waveX = Math.cos(angle);
        const waveZ = Math.sin(angle);
        const middleX = death.x + death.width / 2;
        const middleZ = death.z + death.depth / 2;
        pictures.places.forEach(([right, down], image) => {
            const place = locatePixel(death, right, down);
            const outX = (place.x - middleX) / death.width;
            const outZ = (place.z - middleZ) / death.depth;
            // The collapse runs through the building from one side to the other.
            const delay = 0.04 + WAVE_SECONDS * (0.5 + (outX * waveX + outZ * waveZ) * 0.7) + random.spread(0.06);
            slabs.add({
                sprite: pictures.slabs!, image, row, ...place,
                vx: PACE * outX * random.range(60, 260), vy: PACE * random.range(-60, 130), vz: PACE * outZ * random.range(60, 260),
                delay: Math.max(0.02, delay), material: getMaterial(death.fabric), fragments: pictures.fragments,
            });
        });
    }
    /** @param zero It is thrown away from there */
    private throwRubble(death: BuildingDeath, tiles: number, fragments: BodyType | undefined, row: number | undefined, zero?: GroundZero): void {
        const { ctx, schedule } = this.tools;
        const { random, bodies } = ctx;
        const singe = zero ? 1 : getSinge(death), types = getFabricTypes(this.tools.debris, death.fabric), charred = singe ? getFabricTypes(this.tools.debris, death.fabric, true) : types;
        const ownRow = this.tools.art.getPaintRow(death.color);
        const { x: middleX, z: middleZ } = zero ?? { x: death.x + death.width / 2, z: death.z + death.depth / 2 };
        for (let wave = 0; wave < 3; wave++) {
            schedule.after(wave * 0.16, () => {
                for (let n = ctx.amount((3 + tiles * 1.6) / (1 + wave * 0.5)); n > 0; n--) {
                    const place = this.pickPlace(death);
                    const flat = Math.hypot(place.x - middleX, place.z - middleZ) || 1;
                    const speed = random.range(45, 265) * (zero ? SWEPT : 1);
                    const useImage = fragments && row !== undefined && !singe && random.chance(0.45);
                    bodies.spawn(useImage ? fragments : random.pick(singe && random.chance(singe) ? charred : types), place.x, death.y + random.range(20, 90 * death.levels), place.z,
                        ((place.x - middleX) / flat) * speed, random.range(115, 520), ((place.z - middleZ) / flat) * speed, -1, useImage ? row : ownRow);
                }
            });
        }
        this.throwGlass(death, tiles);
    }
    private throwGun({ gun, gunDirection = 0, color, y, levels }: BuildingDeath, x: number, z: number): void {
        const { ctx: { random }, art, turrets } = this.tools;
        const pictures = gun && art.getGun(gun);
        const row = gun && art.getRow(gun, color);
        if (pictures && row !== undefined) {
            const angle = random.next() * Math.PI * 2;
            const speed = PACE * random.range(110, 280);
            turrets.throwOff({
                art: pictures, row, x, y: y + 60 * levels, z, vx: Math.cos(angle) * speed, vy: PACE * random.range(700, 1050), vz: Math.sin(angle) * speed,
                direction: gunDirection,
            });
        }
    }
    private throwGlass(death: BuildingDeath, tiles: number): void {
        const { ctx, debris } = this.tools;
        const { random, particles } = ctx;
        for (let n = ctx.amount(8 + tiles * 4); n > 0; n--) {
            const place = this.pickPlace(death);
            particles.spawn(debris.glass, place.x, death.y + random.range(30, 80 * death.levels), place.z,
                random.spread(380), random.range(150, 560), random.spread(380));
        }
    }
    /** Dust pressed out from under the falling building in all directions. Rain binds most of it. */
    private rollDust(death: BuildingDeath, tiles: number, delay: number): void {
        const { ctx, schedule, debris } = this.tools;
        const { random, particles, weather } = ctx;
        const x = death.x + death.width / 2;
        const z = death.z + death.depth / 2;
        const row = getDustRow(ctx.palette, death.fabric);
        const sootRow = ctx.palette.row("smoke");
        const size = tiles >= 4 ? 2 : 1;
        for (let wave = 0; wave < 4; wave++) {
            schedule.after(delay + wave * 0.13, () => {
                const dry = 1 - 0.8 * Math.max(weather.wetness, weather.rain);
                const count = ctx.amount(((9 + tiles * 2.4) * dry) / (1 + wave * 0.35));
                const start = random.next() * Math.PI * 2;
                for (let i = 0; i < count; i++) {
                    const angle = start + ((i + random.spread(0.3)) / count) * Math.PI * 2;
                    const dx = Math.cos(angle);
                    const dz = Math.sin(angle);
                    const speed = (330 + 60 * Math.sqrt(tiles)) * random.range(0.6, 1) * (1 - wave * 0.13);
                    particles.spawn(debris.rollingDust, x + dx * death.width * 0.42, death.y + 14, z + dz * death.depth * 0.42,
                        dx * speed, random.range(10, 70), dz * speed, size, random.chance(0.2) ? sootRow : row);
                }
            });
        }
    }
    private throwArcs(death: BuildingDeath): void {
        const { ctx, schedule } = this.tools;
        const { random, kit, palette } = ctx;
        for (let i = 0; i < 3; i++) {
            schedule.after(random.range(0, 1.2), () => {
                const place = this.pickPlace(death);
                kit.burst(kit.spark, ctx.amount(12), place.x, death.y + 60, place.z, 520, 620, 1, palette.row("electric"));
                kit.flash(place.x, death.y + 20, place.z, 260, "electric", 0.12);
            });
        }
    }
    private leaveRemains(death: BuildingDeath, tiles: number): void {
        const { ctx, fires } = this.tools;
        const { random, ground } = ctx;
        pileUp(this.tools, death, (death.levels * LEVEL) / VOXEL, 0);
        for (let n = Math.min(4, Math.round(0.5 + tiles / 3)); n > 0; n--) {
            const { x, z } = this.pickPlace(death);
            if (!ground.isWater(x, z)) {
                const size = tiles > 1 ? random.range(0.7, 1.25) : 0.6;
                fires.add({ x, y: ground.groundY(x, z) + 20, z, size, seconds: random.range(14, 26), isOily: random.chance(0.4) });
            }
        }
    }
    private pickPlace(death: BuildingDeath): { x: number; z: number } {
        const { random } = this.tools.ctx;
        return { x: death.x + death.width * random.range(0.12, 0.88), z: death.z + death.depth * random.range(0.12, 0.88) };
    }
}
/** The marks of the shots are still on the walls when they come down. */
function keepScars(shell: ShellArt | undefined, { figure, wounds }: ObjectLook): ShellArt | undefined {
    return shell && figure && wounds?.marks.length ? { ...shell, whole: { ...shell.whole, solid: scar(shell.whole.solid, wounds.marks) } } : shell;
}
function getTiles({ width, depth }: Footprint): number {
    return (width * depth) / (TILE * TILE);
}
