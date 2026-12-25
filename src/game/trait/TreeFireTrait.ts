import { fnv32a } from '@/util/math';
import { DeathType } from '../gameobject/common/DeathType';
import { InfDeathType } from '../gameobject/infantry/InfDeathType';
import type { Terrain } from '../gameobject/Terrain';
import { ZoneType } from '../gameobject/unit/ZoneType';
import { GameSpeed } from '../GameSpeed';
import type { TerrainRules } from '../rules/TerrainRules';
import type { WarheadRules } from '../rules/WarheadRules';
import { Warhead } from '../Warhead';
import type { Air } from '../weather/climate';
import { NotifyDestroy } from './interface/NotifyDestroy';
import { NotifyTick } from './interface/NotifyTick';
import { NotifyUnspawn } from './interface/NotifyUnspawn';
/** Trees that burn at the same time. */
const MAX_FIRES = 24;
/**
 * Between two steps of a fire. All fires take their steps in the same tick,
 * because path finding looks at the whole map again whenever trees have gone.
 */
const STEP_TICKS = GameSpeed.BASE_TICKS_PER_SECOND;
/** Steps until a tree has burned down, 15 to 30 seconds. */
const MIN_STEPS = 16;
const MAX_STEPS = 30;
/** Steps until the flames of a tree are high enough to reach the next one. */
const CLIMB_STEPS = 4;
/** Percent in each step. A tree lights less than one other tree on average, so that every forest fire ends by itself. */
const SPREAD_CHANCE = 2;
/** How many times that much a storm wind carries the fire on, and the wind in world units per second from which on it does and with which it does so fully. */
const WIND_SPREADS = 5;
const [LIGHT_WIND, STORM_WIND] = [150, 600];
/** Percent in each step with which a cloudburst puts a burning tree out, and thick snowfall. */
const RAIN_QUENCHES = 45;
const SNOW_QUENCHES = 25;
/** Share of the hits and of the flying sparks that light nothing in a cloudburst. */
const TOO_WET = 0.8;
/** Percent for every tree beside a tank or an aircraft that blows up. */
const WRECK_CHANCE = 30;
/** The original rules call no terrain object flammable. By name these are the ones of wood. */
const WOODEN = /^(TREE|POLE|BOXES)\d/i;
/** How easily hits set wood on fire: percent for every 100 lost hit points, and at most. */
interface Heat {
    percent: number;
    limit: number;
}
const COLD: Heat = { percent: 0, limit: 0 };
const BLAST: Heat = { percent: 35, limit: 55 };
const FLAMES: Heat = { percent: 200, limit: 100 };
/** The way soldiers die of a warhead tells what it is made of. */
const HEAT: Record<InfDeathType, Heat> = {
    [InfDeathType.None]: COLD,
    [InfDeathType.Gunfire]: { percent: 100, limit: 1 },
    [InfDeathType.Explode]: BLAST,
    [InfDeathType.ExplodeAlt]: BLAST,
    [InfDeathType.Fire]: FLAMES,
    [InfDeathType.Electro]: { percent: 80, limit: 75 },
    [InfDeathType.HeadExplode]: BLAST,
    [InfDeathType.Nuke]: FLAMES,
};
export interface TreeFire {
    readonly tree: Terrain;
    readonly steps: number;
    stepsLeft: number;
}
interface Match {
    map: {
        tiles: { getByMapCoords(rx: number, ry: number): object | undefined };
        getObjectsOnTile(tile: object): { isTerrain(): boolean }[];
    };
    rules: {
        combatDamage: { flameDamage: string };
        getWarhead(name: string): WarheadRules;
    };
    currentTick: number;
    generateRandomInt(min: number, max: number): number;
}
/**
 * Trees that catch fire, burn down and light their neighbours. The original game does not have this.
 * A match only has this trait when its options say so: its state is a part of the hash that players compare.
 */
