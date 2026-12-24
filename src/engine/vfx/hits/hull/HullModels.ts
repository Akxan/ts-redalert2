import type { VfxWorld } from "../../core/VfxContext";
import { ArtCache, type Steps } from "../../wreck/art/ArtCache";
import { MatchArt, type ArtSource, type OwnerColor } from "../../wreck/art/ArtSource";
import type { VehicleLook } from "../../wreck/art/WreckArt";
import { VoxelCloud } from "../../wreck/cut/VoxelCloud";
import { getVehicleLook } from "../../wreck/match/describe";
import type { MatchObject } from "../../wreck/match/matchTypes";
import { HullModel } from "./HullModel";
/** Types that may be read at once per second, all others follow in the next frames. */
const TYPES_PER_SECOND = 3;
const MAX_PAINTS = 60;
/** The voxel models of the match as surfaces for marks. A type is read when one of its units is hit for the first time. */
export class HullModels {
    private art: ArtSource;
    private cache = new ArtCache(TYPES_PER_SECOND);
    private paints = new Map<string, Uint32Array | undefined>();
    constructor(world: VfxWorld) {
        this.art = new MatchArt(world);
    }
    update(seconds: number): void {
        this.cache.update(seconds);
    }
    /** Undefined for units that are pictures and while a model is not read yet. */
    find(unit: MatchObject): HullModel | undefined {
        const look = getVehicleLook(unit);
        return look?.isVoxel ? this.cache.get(getKey(look), () => this.read(look)) : undefined;
    }
    /** Colours of a unit as 0xRRGGBB for every number of its palette. */
    getPaint({ art, owner }: MatchObject): Uint32Array | undefined {
        if (!art) {
            return undefined;
        }
        const color = art.remapable === false ? undefined : owner?.color;
        const key = `${art.paletteType}:${art.customPaletteName ?? ""}:${color?.asHex() ?? ""}`;
        if (!this.paints.has(key) && this.paints.size < MAX_PAINTS) {
            this.paints.set(key, this.readPaint(art, color));
        }
        return this.paints.get(key);
    }
    private readPaint(look: NonNullable<MatchObject["art"]>, color: OwnerColor | undefined): Uint32Array | undefined {
        const palette = this.art.getPalette(look);
        const painted = color ? palette?.clone().remap(color) : palette;
        return painted && Uint32Array.from({ length: 256 }, (_, i) => painted.getColorAsHex(i));
    }
    private *read(look: VehicleLook): Steps<HullModel> {
        const body = this.art.getModel(look.imageName, look);
        yield;
        const parts = [look.turretName, look.barrelName]
            .map((name) => name && this.art.getModel(name, look))
            .filter((cloud): cloud is VoxelCloud => !!cloud);
        yield;
        return body && new HullModel(body, parts.length ? VoxelCloud.join(parts) : undefined, look.turretOffset ?? 0);
    }
}
function getKey({ imageName, turretName }: VehicleLook): string {
    return `${imageName}:${turretName ?? ""}`;
}
