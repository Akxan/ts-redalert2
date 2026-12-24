import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { toPlace, type Place } from "../../weather/places";
const TILE = 256;
/** The front lies somewhere behind the upper edge of the usual view, up to this angle to both sides. */
const REACH = 1.2;
/** A camera that looks along the ground sees nothing of the ways towards it. */
const LEAST_TILT = 0.02;
/** On the screen, y up. */
export interface Direction {
    x: number;
    y: number;
}
/** The side of the map from which one sees and hears the front. It stays the same for the whole match. */
export class Horizon {
    /** Unit vector on the map. */
    readonly x: number;
    readonly z: number;
    private place: Place = { x: 0, z: 0 };
    constructor(private ctx: VfxContext) {
        const angle = Math.PI * 1.25 + ctx.random.spread(REACH);
        this.x = Math.cos(angle);
        this.z = Math.sin(angle);
    }
    /**
     * A place seen from the middle of the view.
     * @param tiles Distance towards the front
     * @param aside Distance to the right of it
     */
    locate(tiles: number, aside: number): Place {
        const { view } = this.ctx;
        const { place, x, z } = this;
        toPlace(view.centerX, view.centerY, place);
        place.x += (x * tiles - z * aside) * TILE;
        place.z += (z * tiles + x * aside) * TILE;
        return place;
    }
    /** Direction of the front on the screen, y up, whichever way the camera looks. */
    project(target: Direction): void {
        const { x, z } = this;
        const axes = this.ctx.source.scene.camera.matrixWorld.elements;
        const right = x * axes[0] + z * axes[2];
        const up = x * axes[4] + z * axes[6];
        const length = Math.hypot(right, up) || 1;
        target.x = right / length;
        target.y = up / length;
    }
    /** The way over the ground that one sees as so many pixels to the right and upwards. */
    toGround(right: number, up: number): Place {
        const axes = this.ctx.source.scene.camera.matrixWorld.elements;
        const rise = up / Math.max(LEAST_TILT, axes[4] ** 2 + axes[6] ** 2);
        return { x: (axes[0] * right + axes[4] * rise) * PIXEL_IN_WORLD, z: (axes[2] * right + axes[6] * rise) * PIXEL_IN_WORLD };
    }
    /** The ground so many pixels to the right of the middle of the view and above it. */
    look(right: number, up: number): Place {
        const { view } = this.ctx;
        const middle = toPlace(view.centerX, view.centerY);
        const way = this.toGround(right, up);
        return { x: middle.x + way.x, z: middle.z + way.z };
    }
}
