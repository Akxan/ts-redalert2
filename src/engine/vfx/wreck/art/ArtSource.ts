import { Matrix4 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { Wounds } from "../../core/ModelPlaces";
import type { VfxWorld } from "../../core/VfxContext";
import type { SourceImage } from "../cut/imageCut";
import { VoxelCloud, type VoxelSection } from "../cut/VoxelCloud";
import { readLayers, type ArtSection, type Layer } from "./layers";
/** The parts of `ObjectArt` that say how something looks. */
export interface ObjectLook {
    imageName: string;
    isVoxel?: boolean;
    noHva?: boolean;
    useTheaterExtension?: boolean;
    paletteType?: number;
    customPaletteName?: string;
    remapable?: boolean;
    /** Of the art file, for buildings that have more than one picture. */
    section?: ArtSection;
    /** Sections of the voxel file that turn. */
    rotors?: readonly RotorLook[];
    /** What the 3D view shows in its place, as it was seen last. Without it the pictures of the game are cut to pieces. */
    figure?: Figure;
    /** What hits had done to it by then. */
    wounds?: Wounds;
}
export interface RotorLook {
    /** Name of the section. */
    name: string;
    /** Around which it turns, in the space of the model. */
    axis: readonly [number, number, number];
}
export interface GamePalette {
    getColorAsHex(index: number): number;
    clone(): GamePalette;
    remap(color: OwnerColor): GamePalette;
}
export interface OwnerColor {
    asHex(): number;
}
export interface ImageFile {
    width: number;
    height: number;
    numImages: number;
    getImage(index: number): SourceImage & { x: number; y: number };
}
/** Pictures of the game. Any of them can be missing in the files of a player. */
export interface ArtSource {
    getPalette(look: Pick<ObjectLook, "paletteType" | "customPaletteName">): GamePalette | undefined;
    /**
     * The sections of a voxel file put together, `name` without extension.
     * @param pick Which sections, all of them if left out
     */
    getModel(name: string, look: ObjectLook, pick?: (section: string) => boolean): VoxelCloud | undefined;
    getImage(look: ObjectLook): ImageFile | undefined;
    /** All pictures of a building, at least the one of `getImage`. */
    getLayers(look: ObjectLook): Layer[];
}
interface ModelFile {
    sections: (VoxelSection & { name: string; transfMatrix: Matrix4; scaleHvaMatrix(matrix: Matrix4): Matrix4 })[];
}
interface PoseFile {
    sections: { getMatrix(frame: number): Matrix4 }[];
}
/** Takes the pictures from the files the match uses. */
export class MatchArt implements ArtSource {
    private poses?: { has(name: string): boolean; get(name: string): PoseFile | undefined };
    constructor(private world: VfxWorld) {
        this.poses = world.voxelAnims;
    }
    getPalette(look: Pick<ObjectLook, "paletteType" | "customPaletteName">): GamePalette | undefined {
        return attempt(() => this.world.theater.getPalette(look.paletteType, look.customPaletteName));
    }
    getModel(name: string, look: ObjectLook, pick: (section: string) => boolean = () => true): VoxelCloud | undefined {
        const { voxels } = this.world;
        const file = name.toLowerCase();
        return attempt(() => {
            if (!voxels?.has(file + ".vxl")) {
                return undefined;
            }
            const model: ModelFile = voxels.get(file + ".vxl");
            const pose = !look.noHva && this.poses?.has(file + ".hva") ? this.poses.get(file + ".hva") : undefined;
            const cloud = VoxelCloud.join(model.sections.flatMap((section, i) => {
                const matrix = pose?.sections[i]?.getMatrix(0);
                return pick(section.name) ? VoxelCloud.fromSection(section, matrix ? section.scaleHvaMatrix(matrix) : section.transfMatrix) : [];
            }));
            return cloud.count ? cloud : undefined;
        });
    }
    getImage(look: ObjectLook): ImageFile | undefined {
        return attempt(() => this.world.imageFinder.tryFind(look.imageName, look.useTheaterExtension));
    }
    getLayers({ imageName, section }: ObjectLook): Layer[] {
        return attempt(() => section && readLayers(imageName, section, this.world.game.art)) ?? [{ imageName, right: 0, down: 0 }];
    }
}
/** Files of players can be broken in any way. An effect then does without them. */
function attempt<T>(read: () => T | undefined): T | undefined {
    try {
        return read();
    }
    catch {
        return undefined;
    }
}
