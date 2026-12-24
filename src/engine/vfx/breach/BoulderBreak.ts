import type { RockDamageEvent } from '@/game/event/RockDamageEvent';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { cutRock } from '@/engine/view3d/things/cutRock';
import { TerrainType } from '../../type/TerrainType';
import { boulderMap, BoulderStage, sortOf } from './BoulderMap';
import { breakBoulder, rockSortOf } from './fall/breakBoulder';
import { LEVEL } from './fall/findFallingWalls';
import { findShock } from './fall/findShock';
import type { FallDetail } from './fall/RockFall';
import { rockMap } from './RockMap';
import type { RockScene } from './RockScene';
const TILE = 256;
/** Stages of a rock until it is rubble, see `RockDamageEvent`. */
const STAGES = 3;
/** Volume of the largest stones that a boulder leaves, in world units: those of a metre are in nobody's way. */
const LARGEST = 1.6e5;
/** The same for one that rolls down with a cliff. */
const WHOLE = 1.2e6;
const NOWHERE = { x: 0, y: 0 } as const;
/** Half of its height, where it is hit. */
const MIDDLE = 45;
/** Dust and flying stones at every stage. */
const JETS = [0, 3, 5], CHIPS = [0, 1.6, 3.4];
/** A boulder that was taken off the map, as much of it as is needed to show how it goes. */
interface GoneBoulder {
    readonly rx: number;
    readonly ry: number;
    /** Name of its picture, and that of its model. */
    readonly look: string;
}
/** Single rocks: fissures run through them, they split, and in the end they fly to pieces. */
export class BoulderBreak {
    /** What the match has taken away since the last frame. It does so right before it tells that the rock has broken. */
    private readonly gone: GoneBoulder[] = [];
    constructor(private readonly scene: RockScene) { }
    /** Something leaves the map. */
    watch(thing: any): void {
        if (thing.isOverlay?.() && thing.rules?.isARock && thing.tile && thing.art) {
            this.gone.push({ rx: thing.tile.rx, ry: thing.tile.ry, look: String(thing.art.imageName).toUpperCase() });
        }
    }
    update(dt: number): void {
        this.gone.length = 0;
        boulderMap.update(dt);
    }
    crack({ tile: { rx, ry }, stage, object }: RockDamageEvent): void {
        const { scene } = this, { ctx: { ground, random }, blasts, dust, hits } = scene, x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
        const blast = blasts.find(x, z), blowX = blast ? x - blast.x : 0, blowZ = blast ? z - blast.z : 0;
        if (object) {
            boulderMap.crack(rx, ry, stage, blowX, blowZ);
        }
        else {
            rockMap.crack(rx, ry, stage / STAGES);
        }
        if (!scene.isRevealed(x, z)) {
            return;
        }
        const reach = object ? 0.36 * TILE : 0.3 * TILE, floor = ground.groundY(x, z);
        for (let i = JETS[stage]; i > 0; i--) {
            // All around it, and up through the fissures.
            const angle = random.range(0, 2 * Math.PI), outX = Math.cos(angle), outZ = Math.sin(angle), y = floor + (object ? random.range(20, 90) : 6);
            dust.burst(x + outX * reach * 0.8, y, z + outZ * reach * 0.8, outX, outZ, 0.6 + 0.15 * stage, 1.6 + stage);
            hits.scatter({ x: x + outX * reach, y, z: z + outZ * reach, outX, outZ, force: 0.16 * stage }, CHIPS[stage] / JETS[stage]);
        }
        scene.note(stage >= BoulderStage.Split ? 'split' : 'crack', x, floor + MIDDLE, z, 0.4 + 0.2 * stage);
    }
    /** A rock is gone for good. @returns False if there was none, but something else that somebody has to show */
    shatter(event: TerrainBreachEvent): boolean {
        const { center: { rx, ry }, power } = event, thing = this.gone.find((one) => one.rx === rx && one.ry === ry), isGround = !thing && isRocky(event);
        const { scene } = this, { ctx: { ground }, dust, detail } = scene, x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
        if ((thing || isGround) && scene.isRevealed(x, z)) {
            const y = ground.groundY(x, z), size = thing ? 1 : 0.7;
            if (detail && !(thing && this.burst(event, thing.look, x, y, z, detail)) && isGround) {
                this.throwUp(event, x, z, detail);
            }
            for (let i = 0; i < 4; i++) {
                const angle = i * 1.6 + power, outX = Math.cos(angle), outZ = Math.sin(angle);
                dust.burst(x + outX * 40, y + 30, z + outZ * 40, outX, outZ, 1.1 * size, 3);
            }
            dust.puff(x, y + 20, z, 1.2 * size);
            scene.note('split', x, y + MIDDLE, z, size);
            scene.note('fall', x, y, z, 0.12 * size);
        }
        boulderMap.take(rx, ry);
        return !!thing || isGround;
    }
    /** Boulders on ground that breaks go down with it, and fall apart on the way. */
    drop(event: TerrainBreachEvent): void {
        const { scene } = this, { ctx: { ground }, detail } = scene;
        for (const { rx, ry, look } of this.gone) {
            const change = event.cells.find(({ tile }) => tile.rx === rx && tile.ry === ry), x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
            if (change && detail && scene.isRevealed(x, z)) {
                this.burst(event, look, x, Math.max(ground.groundY(x, z), change.before.z * LEVEL), z, detail, WHOLE);
            }
            change && boulderMap.take(rx, ry);
        }
    }
    /** @returns False where there are no solid stones, or as long as the model of the boulder is on its way */
    private burst(event: TerrainBreachEvent, look: string, x: number, y: number, z: number, detail: FallDetail, largest = LARGEST): boolean {
        const { ctx: { models, random }, fall, blasts } = this.scene, model = models.get(look), { rx, ry } = event.center;
        if (!fall || !model) {
            return false;
        }
        const rock = cutRock(model, sortOf(rx, ry)), parts = breakBoulder(rock, boulderMap.find(rx, ry), x, y, z, largest * detail.coarse ** 3, random);
        fall.burst(parts, rockSortOf(rock), x, z, findShock({ ...event, direction: NOWHERE }, { x, y: y + MIDDLE, z }, blasts.find(x, z)), detail);
        return true;
    }
    /** Rocky ground is blown out of its cell. */
    private throwUp(event: TerrainBreachEvent, x: number, z: number, detail: FallDetail): void {
        const { ctx: { ground, random }, fall, blasts } = this.scene, places: number[] = [];
        for (let i = random.round(Math.min(9, 7 / detail.coarse)); i > 0; i--) {
            const angle = random.range(0, 2 * Math.PI), out = 100 * Math.sqrt(random.next()), px = x + Math.cos(angle) * out, pz = z + Math.sin(angle) * out;
            places.push(px, ground.groundY(px, pz) + 10, pz);
        }
        fall?.throwOut(places, { ...findShock({ ...event, direction: NOWHERE }, { x, y: ground.groundY(x, z), z }, blasts.find(x, z)), y: ground.groundY(x, z) - 60 }, 0, 0, detail);
    }
}
function isRocky({ cells: [cell] }: TerrainBreachEvent): boolean {
    return !!cell && (cell.before.terrainType === TerrainType.Rock1 || cell.before.terrainType === TerrainType.Rock2);
}
