import type { VfxWorld } from "../core/VfxContext";
import type { ViewWindow } from "../core/ViewWindow";
import type { TerrainGrid } from "./TerrainGrid";
import type { TerrainPage } from "./TerrainPage";
const TILE = 256;
/** Seconds an explosion has to dig its own crater before the one of the match counts. */
const PATIENCE = 0.6;
/** Pages kept free for the fight when old craters of the map are turned into real ones. */
const RESERVE = 24;
/** An image of a burn or a crater is not shown again once so much of the grass has grown over it. */
const HEALED = 0.4;
interface Crater {
    smudge: any;
    x: number;
    z: number;
    radius: number;
    burn: boolean;
    /** Part of the map, or time of the hit. */
    since: number;
    real: boolean;
}
/**
 * The match marks hits with flat images of craters and burns. This turns them into real
 * holes and soot, and shows the image again when their page of the ground is given up.
 */
export class MapCraters {
    private craters = new Map<any, Crater>();
    private fresh = new Set<any>();
    private waiting: Crater[] = [];
    private cursor = 0;
    private disposed = false;
    constructor(private world: VfxWorld, private grid: TerrainGrid, private view: ViewWindow) {
        const objects = world.game.getWorld();
        objects.getAllObjects().forEach((object: any) => this.add(object, -Infinity));
        const handleSpawn = world.guard((object: any) => {
            if (object.isSmudge?.()) {
                this.fresh.add(object);
            }
        });
        const handleRemove = world.guard((object: any) => {
            this.fresh.delete(object);
            this.craters.delete(object);
        });
        objects.onObjectSpawned.subscribe(handleSpawn);
        objects.onObjectRemoved.subscribe(handleRemove);
        world.onDispose(() => {
            objects.onObjectSpawned.unsubscribe(handleSpawn);
            objects.onObjectRemoved.unsubscribe(handleRemove);
        });
    }
    update(time: number): void {
        for (const smudge of this.fresh) {
            const crater = this.add(smudge, time);
            if (crater) {
                this.show(crater, false);
                this.waiting.push(crater);
            }
        }
        this.fresh.clear();
        while (this.waiting.length && time - this.waiting[0].since > PATIENCE) {
            const crater = this.waiting.shift()!;
            // Meanwhile a building may stand there.
            if (this.craters.has(crater.smudge)) {
                this.dig(crater);
            }
        }
        this.convertNext();
    }
    /** The ground of this page is forgotten: back to the images. */
    restore(page: TerrainPage): void {
        if (this.disposed) {
            return;
        }
        for (const crater of this.craters.values()) {
            if (crater.real && this.grid.isInside(page, crater.x, crater.z) && this.grid.turfAt(crater.x, crater.z) < HEALED) {
                this.show(crater, true);
            }
        }
    }
    dispose(): void {
        this.disposed = true;
        this.craters.forEach((crater) => this.show(crater, true));
        this.craters.clear();
    }
    private add(object: any, since: number): Crater | undefined {
        if (!object.isSmudge?.() || (!object.rules.crater && !object.rules.burn) || !object.tile) {
            return undefined;
        }
        const { width, height } = object.getFoundation();
        const crater: Crater = {
            smudge: object, since, real: false, burn: !object.rules.crater,
            x: (object.tile.rx + width / 2) * TILE, z: (object.tile.ry + height / 2) * TILE, radius: 105 * Math.max(width, height),
        };
        this.craters.set(object, crater);
        return crater;
    }
    /** One old crater of the map per frame, when it comes into view. */
    private convertNext(): void {
        if (this.grid.freePages < RESERVE || !this.craters.size) {
            return;
        }
        this.cursor = (this.cursor + 1) % this.craters.size;
        let index = 0;
        for (const crater of this.craters.values()) {
            if (index++ >= this.cursor) {
                if (!crater.real && crater.since === -Infinity && this.view.contains(crater.x, this.grid.heightAt(crater.x, crater.z), crater.z, 80)) {
                    this.dig(crater);
                }
                return;
            }
        }
    }
    private dig(crater: Crater): void {
        const { x, z, radius, burn } = crater;
        this.show(crater, false);
        if (burn) {
            this.grid.scorch(x, z, radius, 0.8);
        }
        else if (!this.grid.isDug(x, z)) {
            this.grid.dig(x, z, radius, radius * 0.3, crater.since === -Infinity);
        }
    }
    private show(crater: Crater, visible: boolean): void {
        crater.real = !visible;
        this.world.renderableManager.getRenderableByGameObject(crater.smudge)?.setVisible?.(visible);
    }
}
