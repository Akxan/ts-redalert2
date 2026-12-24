import { TerrainType } from '@/engine/type/TerrainType';
import { RockDamageEvent } from '../event/RockDamageEvent';
import { TerrainBreachEvent } from '../event/TerrainBreachEvent';
import type { Game } from '../Game';
import type { Tile } from '../map/TileCollection';
import { LandType } from '../type/LandType';
import { DIRECTIONS, findWall } from './findCut';
import { restGuns } from './followSlope';
import type { GroundPlan } from './GroundPlan';
import { BreachCause, readGround } from './groundTypes';
import { addWork } from './rockPower';
/** Work that single rocks stand. A boulder is as strong as a concrete wall: one medium tank needs a quarter of a minute for it. */
const BOULDER_STRENGTH = 300, BIG_BOULDER_STRENGTH = 450, GROUND_STRENGTH = 600, SCENERY_STRENGTH = 100;
/** The boulders that are higher than a person. */
const BIG_BOULDER = /^[ST]ROCK04$/;
/** Immune like boxes, but it is a part of the water. */
const ICE = /^ICE/;
/** A rock first cracks, then it splits, then it is rubble. Fences and boxes just break. */
const ROCK_STAGES = 3, SCENERY_STAGES = 1;
interface Rock {
    readonly strength: number;
    readonly stages: number;
    /** The boulder, fence or box. Without one it is the ground itself that is rocky. */
    readonly object?: any;
}
/** What hits a rock, see `Strike`. */
interface Blow {
    readonly power: number;
    readonly blow?: { readonly x: number; readonly y: number };
    readonly attacker?: any;
    readonly isGunfire?: boolean;
}
/** Boulders, hard scenery and rocky cells of flat ground. Each cell wears away for itself and is free afterwards, at the height it always had. */
export class Rocks {
    /** Work done to the rock on a cell. */
    private readonly work = new Map<number, number>();
    /** Cells where a rock has been, with the name of the boulder or nothing for rocky ground. */
    private readonly gone = new Map<number, string>();
    constructor(private readonly game: Game, private readonly plan: GroundPlan) { }
    get broken(): ReadonlyMap<number, string> {
        return this.gone;
    }
    /** How far the rock on a tile has broken, 0..1, nothing if there is none. */
    getDamage(tile: Tile): number | undefined {
        const rock = this.find(tile);
        return rock && (this.work.get(this.plan.indexOf(tile.rx, tile.ry)) ?? 0) / rock.strength;
    }
    /** @param power What is left of the blow on this tile */
    hit(tile: Tile, power: number, blow: Blow): void {
        const rock = power > 0 ? this.find(tile) : undefined;
        if (!rock) {
            return;
        }
        const { strength, stages, object } = rock, index = this.plan.indexOf(tile.rx, tile.ry);
        const before = this.work.get(index) ?? 0, work = addWork(before, power, strength, blow.isGunfire), stage = Math.floor(work * stages / strength);
        if (work >= strength) {
            this.breakUp(tile, index, rock, blow);
            return;
        }
        this.work.set(index, work);
        if (stage > Math.floor(before * stages / strength)) {
            this.game.events.dispatch(new RockDamageEvent(tile, undefined, stage, object));
        }
    }
    /** Numbers that differ whenever the rocks do. */
    toNumbers(): number[] {
        return [...[...this.work].flat(), ...this.gone.keys()];
    }
    debugGetState(): object {
        return { work: [...this.work], gone: [...this.gone] };
    }
    /** What breaks on a tile: first what stands there, then the ground. Things with a health of their own do not count. */
    private find(tile: Tile): Rock | undefined {
        for (const object of this.game.map.getObjectsOnTile(tile)) {
            const { name, rules } = object;
            if (object.isOverlay() && rules.isARock) {
                return { object, stages: ROCK_STAGES, strength: BIG_BOULDER.test(name) ? BIG_BOULDER_STRENGTH : BOULDER_STRENGTH };
            }
            const isScenery = object.isOverlay()
                ? rules.land === LandType.Rock && !rules.isVeins && !rules.isVeinholeMonster
                : object.isTerrain() && rules.immune && !rules.spawnsTiberium && !ICE.test(name);
            if (isScenery) {
                return { object, stages: SCENERY_STAGES, strength: SCENERY_STRENGTH };
            }
        }
        const isRocky = tile.terrainType === TerrainType.Rock1 || tile.terrainType === TerrainType.Rock2;
        return isRocky && !this.game.map.tiles.isBehindCliff(tile) && !this.isBesideWall(tile) ? { stages: ROCK_STAGES, strength: GROUND_STRENGTH } : undefined;
    }
    /** Rock right before or behind a wall belongs to the cliff and goes with it. */
    private isBesideWall({ rx, ry }: Tile): boolean {
        return DIRECTIONS.some((direction) => findWall(this.plan, rx, ry, direction) || findWall(this.plan, rx + direction.x, ry + direction.y, direction));
    }
    private breakUp(tile: Tile, index: number, { object }: Rock, { power, blow, attacker }: Blow): void {
        const { game } = this, { map } = game, before = readGround(tile);
        this.work.delete(index);
        this.gone.set(index, object?.name ?? '');
        if (!object) {
            tile.terrainType = TerrainType.Dirt;
        }
        else if (object.isTerrain()) {
            game.destroyObject(object, attacker);
        }
        else {
            game.unspawnObject(object);
            object.dispose();
        }
        // What a cliff hides stays closed as in every match, or somebody could get in there and never out again.
        if (!map.tiles.isBehindCliff(tile)) {
            map.tileOccupation.refreshLandType(tile);
        }
        map.terrain.invalidateTiles([tile]);
        game.events.dispatch(new TerrainBreachEvent(BreachCause.Rock, [{ tile, before, after: readGround(tile) }], tile, { x: 0, y: 0 }, blow, power, 0));
        if (!game.breachTrait.describe(tile)) {
            restGuns(game, tile);
        }
    }
}
