import { IsoCoords } from '@/engine/IsoCoords';
import { ObjectType } from '@/engine/type/ObjectType';
import { MapPanningHelper } from '@/engine/util/MapPanningHelper';
import { METER } from '@/engine/view3d/things/proportions';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { RadialTileFinder } from '@/game/map/tileFinder/RadialTileFinder';
import { AttackMoveOrder } from '@/game/order/AttackMoveOrder';
import { AttackOrder } from '@/game/order/AttackOrder';
import type { StageMatch } from '@/tools/world/createMatch';
import { isPassable, placeBuilding, placeUnit } from '@/tools/world/placing';
import type { WorldStage } from '@/tools/world/WorldStage';
import { findHomes } from './homes';
import type { LiveSide, UnitRole, Wave } from './liveEvents';
import { LiveTags, type Tag } from './LiveTags';
export const SIDES: readonly LiveSide[] = ['red', 'blue'];
/** The first one of each list that the rules know takes part. */
const BASES: Record<LiveSide, readonly string[]> = { red: ['GACNST', 'GAPOWR', 'GAREFN'], blue: ['NACNST', 'NAPOWR', 'NAREFN'] };
/** In the order in which a wave lines up. */
export const ROLES: readonly (readonly [UnitRole, ObjectType, readonly string[]])[] = [
    ['heavy', ObjectType.Vehicle, ['HTNK', 'APOC', 'SREF', 'TTNK', 'GRIZ']],
    ['light', ObjectType.Vehicle, ['MTNK', 'LTNK', 'FV', 'HTK', 'IFV']],
    ['elite', ObjectType.Infantry, ['GGI', 'SHK', 'E2', 'FLAKT', 'E1']],
    ['soldier', ObjectType.Infantry, ['E1', 'E2', 'DOG', 'SHK', 'GGI']],
];
/** Tiles from the wall of a base to the place where its reinforcements appear, and to where its enemies want to go. */
const GATE = 3, GOAL = 1;
/** Tiles around a wanted place in which another one is good enough. */
const REACH = 12;
/** Tiles around a base in which its enemies turn against it, unless somebody defends it. */
const SIEGE = 11;
/** Milliseconds between two looks at the units that have nothing to do. */
const REFRESH = 1200;
/** Names above the units of one wave. More would hide the battle. */
const MOST_NAMES = 2;
/** Where the names float above the ground. */
const HEIGHTS = { soldier: 2.6 * METER, vehicle: 4.6 * METER, base: 15 * METER };
/** Pixels of the map beside the way from one base to the other when the whole battlefield is in view. Above are walls and a text, below the line with the hints. */
const SURROUNDINGS = { side: 220, above: 230, below: 200 };
interface Home {
    readonly owner: any;
    readonly base: any;
    /** Reinforcements appear here. */
    readonly gate: any;
    /** The enemies want to come here. */
    readonly goal: any;
}
export type Homes = Record<LiveSide, Home>;
export interface SideReport {
    /** Percent. */
    health: number;
    alive: number;
    sent: number;
    lost: number;
    /** When the last ones have come. */
    last?: number;
}
/** @returns Name of the unit in the rules for each role */
function pickUnits({ art }: any): Record<UnitRole, string> {
    return Object.fromEntries(ROLES.map(([role, type, names]) => [role, names.find((name) => art.hasObject(name, type)) ?? names[0]])) as Record<UnitRole, string>;
}
/** Puts a base for each side on the empty map. */
export function buildHomes({ game, player, enemy }: StageMatch): Homes {
    const { map, art } = game, units = pickUnits(game), places = findHomes(map.startingLocations);
    const bases = SIDES.map((side, i) => {
        const owner = i ? enemy : player, name = BASES[side].find((wanted) => art.hasObject(wanted, ObjectType.Building)) ?? BASES[side][0], place = places?.[i];
        const base = place && placeBuilding(game, owner, name, map.tiles.getByMapCoords(place.x, place.y))[0];
        if (!base) {
            throw new Error(`There is no room for the ${side} base`);
        }
        const { width, height } = base.getFoundation();
        return { owner, base, middle: { x: base.tile.rx + width / 2, y: base.tile.ry + height / 2 }, reach: Math.max(width, height) / 2 };
    });
    const [upper, lower] = bases, way = { x: lower.middle.x - upper.middle.x, y: lower.middle.y - upper.middle.y }, length = Math.hypot(way.x, way.y);
    // Soldiers and tanks have to get there, and nobody stands inside a wall.
    const isFree = (tile: any) => !map.tileOccupation.getObjectsOnTile(tile).length && ROLES.every(([role, type]) => isPassable(game, units[role], type, tile));
    const homes = bases.map(({ owner, base, middle, reach }, i) => {
        const find = (distance: number) => {
            const step = (i ? -1 : 1) * (reach + distance) / length, wanted = map.tiles.getByMapCoords(Math.floor(middle.x + way.x * step), Math.floor(middle.y + way.y * step)) ?? base.tile;
            return new RadialTileFinder(map.tiles, map.mapBounds, wanted, { width: 1, height: 1 }, 0, REACH, isFree).getNextTile() ?? wanted;
        };
        return { owner, base, gate: find(GATE), goal: find(GOAL) };
    });
    return { red: homes[0], blue: homes[1] };
}
/** Where numbers begin and end, with some room on both sides. */
function range(numbers: number[], before: number, after: number): [least: number, most: number] {
    return [Math.min(...numbers) - before, Math.max(...numbers) + after];
}
function isNear(a: { rx: number; ry: number }, b: { rx: number; ry: number }): boolean {
    return Math.hypot(a.rx - b.rx, a.ry - b.ry) <= SIEGE;
}
/** @returns The tiles over which a unit gets from one base to the other */
function findWay({ map, rules }: any, unit: string, { red, blue }: Homes): any[] {
    const { speedType } = rules.getObject(unit, ObjectType.Vehicle), isOnBridge = (tile: any) => !!map.tileOccupation.getBridgeOnTile(tile);
    return map.terrain.computePath(speedType, false, red.gate, isOnBridge(red.gate), blue.gate, isOnBridge(blue.gate)).map(({ tile }: any) => tile);
}
/** Two bases and those who come out of them, one wave after the other. Everybody heads for the base of the other side. */
export class LiveBattle {
    readonly units: Record<UnitRole, string>;
    private readonly counts: Record<LiveSide, { sent: number; last?: number }> = { red: { sent: 0 }, blue: { sent: 0 } };
    /** Those who fight for a viewer. */
    private readonly named = new Map<any, string>();
    /** Those who fire at the walls of the other base. */
    private readonly besiegers = new WeakSet<object>();
    private readonly tags = new LiveTags();
    /** Tiles from one base to the other. */
    private readonly way: any[];
    /** @param labels What the bases are called */
    constructor(private readonly stage: WorldStage, readonly homes: Homes, private readonly labels: Record<LiveSide, string>) {
        const { renderer, canvas } = stage;
        this.units = pickUnits(stage.game);
        this.way = findWay(stage.game, this.units.light, homes);
        canvas.after(this.tags.element);
        renderer.onFrame.subscribe(this.drawTags);
        const timer = window.setInterval(() => this.sendIdlers(), REFRESH);
        stage.own(() => {
            window.clearInterval(timer);
            renderer.onFrame.unsubscribe(this.drawTags);
            this.tags.element.remove();
        });
    }
    /**
     * Sends reinforcements.
     * @param viewer To whom they owe it
     * @returns How many of each kind have found a place
     */
    send({ side, units, isVeteran }: Wave, viewer = ''): Map<UnitRole, number> {
        const { game } = this.stage, { owner, gate } = this.homes[side], arrived = new Map<UnitRole, number>();
        let count = 0, names = viewer ? MOST_NAMES : 0;
        for (const [role, type] of ROLES) {
            for (let i = 0; i < (units[role] ?? 0); i++) {
                const unit = placeUnit(game, owner, this.units[role], type, gate, count);
                if (!unit) {
                    continue;
                }
                count++;
                arrived.set(role, (arrived.get(role) ?? 0) + 1);
                if (isVeteran) {
                    unit.veteranTrait?.setVeteranLevel?.(VeteranLevel.Veteran);
                }
                if (names > 0) {
                    names--;
                    this.named.set(unit, viewer);
                }
                this.attack(unit, side);
            }
        }
        if (count) {
            Object.assign(this.counts[side], { sent: this.counts[side].sent + count, last: Date.now() });
        }
        return arrived;
    }
    report(side: LiveSide): SideReport {
        return { ...this.counts[side], health: this.getHealth(side), alive: this.listUnits(side).length, lost: this.homes[side].owner.getUnitsLost() };
    }
    /** Both bases and the way between them. */
    showAll(): void {
        const { worldScene, game } = this.stage, { viewport, cameraZoom, cameraPan } = worldScene;
        const places = [...SIDES.map((side) => this.homes[side].base.tile), ...this.way].map(({ rx, ry, z }) => IsoCoords.tile3dToScreen(rx, ry, z));
        const [left, right] = range(places.map(({ x }) => x), SURROUNDINGS.side, SURROUNDINGS.side), [top, bottom] = range(places.map(({ y }) => y), SURROUNDINGS.above, SURROUNDINGS.below);
        // The bar lies over the upper edge of the map.
        const covered = this.stage.covered;
        cameraZoom.setZoom(Math.min(cameraZoom.home, viewport.width / (right - left), (viewport.height - covered) / (bottom - top)));
        cameraPan.setPan(new MapPanningHelper(game.map).computeCameraPanFromScreen({ x: (left + right) / 2, y: (top + bottom - covered / cameraZoom.getZoom()) / 2 }));
    }
    /** @returns Percent, 0 only if nothing is left */
    private getHealth(side: LiveSide): number {
        const { base: { isDestroyed, healthTrait } } = this.homes[side], share = isDestroyed ? 0 : healthTrait.getHitPoints() / healthTrait.maxHitPoints;
        return share > 0 ? Math.max(1, Math.round(share * 100)) : 0;
    }
    private listUnits(side: LiveSide): any[] {
        return [...this.homes[side].owner.getOwnedObjects()].filter((object: any) => object.isUnit?.() && object.isSpawned && !object.isDestroyed);
    }
    /** @param isSiege Fires at the base itself and looks at nothing else */
    private attack(unit: any, side: LiveSide, isSiege = false): void {
        const { game } = this.stage, { base, goal } = this.homes[side === 'red' ? 'blue' : 'red'];
        const order = isSiege ? new AttackOrder(game).set(unit, game.createTarget(base, base.tile)) : new AttackMoveOrder(game, game.map).set(unit, game.createTarget(undefined, goal));
        unit.unitOrderTrait.addOrder(order, false);
        this.besiegers[isSiege ? 'add' : 'delete'](unit);
    }
    /** Whoever has lost the way or won a fight goes on, and at the end of the way waits the base. */
    private sendIdlers(): void {
        const armies = { red: this.listUnits('red'), blue: this.listUnits('blue') };
        for (const side of SIDES) {
            const rival = side === 'red' ? 'blue' : 'red', { base } = this.homes[rival], isOpen = !base.isDestroyed && !armies[rival].some(({ tile }) => isNear(tile, base.tile));
            for (const unit of armies[side]) {
                if (unit.attackTrait && unit.moveTrait && (this.besiegers.has(unit) ? !isOpen : unit.unitOrderTrait?.isIdle?.())) {
                    this.attack(unit, side, isOpen && isNear(unit.tile, base.tile));
                }
            }
        }
    }
    private readonly drawTags = (): void => {
        const { worldScene, renderableManager } = this.stage, tags: Tag[] = [];
        for (const side of SIDES) {
            const { base } = this.homes[side];
            tags.push({ text: `${this.labels[side]}\n${this.getHealth(side)}/100`, position: base.position.worldPosition, height: HEIGHTS.base, side, isBase: true });
        }
        // Whoever has just done something looks for the own name.
        for (const [unit, text] of [...this.named].reverse()) {
            if (!unit.isSpawned || unit.isDestroyed) {
                this.named.delete(unit);
                continue;
            }
            // Between two ticks of the match the unit is drawn on its way.
            const position = renderableManager.getRenderableByGameObject(unit)?.get3DObject?.()?.position ?? unit.position.worldPosition;
            tags.push({ text, position, height: unit.isInfantry?.() ? HEIGHTS.soldier : HEIGHTS.vehicle, side: unit.owner === this.homes.red.owner ? 'red' : 'blue' });
        }
        this.tags.draw(tags, worldScene.camera, worldScene.viewport);
    };
}
