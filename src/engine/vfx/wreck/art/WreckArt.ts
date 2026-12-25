import type { Figure } from "@/engine/view3d/model/Figure";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { BodyType } from "../../core/BodyPool";
import { burnt } from "../../core/pieces/LoosePiece";
import type { SpriteRef } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import { VoxelCloud } from "../cut/VoxelCloud";
import { HULL_PIECES, WALL_PIECES, type DebrisTypes } from "../pieces/DebrisTypes";
import { skinHull, type HullArt } from "../skin/hullSkin";
import { getTurretNumber, skinMachine } from "../skin/machineSkin";
import { skinMassive } from "../skin/massiveSkin";
import { skinShell } from "../skin/shellSkin";
import type { Core, Glow, PaintSet, SolidPalette } from "../solid/paints";
import type { SmallFabric } from "../death/fabric";
import type { Fabric } from "../sprites/rubbleSprites";
import { ArtCache, type Steps } from "./ArtCache";
import type { ArtSource, ImageFile, ObjectLook, OwnerColor } from "./ArtSource";
import { AtlasShare } from "./AtlasShare";
import { cutBuilding, getBattleWornFrame, type BuildingArt } from "./buildingArt";
import type { Footprint } from "./footprint";
import { GamePalettes } from "./GamePalettes";
import { cutDeck } from "./deckArt";
import { joinImages } from "./layers";
import { cutMachine, type MachineArt } from "./machineArt";
import type { MassiveArt } from "./massiveArt";
import { cutRobot } from "./robotArt";
import { cutShell, type PlacedImage, type ShellArt } from "./shellArt";
import { cutTree, type TreeArt } from "./treeArt";
import { cutWall } from "./wallArt";
import { VOXEL } from "../units";
import { cutImageVehicle, cutTurret, cutVehicle, HULL_SIDES, type TurretArt, type VehicleArt } from "./vehicleArt";
export { VOXEL };
/** What shows where a building breaks. */
const CORES: Record<SmallFabric, Core> = { concrete: "stone", steel: "metal", wood: "wood", sand: "wood" };
/** Pixels of the atlas for pictures of the game, about a third of it. */
const ATLAS_SHARE = 1500000;
export interface VehicleLook extends ObjectLook {
    /** File names without extension, looked up only for voxel models. */
    turretName?: string;
    barrelName?: string;
    /** World units towards the front. */
    turretOffset?: number;
    /** Only of vehicles that are pictures. */
    stance?: Stance;
}
/** Which picture shows a vehicle standing still. */
export interface Stance {
    /** The first one of the first direction. */
    start: number;
    /** So many for each direction, one direction after the other. */
    frames: number;
    directions: number;
    /** Number of the direction in which it stands. */
    direction: number;
}
/** Pieces of the pictures of the game, cut when they are needed for the first time. */
export class WreckArt {
    private cache: ArtCache;
    private palettes: GamePalettes;
    private share: AtlasShare;
    constructor(private ctx: VfxContext, private source: ArtSource, private debris: DebrisTypes, perSecond: number) {
        this.cache = new ArtCache(perSecond);
        this.palettes = new GamePalettes(ctx.palette, source);
        this.share = new AtlasShare(ctx.sprites, ATLAS_SHARE);
    }
    set typesPerSecond(count: number) {
        this.cache.perSecond = count;
    }
    /** Palette row for everything cut out of this picture. */
    getRow(look: ObjectLook, color?: OwnerColor): number | undefined {
        return this.palettes.getRow(look, color);
    }
    /** Palette row for drawn plates of this owner, -1 without one. */
    getPaintRow(color?: OwnerColor): number {
        return this.palettes.getPaintRow(color);
    }
    /** @param isSolid Also as something that can be taken to pieces */
    prepareVehicle(look: VehicleLook, isSolid: boolean): void {
        this.cache.prepare(getVehicleKey(look), () => this.cutVehicle(look));
        if (look.figure?.model.def.kind === "ship") {
            this.cache.prepare(...this.planShip(look.figure));
        }
        else if (isSolid) {
            this.cache.prepare(...this.planMachine(look));
        }
    }
    /** The hull of a ship as something that can break. Only the 3D view has one. */
    getShip({ figure }: ObjectLook): HullArt | undefined {
        return figure && this.cache.get(...this.planShip(figure), true);
    }
    getVehicle(look: VehicleLook): VehicleArt | undefined {
        return this.cache.get(getVehicleKey(look), () => this.cutVehicle(look));
    }
    /** Only if it was cut before. */
    findVehicle(look: VehicleLook): VehicleArt | undefined {
        return this.cache.peek(getVehicleKey(look));
    }
    /** The solid parts of a vehicle. Cheap enough to be made when they are needed. */
    getMachine(look: VehicleLook): MachineArt | undefined {
        return this.cache.get(...this.planMachine(look), true);
    }
    /** Row in the palette of the solids, has to be given back with `release`. */
    takeRow(palette: SolidPalette, look: VehicleLook, paints: PaintSet, color?: OwnerColor, glow?: Glow): number | undefined {
        if (look.figure) {
            // A model brings its own colours, all it needs is whose it is.
            return palette.take(`skin:${paints.core}:${color?.asHex()}`, paints, () => 0, glow, color?.asHex());
        }
        const getColor = this.palettes.getColors(look, color);
        const owner = look.remapable ? color?.asHex() : "";
        return getColor && palette.take(`${getVehicleKey(look)}:${owner}`, paints, getColor, glow);
    }
    prepareShell(look: ObjectLook, footprint: Footprint, fabric: Fabric): void {
        this.cache.prepare(...this.planShell(look, footprint, fabric));
        this.cache.prepare("fragments:" + look.imageName, () => this.cutBuilding(look, true));
    }
    /** A building as a hollow thing that can be taken to pieces. */
    getShell(look: ObjectLook, footprint: Footprint, fabric: Fabric): ShellArt | undefined {
        return this.cache.get(...this.planShell(look, footprint, fabric));
    }
    /**
     * A piece of a wall or a fence that can be taken to pieces. Small enough to be cut when it is needed.
     * @param links Number of the neighbours it is connected to
     */
    getWall(look: ObjectLook, links: number, fabric: SmallFabric): MassiveArt | undefined {
        const { figure } = look;
        if (figure) {
            return this.cache.get(...this.planMassive(figure, fabric, figure.place), true);
        }
        return this.cache.get(`wall:${look.imageName}:${links}`, () => this.cutWall(look, links, fabric), true);
    }
    /**
     * A piece of a bridge that can be taken to pieces.
     * @param footprint On the ground below it
     * @param right, down Where the game puts the middle of the picture, in pixels from the north corner of the footprint
     */
    getSolidDeck(look: ObjectLook, frame: number, footprint: Footprint, right: number, down: number, fabric: Fabric): MassiveArt | undefined {
        const { figure } = look;
        if (figure) {
            const { x, y, z, width, depth } = footprint;
            return this.cache.get(...this.planMassive(figure, fabric, { x: x + width / 2, y, z: z + depth / 2 }));
        }
        return this.cache.get(`solid deck:${look.imageName}:${frame}`, () => this.cutSolidDeck(look, frame, footprint, right, down, fabric));
    }
    /** Small pieces of the picture of a building. */
    getFragments(look: ObjectLook): BodyType | undefined {
        return this.cache.get("fragments:" + look.imageName, () => this.cutBuilding(look, true), true)?.fragments;
    }
    /** Burnt remains of a vehicle. The first call starts to draw them, they are ready a few frames later. */
    getHull(look: VehicleLook, direction: number, hasTurret: boolean): SpriteRef | undefined {
        const vehicle = this.findVehicle(look);
        if (!vehicle) {
            return undefined;
        }
        const side = Math.round((((direction % 360) + 360) % 360) / (360 / HULL_SIDES)) % HULL_SIDES;
        const keepsTurret = hasTurret && !!vehicle.turret;
        const type = `hull:${getVehicleKey(look)}:${side}:${keepsTurret}`;
        this.cache.prepare(type, () => vehicle.cutHull(side, keepsTurret));
        return this.cache.peek(type);
    }
    /** Gun on top of a building, `look.imageName` is its model. */
    getGun(look: VehicleLook): TurretArt | undefined {
        return this.cache.get("gun:" + look.imageName, () => this.cutGun(look));
    }
    prepareBuilding(look: ObjectLook, isSmall: boolean): void {
        this.cache.prepare("building:" + look.imageName, () => this.cutBuilding(look, isSmall));
    }
    getBuilding(look: ObjectLook, isSmall: boolean): BuildingArt | undefined {
        return this.cache.get("building:" + look.imageName, () => this.cutBuilding(look, isSmall));
    }
    /** A piece of a bridge. The files of high bridges hold pictures for both directions. */
    getDeck(look: ObjectLook, frame: number): BuildingArt | undefined {
        const name = `${look.imageName}:${frame}`;
        return this.cache.get("deck:" + name, () => this.cutBuilding(look, false, name, frame));
    }
    getTree(look: ObjectLook): TreeArt | undefined {
        return this.cache.get("tree:" + look.imageName, () => this.cutTree(look), true);
    }
    update(seconds: number): void {
        this.cache.update(seconds);
    }
    /** Name of the solid parts of a vehicle in the cache, and how they are cut: out of its model in the 3D view, or else out of its pictures. */
    private planMachine(look: VehicleLook): [string, () => Steps<MachineArt>] {
        const { figure } = look, { isPlain } = this;
        if (!figure) {
            return [getMachineKey(look), () => this.cutSolid(look)];
        }
        const { model } = figure, scale = Math.round(figure.scale * 20) / 20, turret = getTurretNumber(figure);
        return [`skin:${model.name}:${turret}:${scale}:${isPlain}`, () => skinMachine(model, { scale, turret, isPlain })];
    }
    private planShip({ model, scale }: Figure): [string, () => Steps<HullArt>] {
        const { isPlain } = this;
        return [`hull skin:${model.name}:${scale}:${isPlain}`, () => skinHull(model, { scale, isPlain })];
    }
    private planShell(look: ObjectLook, footprint: Footprint, fabric: Fabric): [string, () => Steps<ShellArt>] {
        const { figure } = look, { isPlain } = this, { width, depth } = footprint;
        if (!figure) {
            return ["shell:" + look.imageName, () => this.cutShell(look, footprint, fabric)];
        }
        // Doors and windows that somebody has opened are no reason to cut it anew.
        const model = figure.model.whole ?? figure.model;
        return [`shell skin:${model.name}:${width}:${depth}:${isPlain}`, () => skinShell(model, { footprint: { width, depth }, core: CORES[fabric], isPlain })];
    }
    /** @param foot Middle of its footprint on the ground */
    private planMassive({ model, state, place, scale }: Figure, fabric: SmallFabric, foot: { x: number; y: number; z: number }): [string, () => Steps<MassiveArt>] {
        const { isPlain } = this, { whole = model } = model;
        const offset = [(foot.z - place.z) / VOXEL, (foot.x - place.x) / VOXEL, (place.y - foot.y) / VOXEL] as const;
        return [`massive skin:${model.name}:${state}:${offset.map(Math.round)}:${isPlain}`,
            () => skinMassive(whole, { state, offset, scale, core: CORES[fabric], isPlain })];
    }
    /** Weak devices show only the large shapes of all models. */
    private get isPlain(): boolean {
        return this.ctx.quality.tier <= EffectsQuality.Low;
    }
    private *cutVehicle(look: VehicleLook): Steps<VehicleArt> {
        const shades = this.palettes.getShades(look);
        if (!shades) {
            return undefined;
        }
        const createBodies = (sprite: SpriteRef) => this.createChunkBodies(sprite);
        if (!look.isVoxel) {
            const file = this.source.getImage(look);
            return file && cutImageVehicle(look.imageName, file, shades, this.share, createBodies);
        }
        const hull = this.source.getModel(look.imageName, look);
        yield;
        const turret = this.getTurretModel(look);
        yield;
        return hull && (yield* cutVehicle(getVehicleKey(look), { hull, turret }, shades, this.share, createBodies));
    }
    private *cutSolid(look: VehicleLook): Steps<MachineArt> {
        return look.isVoxel ? yield* this.cutMachine(look) : look.stance && (yield* this.cutRobot(look, look.stance));
    }
    private *cutMachine(look: VehicleLook): Steps<MachineArt> {
        const { source } = this;
        const { imageName, rotors = [] } = look;
        const hull = source.getModel(imageName, look, (section) => rotors.every(({ name }) => name !== section));
        yield;
        const turret = this.getTurretModel(look);
        const turning = rotors.flatMap(({ name, axis }) => {
            const cloud = source.getModel(imageName, look, (section) => section === name);
            return cloud ? [{ cloud, axis }] : [];
        });
        const getColor = this.palettes.getColors(look);
        return hull && getColor && (yield* cutMachine(getVehicleKey(look), { hull, turret, rotors: turning }, getColor));
    }
    private *cutRobot(look: VehicleLook, { start, frames, directions, direction }: Stance): Steps<MachineArt> {
        const file = this.source.getImage(look);
        const getColor = this.palettes.getColors(look);
        const pictures = Array.from({ length: directions }, (_, i) => start + frames * i);
        return file && getColor && pictures.every((frame) => frame < file.numImages)
            ? yield* cutRobot(getVehicleKey(look), file, pictures, direction, getColor) : undefined;
    }
    private *cutShell(look: ObjectLook, footprint: Footprint, fabric: Fabric): Steps<ShellArt> {
        const getColor = this.palettes.getColors(look);
        const images = this.source.getImage(look) ? this.source.getLayers(look).flatMap(({ imageName, frame, right, down }) => {
            const file = this.source.getImage({ ...look, imageName });
            return file ? [placeImage(file, Math.min(frame ?? getBattleWornFrame(file), file.numImages - 1), right, down)] : [];
        }) : [];
        return getColor && images.length ? yield* cutShell(look.imageName, joinImages(images), footprint, CORES[fabric], getColor) : undefined;
    }
    private *cutSolidDeck(look: ObjectLook, frame: number, footprint: Footprint, right: number, down: number, fabric: Fabric): Steps<MassiveArt> {
        const file = this.source.getImage(look);
        const getColor = this.palettes.getColors(look);
        return file && getColor && (yield* cutDeck(look.imageName, placeImage(file, Math.min(frame, file.numImages - 1), right, down), footprint, CORES[fabric], getColor));
    }
    private *cutWall(look: ObjectLook, links: number, fabric: SmallFabric): Steps<MassiveArt> {
        const file = this.source.getImage(look);
        const getColor = this.palettes.getColors(look);
        return file && getColor && (yield* cutWall(look.imageName, file, links, CORES[fabric], getColor));
    }
    private *cutGun(look: VehicleLook): Steps<TurretArt> {
        const shades = this.palettes.getShades(look);
        const gun = this.getTurretModel(look);
        return shades && gun && (yield* cutTurret(look.imageName, gun, shades, this.share));
    }
    private *cutTree(look: ObjectLook): Steps<TreeArt> {
        const file = this.source.getImage(look);
        const palette = this.source.getPalette(look);
        return file && palette && cutTree(look.imageName, file, palette, this.share);
    }
    private getTurretModel(look: VehicleLook): VoxelCloud | undefined {
        const parts = [look.turretName, look.barrelName]
            .map((name) => name && this.source.getModel(name, look))
            .filter((cloud): cloud is VoxelCloud => !!cloud);
        const turret = parts.length ? VoxelCloud.join(parts) : undefined;
        turret?.move((look.turretOffset ?? 0) / VOXEL, 0, 0);
        return turret;
    }
    private createChunkBodies(sprite: SpriteRef): { cold: BodyType; burning: BodyType } {
        const options = { radius: 44, weight: 1.4, bounce: 0.24, friction: 0.55, models: HULL_PIECES };
        return {
            cold: this.debris.create({ sprite, palette: 0, material: "metal" }, options),
            burning: this.debris.create({ sprite, palette: 0, material: "metal", hot: true }, { ...options, trail: this.debris.fire, models: burnt(HULL_PIECES) }),
        };
    }
    private *cutBuilding(look: ObjectLook, isSmall: boolean, name: string = look.imageName, frame?: number): Steps<BuildingArt> {
        const shades = this.palettes.getShades(look);
        const file = this.source.getImage(look);
        return shades && file && (yield* cutBuilding(name, file, { isSmall, frame }, shades, this.share, (sprite) =>
            this.debris.create({ sprite, palette: 0, material: "stone" }, { radius: 34, weight: 1.2, bounce: 0.22, friction: 0.6, models: WALL_PIECES })));
    }
}
/** One image of a file and where it is, `right` and `down` is the place of the middle of the file. */
function placeImage(file: ImageFile, index: number, right = 0, down = 0): PlacedImage {
    const { x, y, width, height, imageData } = file.getImage(index);
    return { width, height, imageData, right: right + x - Math.floor(file.width / 2), down: down + y - Math.floor(file.height / 2) };
}
/** Some vehicles have one of several turrets. */
function getVehicleKey({ imageName, turretName }: VehicleLook): string {
    return `vehicle:${imageName}:${turretName ?? ""}`;
}
/** A robot is cut out of the picture that shows it, so there is one for every direction. */
function getMachineKey(look: VehicleLook): string {
    return `machine:${getVehicleKey(look)}:${look.stance?.direction ?? ""}`;
}
