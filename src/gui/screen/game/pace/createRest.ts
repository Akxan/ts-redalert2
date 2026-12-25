import { PictureRest, type Stillness } from "@/engine/gfx/PictureRest";
interface Scene {
    camera: { position: { x: number; y: number; z: number }; zoom: number };
    rig: { version: number };
}
/** Leaves out pictures of a match in which nothing changes, or that lies behind a menu. The view may still move. */
export function createRest(findScene: () => Scene | undefined, findStillness: () => Stillness): PictureRest {
    const rest = new PictureRest(window, findStillness, () => {
        const scene = findScene();
        if (!scene) {
            return 0;
        }
        const { camera: { position, zoom }, rig } = scene;
        return position.x + position.y * 3 + position.z * 7 + zoom * 1e5 + rig.version * 1e3;
    });
    rest.init();
    return rest;
}
