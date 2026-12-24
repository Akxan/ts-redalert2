import { weathering } from "@/engine/gfx/weathering/weathering";
import { wearOf } from "@/engine/gfx/weathering/wearOf";
import type { Wear } from "@/engine/gfx/weathering/weathering";
import { VfxRandom } from "../../core/VfxRandom";
import { BuildingState, getBuildingState, type BuildingLooks } from "../../life/BuildingLooks";
import { Exhaust, getBuildingRole } from "../../life/buildingRoles";
import type { Facade, Point } from "../../life/Facade";
import type { LifeBuilding } from "../../life/matchTypes";
import { readHouse, type Eave, type HouseShape, type Window } from "./HouseShape";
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
    /** Undefined until the picture has been read. */
    shape?: HouseShape;
    seenAt = 0;
    constructor(readonly building: LifeBuilding, private readonly looks: BuildingLooks) {
        const { x, z } = building.position.worldPosition;
        this.wear = wearOf(building).body;
        this.chance = new VfxRandom(Math.round(x * 7 + z * 131)).next();
        const { exhaust, isPlant } = getBuildingRole(building.rules);
        this.heating = exhaust === Exhaust.Steam || exhaust === Exhaust.Smoke ? 1 : isPlant ? COOL_PLANT : 0;
        let memory = memories.get(building);
        if (!memory) {
            memories.set(building, memory = { broken: new Set(), lost: 0, overhang: new Float32Array(0), uncovered: 0, health: this.health });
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
        const state = getBuildingState(this.building);
        if (state === this.state && this.shape) {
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
        return this.facade.place(eave.left + index, eave.rows[index] + below, target);
    }
    /** The tip of the mast, or whatever is highest. */
    placeOnTop(target: Point): Point {
        const { x, y } = this.facade.outline.highest();
        return this.facade.place(x, y, target);
    }
    /** A place on the roofs. False if none is known. */
    placeOnRoof(random: VfxRandom, target: Point): boolean {
        const { roof = [] } = this.shape ?? {};
        if (!roof.length) {
            return false;
        }
        const { x, y } = random.pick(roof);
        this.facade.place(x, y, target);
        return true;
    }
}
