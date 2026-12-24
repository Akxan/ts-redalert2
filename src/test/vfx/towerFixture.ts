import type { MatchObject } from '@/engine/vfx/combat/matchTypes';
import type { Point } from '@/engine/vfx/combat/Shot';
import type { PictureFile } from '@/engine/vfx/life/Pictures';
import { createObject } from './combatFixture';

const PIXEL_RISE = 104.51 / 15;
const CANVAS = { width: 240, height: 400 };
/** A slim tower in the middle of 2 x 2 tiles. Pixels are counted from the north corner of the foundation. */
export const TOWER = { position: { x: 1408 + 128, y: 0, z: 1408 + 128 }, halfWidth: 10, top: -120, bottom: 36, levels: 10 };

/** @param isWall Leaves out columns of the tower */
export function createPictureFile(isWall: (x: number, y: number) => boolean = () => true): PictureFile {
    const { halfWidth, top, bottom } = TOWER;
    const width = 2 * halfWidth + 1;
    const height = bottom - top + 1;
    const imageData = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            imageData[x + y * width] = isWall(x - halfWidth, y + top) ? 40 : 0;
        }
    }
    const image = { x: CANVAS.width / 2 - halfWidth, y: CANVAS.height / 2 + top, width, height, imageData };
    return { ...CANVAS, numImages: 2, getImage: () => image };
}
export function createTower(art: object = {}): MatchObject {
    const { x, y, z } = TOWER.position;
    return createObject('building', [x, y, z], {
        rules: { techLevel: 2 }, art: { imageName: 'TOWER', useTheaterExtension: false, foundation: { width: 2, height: 2 }, height: TOWER.levels, ...art },
    } as object);
}
/** Pixels on the screen from the north corner of the tower. */
export function toScreen({ x, y, z }: Readonly<Point>): { x: number; y: number } {
    const right = x - TOWER.position.x + 256;
    const front = z - TOWER.position.z + 256;
    return { x: ((right - front) / 256) * 30, y: ((right + front) / 256) * 15 - y / PIXEL_RISE };
}
