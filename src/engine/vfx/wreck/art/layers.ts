import { ObjectType } from "@/engine/type/ObjectType";
import type { PlacedImage } from "./shellArt";
/** Animations that a building shows while nothing happens. */
const SLOTS = ["IdleAnim", "SuperAnim", "ActiveAnim", "ActiveAnimTwo", "ActiveAnimThree", "ActiveAnimFour"];
/** A section of the art file. */
export interface ArtSection {
    getString(key: string): string | undefined;
    getNumber(key: string, fallback?: number): number;
    getBool(key: string): boolean;
}
export interface ArtCatalogue {
    hasObject(name: string, type: ObjectType): boolean | undefined;
    getObject(name: string, type: ObjectType): { art: ArtSection };
}
/** One of the picture files that a building consists of. */
export interface Layer {
    imageName: string;
    /** The one that shows damage if left out. */
    frame?: number;
    /** Pixels from the middle of the building to the middle of this picture. */
    right: number;
    down: number;
}
/** The slab in front of a damaged building, the building itself and its dish, crane or flag, whatever is in front last. */
export function readLayers(imageName: string, building: ArtSection, catalogue: ArtCatalogue): Layer[] {
    const slab = building.getString("BibShape");
    return [...(slab ? [slab] : []), imageName].map((name): Layer => ({ imageName: name, right: 0, down: 0 })).concat(SLOTS.flatMap((slot) => {
        const name = building.getString(slot + "Damaged") || building.getString(slot);
        const art = name && catalogue.hasObject(name, ObjectType.Animation) ? catalogue.getObject(name, ObjectType.Animation).art : undefined;
        // Light and smoke have no shadow and are no part of it.
        return art?.getBool("Shadow") ? [{
            imageName: art.getString("Image") || name!, frame: art.getNumber("LoopStart", art.getNumber("Start")),
            right: building.getNumber(slot + "X"), down: building.getNumber(slot + "Y"),
        }] : [];
    }));
}
/** Several pictures as one, the last of them in front. */
export function joinImages(images: readonly PlacedImage[]): PlacedImage {
    const drawn = images.filter(({ imageData }) => Array.from(imageData).some((color) => color));
    if (drawn.length < 2) {
        return drawn[0] ?? images[0];
    }
    const right = Math.min(...drawn.map((image) => image.right));
    const down = Math.min(...drawn.map((image) => image.down));
    const width = Math.max(...drawn.map((image) => image.right + image.width)) - right;
    const height = Math.max(...drawn.map((image) => image.down + image.height)) - down;
    const imageData = new Uint8Array(width * height);
    for (const image of drawn) {
        const corner = image.right - right + (image.down - down) * width;
        for (let i = 0; i < image.imageData.length; i++) {
            const at = corner + (i % image.width) + Math.floor(i / image.width) * width;
            imageData[at] = image.imageData[i] || imageData[at];
        }
    }
    return { right, down, width, height, imageData };
}
