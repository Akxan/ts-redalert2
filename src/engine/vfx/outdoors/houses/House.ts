import * as THREE from "three";
import { weathering } from "@/engine/gfx/weathering/weathering";
import { wearOf } from "@/engine/gfx/weathering/wearOf";
import type { Wear } from "@/engine/gfx/weathering/weathering";
import { BuildStatus } from "@/game/gameobject/Building";
import { VfxRandom } from "../../core/VfxRandom";
import { BuildingState, getBuildingState, type BuildingLooks } from "../../life/BuildingLooks";
import { Exhaust, getBuildingRole } from "../../life/buildingRoles";
import type { Facade, Point } from "../../life/Facade";
import type { LifeBuilding } from "../../life/matchTypes";
import type { ModelPlaces } from "../../core/ModelPlaces";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { readHouse, type Eave, type HouseShape, type Spot, type Window } from "./HouseShape";
import { isModelShape, readModel, type ModelEave } from "./ModelRoof";
/** A place at the edge of a roof. */
export interface EdgePlace {
    readonly eave: Eave;
    /** Number of the column in the edge */
    readonly index: number;
}
/** What a building remembers of the weather, also while nobody looks. */
export interface HouseMemory {
    /** Windows that are broken. Their places are the same in all pictures of the building. */
    readonly broken: Set<Window>;
    /** Sheets and tiles that have come off. */
    lost: number;
    /** 0 to 1, snow that hangs over the edges, one for every few columns of all edges. */
    overhang: Float32Array;
    /** 0 to 1, how long the icicles at the edges of a model are. */
    icicles: number;
    /** When both were looked after last, in seconds of `RoofSnow`. */
    hungAt: number;
    /** Seconds until somebody covers the hole in the roof again. */
    uncovered: number;
    health: number;
}
const memories = new WeakMap<LifeBuilding, HouseMemory>();
const shapes = new WeakMap<object, HouseShape>();
/** Something always sticks to the roof. */
const MOST_SHAKEN = 0.7;
/** Warmth of a power plant that burns nothing. */
const COOL_PLANT = 0.55;
const place = new THREE.Vector3();
/** Columns of an edge that share a lump of snow. */
export const LUMP_COLUMNS = 4;
/** A building on the screen, with everything the weather finds on it. */
export class House {
    readonly wear: Wear;
    readonly memory: HouseMemory;
    /** The same number for the same building, from 0 to 1. */
    readonly chance: number;
    /** 0 to 1, how much the machines in it heat the roof. */
    private readonly heating: number;
    state = BuildingState.Intact;
    facade!: Facade;
    /** First column of the wall that faces right. */
    corner = 0;
    /** Undefined until the picture has been read. Of the model where there is one, see `ModelShape`. */
    shape?: HouseShape;
    seenAt = 0;
    private figure?: ReturnType<ModelPlaces["find"]>;
    /** @param models Undefined in the classic view */
    constructor(readonly building: LifeBuilding, private readonly looks: BuildingLooks, private readonly models?: Pick<ModelPlaces, "find">) {
        const { x, z } = building.position.worldPosition;
        this.wear = wearOf(building).body;
        this.chance = new VfxRandom(Math.round(x * 7 + z * 131)).next();
        const { exhaust, isPlant } = getBuildingRole(building.rules);
        this.heating = exhaust === Exhaust.Steam || exhaust === Exhaust.Smoke ? 1 : isPlant ? COOL_PLANT : 0;
        let memory = memories.get(building);
        if (!memory) {
            memories.set(building, memory = { broken: new Set(), lost: 0, overhang: new Float32Array(0), icicles: 0, hungAt: -Infinity, uncovered: 0, health: this.health });
        }
        this.memory = memory;
        this.look();
    }
    /** 0 to 1, how much of its snow and ice the house has shaken off. The materials read it from `wear` as well. */
    get shaken(): number {
        return this.wear.w % 1;
    }
    set shaken(share: number) {
        this.wear.w = Math.floor(this.wear.w) + Math.min(MOST_SHAKEN, Math.max(0, share));
    }
    /** Whether a model stands there, and no picture. */
    get isSolid(): boolean {
        return !!this.figure;
    }
    /** False from the moment on in which its model is taken down or blown up: what hangs on it must not stay in the air. */
    get isStanding(): boolean {
        const { figure, building: { isSpawned, buildStatus } } = this;
        return !figure || (isSpawned && figure.isVisible && (buildStatus ?? BuildStatus.Ready) === BuildStatus.Ready);
    }
    /**
     * 0 to 1, the snow that lies on the model: what has just been built has none yet, whatever lies around it.
     * @param around On things that have always stood there
     */
    getSnow(around: number): number {
        const snow = this.figure?.snow ?? -1;
        return snow < 0 ? around : Math.min(1, snow);
    }
    /** 0 to 1, the ice on it, see `getSnow`. */
    getIce(around: number): number {
        const { figure } = this;
        return figure && figure.snow >= 0 ? figure.ice : around;
    }
    /** Number of the model for the outline, 0 without one. */
    get id(): number {
        return this.figure?.id ?? 0;
    }
    /** 0 to 1, how warm the roof is. Without power it cools down. */
    get warmth(): number {
        return this.building.poweredTrait?.isPoweredOn() === false ? 0 : this.heating;
    }
    /** 0 to 100 */
    get health(): number {
        return (this.building.healthTrait as { health?: number } | undefined)?.health ?? 100;
    }
    /** 0 to 1 */
    get damage(): number {
        return 1 - this.health / 100;
    }
    /** Finds everything again when the building shows another picture. */
    look(): void {
        const state = getBuildingState(this.building), hadModel = !!this.figure;
        this.figure = this.models?.find(this.building);
        if (state === this.state && this.shape && !this.figure && !hadModel) {
            return;
        }
        if (state !== this.state || !this.facade) {
            this.state = state;
            this.facade = this.looks.getFacade(this.building, state);
            for (this.corner = this.facade.outline.left; this.facade.isLeft(this.corner);) {
                this.corner++;
            }
            this.shape = undefined;
        }
        if (this.figure) {
            this.shape = readModel(this.figure.model, this.figure.state);
            return;
        }
        const { imageName, useTheaterExtension, paletteType, customPaletteName } = this.building.art;
        const { pictures } = this.looks;
        const file = pictures.find(imageName, useTheaterExtension);
        const image = file?.getImage(state < file.numImages / 2 ? state : BuildingState.Intact);
        if (!image) {
            return;
        }
        this.shape = shapes.get(image);
        const map = this.shape ? undefined : weathering.atlas.find(image);
        if (map) {
            const palette = pictures.getPalette(paletteType, customPaletteName);
            this.shape = readHouse(image, map, this.facade, (index) => palette?.getColorAsHex(index) ?? 0x808080, VfxRandom.fromName(imageName));
            shapes.set(image, this.shape);
        }
    }
    /** Any place at the edges, long edges more often. */
    pickEdge(random: VfxRandom): EdgePlace | undefined {
        const eaves = this.shape?.eaves ?? [];
        let index = random.int(0, eaves.reduce((sum, { rows }) => sum + rows.length, 0) - 1);
        for (const eave of eaves) {
            if (index < eave.rows.length) {
                return index < 0 ? undefined : { eave, index };
            }
            index -= eave.rows.length;
        }
        return undefined;
    }
    /** @param below Pixels below the edge */
    placeAtEdge({ eave, index }: EdgePlace, below: number, target: Point): Point {
        if (this.figure && "places" in eave) {
            const { places } = eave as ModelEave, at = index * 3;
            return this.placeOnModel(places[at], places[at + 1] - below * PIXEL_RISE, places[at + 2], target);
        }
        return this.facade.place(eave.left + index, eave.rows[index] + below, target);
    }
    /** @param column Any place along the edge of a model, also between two columns and half a one beyond its ends */
    placeAlong({ places }: ModelEave, column: number, target: Point): Point {
        const first = Math.max(0, Math.min(places.length / 3 - 2, Math.floor(column))), share = column - first, at = first * 3;
        const mix = (axis: number) => places[at + axis] + (places[at + 3 + axis] - places[at + axis]) * share;
        return this.placeOnModel(mix(0), mix(1), mix(2), target);
    }
    /** The direction in which water leaves the roof there, a unit vector in x and z. */
    faceOf({ eave, index }: EdgePlace, target: Point): Point {
        if (this.figure && "places" in eave) {
            const { outX, outZ } = eave as ModelEave;
            return copy(place.set(outX, 0, outZ).applyQuaternion(this.figure.turn), target);
        }
        const isLeft = this.facade.isLeft(eave.left + index);
        target.x = isLeft ? 0 : 1;
        target.y = 0;
        target.z = isLeft ? 1 : 0;
        return target;
    }
    /**
     * A window or a place on the roof.
     * @param below Pixels below it
     */
    placeAt(spot: Spot, below: number, target: Point): Point {
        if (this.figure && "z" in spot) {
            const { x, y, z } = spot as Point;
            return this.placeOnModel(x, y - below * PIXEL_RISE, z, target);
        }
        return this.facade.place(spot.x, spot.y + below, target);
    }
    /** The tip of the mast, or whatever is highest. */
    placeOnTop(target: Point): Point {
        if (this.figure && isModelShape(this.shape)) {
            const { top: { x, y, z } } = this.shape;
            return this.placeOnModel(x, y, z, target);
        }
        const { x, y } = this.facade.outline.highest();
        return this.facade.place(x, y, target);
    }
    /** A place on the roofs. False if none is known. */
    placeOnRoof(random: VfxRandom, target: Point): boolean {
        const { roof = [] } = this.shape ?? {};
        if (!roof.length) {
            return false;
        }
        this.placeAt(random.pick(roof), 0, target);
        return true;
    }
    private placeOnModel(x: number, y: number, z: number, target: Point): Point {
        const { scale, turn, place: origin } = this.figure!;
        return copy(place.set(x, y, z).multiplyScalar(scale).applyQuaternion(turn).add(origin), target);
    }
}
function copy({ x, y, z }: Readonly<Point>, target: Point): Point {
    target.x = x;
    target.y = y;
    target.z = z;
    return target;
}