export class TreeFireTrait {
    private burning = new Map<Terrain, TreeFire>();
    /** @param weather Of the match. Recordings from before it had a hand in these fires go without */
    constructor(private readonly weather?: { readonly air: Pick<Air, 'rain' | 'snowfall' | 'wind'> }) { }
    /** In the order in which they caught fire. */
    get fires(): Iterable<TreeFire> {
        return this.burning.values();
    }
    /** A weapon took hit points from a tree that still stands. */
    onHit(tree: Terrain, damage: number, warhead: WarheadRules, game: Match): void {
        const { percent, limit } = getHeat(warhead);
        const chance = Math.floor(Math.min(limit, Math.floor((damage * percent) / 100)) * this.dryness);
        if (chance > 0 && this.canCatchFire(tree) && game.generateRandomInt(1, 100) <= chance) {
            this.ignite(tree, game);
        }
    }
    [NotifyTick.onTick](game: Match): void {
        if (!this.burning.size || game.currentTick % STEP_TICKS) {
            return;
        }
        const flames = new Warhead(game.rules.getWarhead(game.rules.combatDamage.flameDamage) as any);
        for (const fire of [...this.fires]) {
            this.burn(fire, flames, game);
        }
    }
    [NotifyDestroy.onDestroy](object: any, game: Match): void {
        if (leavesBurningWreck(object)) {
            const chance = Math.floor(WRECK_CHANCE * this.dryness);
            const lit = this.findTrees(object, game).filter(() => game.generateRandomInt(1, 100) <= chance);
            lit.slice(0, MAX_FIRES - this.burning.size).forEach((tree) => this.ignite(tree, game));
        }
    }
    [NotifyUnspawn.onUnspawn](object: any): void {
        this.burning.delete(object);
    }
    getHash(): number {
        return fnv32a([...this.fires].flatMap(({ tree, stepsLeft }) => [tree.id, stepsLeft]));
    }
    debugGetState(): { id: number; stepsLeft: number }[] {
        return [...this.fires].map(({ tree, stepsLeft }) => ({ id: tree.id, stepsLeft }));
    }
    /** 1 in dry air, less while it rains or snows. */
    private get dryness(): number {
        return this.weather ? 1 - TOO_WET * Math.min(1, this.weather.air.rain + this.weather.air.snowfall) : 1;
    }
    /** Percent in each step. */
    private get quenchChance(): number {
        return this.weather ? Math.round(RAIN_QUENCHES * this.weather.air.rain + SNOW_QUENCHES * this.weather.air.snowfall) : 0;
    }
    private get spreadChance(): number {
        const storm = this.weather ? Math.min(1, Math.max(0, (this.weather.air.wind - LIGHT_WIND) / (STORM_WIND - LIGHT_WIND))) : 0;
        return Math.round(SPREAD_CHANCE * (1 + (WIND_SPREADS - 1) * storm) * this.dryness);
    }
    private canCatchFire(tree: Terrain): boolean {
        return this.burning.size < MAX_FIRES && !this.burning.has(tree) && isWooden(tree.rules);
    }
    private ignite(tree: Terrain, game: Match): void {
        const steps = game.generateRandomInt(MIN_STEPS, MAX_STEPS);
        this.burning.set(tree, { tree, steps, stepsLeft: steps });
    }
    private burn(fire: TreeFire, flames: Warhead, game: Match): void {
        const { tree } = fire, { quenchChance } = this;
        if (quenchChance && game.generateRandomInt(1, 100) <= quenchChance) {
            this.burning.delete(tree);
            return;
        }
        const damage = Math.floor(tree.healthTrait.getHitPoints() / fire.stepsLeft);
        fire.stepsLeft--;
        if (damage && flames.inflictDamage(damage, tree as any, undefined, game as any, true)) {
            return;
        }
        if (fire.steps - fire.stepsLeft > CLIMB_STEPS && game.generateRandomInt(1, 100) <= this.spreadChance) {
            this.spread(tree, game);
        }
    }
    private spread(tree: Terrain, game: Match): void {
        const neighbours = this.findTrees(tree, game);
        if (neighbours.length) {
            this.ignite(neighbours[game.generateRandomInt(0, neighbours.length - 1)], game);
        }
    }
    /** On the cell of an object and on the eight around it. */
    private findTrees({ tile }: { tile: { rx: number; ry: number } }, { map }: Match): Terrain[] {
        const trees: Terrain[] = [];
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const neighbour = map.tiles.getByMapCoords(tile.rx + dx, tile.ry + dy);
                const tree = neighbour && map.getObjectsOnTile(neighbour).find((object): object is Terrain => object.isTerrain());
                if (tree && this.canCatchFire(tree)) {
                    trees.push(tree);
                }
            }
        }
        return trees;
    }
}
/** Trees, poles and crates, but no rocks, lamps, metal signs and ore trees. */
export function isWooden({ name, isFlammable, immune, spawnsTiberium }: TerrainRules): boolean {
    return (isFlammable || WOODEN.test(name)) && !immune && !spawnsTiberium;
}
/** Not everything that dies does: soldiers, animals and what was erased by the chronosphere do not, ships sink. */
function leavesBurningWreck(object: any): boolean {
    const { rules, zone, isSpawned, deathType } = object;
    return object.isUnit() && isSpawned && zone === ZoneType.Ground && !rules.organic && !rules.missileSpawn &&
        (deathType === DeathType.Normal || deathType === DeathType.Demolish);
}
function getHeat({ infDeath, fire, sonic, animList }: WarheadRules): Heat {
    if (sonic) {
        return COLD;
    }
    if (fire) {
        return FLAMES;
    }
    // Some blasts do not say how soldiers die of them. They are the ones with a series of explosions to show.
    return !infDeath && animList.length > 1 ? BLAST : HEAT[infDeath] ?? COLD;
}
