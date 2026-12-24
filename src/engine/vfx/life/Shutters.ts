import * as THREE from "three";
import type { PlacedModel } from "../core/ModelPlaces";
import type { VfxContext } from "../core/VfxContext";
import { BuildingState, type BuildingLooks } from "./BuildingLooks";
import type { Facade, Point } from "./Facade";
import type { GameImage } from "./ImageOutline";
import type { LifeTypes } from "./LifeTypes";
import type { LifeBuilding } from "./matchTypes";
import type { Schedule } from "./Schedule";
type Place = Pick<Point, "x" | "y">;
const MAX_SHUTTERS = 9;
const MIN_SHUTTERS = 2;
const CELL = 10;
/** Pixels of a cell that have to change to make it a window. */
const MIN_CHANGES = 8;
const point: Point = { x: 0, y: 0, z: 0 };
/** Soldiers move into a house: one window after the other is slammed and barred. */
export class Shutters {
    private windows = new Map<string, Place[]>();
    constructor(private ctx: VfxContext, private types: LifeTypes, private looks: BuildingLooks, private schedule: Schedule) { }
    slam(building: LifeBuilding): void {
        const { random, particles, models } = this.ctx, most = Math.max(MIN_SHUTTERS, this.ctx.amount(MAX_SHUTTERS));
        const model = models.find(building);
        if (model) {
            this.slamOnModel(model, most);
            return;
        }
        const facade = this.looks.getFacade(building, BuildingState.Occupied);
        const places = this.findWindows(building, facade).slice(0, most);
        places.forEach(({ x, y }, i) => this.schedule.after(i * 0.09 + random.range(0, 0.05), () => {
            facade.place(x, y, point);
            const { x: px, y: py, z: pz } = point;
            particles.spawn(this.types.shutter, px, py, pz);
            this.schedule.after(0.13, () => this.bang(px, py, pz));
        }));
    }
    /** The model puts up its own bars, only what they do to the wall is missing. */
    private slamOnModel(model: PlacedModel, most: number): void {
        for (let i = Math.min(most, model.count("window")) - 1; i >= 0; i--) {
            this.schedule.after(i * 0.09 + this.ctx.random.range(0, 0.05), () => {
                const at = model.locate("window", new THREE.Vector3(), i);
                if (at) {
                    this.bang(at.x, at.y, at.z);
                }
            });
        }
    }
    private bang(x: number, y: number, z: number): void {
        const { random, particles, kit, signals, palette, ground } = this.ctx, wall = palette.row("smoke");
        particles.spawn(this.types.slam, x, y, z, 0, 0, 0, 1, wall);
        signals.clatter.emit({ x, y, z, speed: 320, material: "wood", surface: ground.surfaceAt(x, z) });
        for (let n = this.ctx.amount(3); n > 0; n--) {
            particles.spawn(kit.wisp, x, y - 20, z, random.spread(50), random.range(-60, 10), random.spread(50), 1, wall);
        }
    }
    /** The windows are where the picture of the occupied house differs. Without that picture they are spread over the wall. */
    private findWindows(building: LifeBuilding, facade: Facade): Place[] {
        const { imageName, useTheaterExtension } = building.art;
        let windows = this.windows.get(imageName);
        if (!windows) {
            const file = this.looks.pictures.find(imageName, useTheaterExtension);
            windows = file && file.numImages / 2 > BuildingState.Occupied
                ? findChanges(file.getImage(BuildingState.Intact), file.getImage(BuildingState.Occupied)) : [];
            windows = windows.filter(({ x, y }) => facade.isOnWall(x, y)).slice(0, MAX_SHUTTERS);
            this.windows.set(imageName, windows);
        }
        return windows.length >= MIN_SHUTTERS ? windows : this.spreadWindows(facade);
    }
    private spreadWindows(facade: Facade): Place[] {
        const { random } = this.ctx;
        const { left, right, bottom, top } = facade.outline.getBounds();
        return Array.from({ length: MAX_SHUTTERS * 6 }, () => ({ x: random.int(left, right), y: random.int(top, bottom) }))
            .filter(({ x, y }, i, all) => facade.isOnWall(x, y) &&
                all.slice(0, i).every((other) => Math.hypot(other.x - x, other.y - y) > CELL * 1.5))
            .slice(0, MAX_SHUTTERS);
    }
}
/** The places where two pictures of the same thing differ most, on their canvas. */
export function findChanges(before: GameImage, after: GameImage): Place[] {
    const cells = new Map<number, { x: number; y: number; count: number }>();
    for (let row = 0; row < after.height; row++) {
        for (let column = 0; column < after.width; column++) {
            const x = after.x + column;
            const y = after.y + row;
            const color = after.imageData[column + row * after.width];
            if (color && color !== getPixel(before, x, y)) {
                const key = Math.floor(x / CELL) + Math.floor(y / CELL) * 1000;
                const cell = cells.get(key) ?? { x: 0, y: 0, count: 0 };
                cell.x += x;
                cell.y += y;
                cell.count++;
                cells.set(key, cell);
            }
        }
    }
    const found: Place[] = [];
    const candidates = [...cells.values()].filter(({ count }) => count >= MIN_CHANGES).sort((a, b) => b.count - a.count);
    for (const { x, y, count } of candidates) {
        const place = { x: Math.round(x / count), y: Math.round(y / count) };
        if (found.every((other) => Math.hypot(other.x - place.x, other.y - place.y) > CELL)) {
            found.push(place);
        }
    }
    return found;
}
function getPixel({ x: left, y: top, width, height, imageData }: GameImage, x: number, y: number): number {
    const column = x - left;
    const row = y - top;
    return column < 0 || row < 0 || column >= width || row >= height ? 0 : imageData[column + row * width];
}
