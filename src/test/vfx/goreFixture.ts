import { SequenceType } from '@/game/art/SequenceType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { TheaterType } from '@/engine/TheaterType';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { layDown } from '@/engine/vfx/gore/figureCutter';
import { GoreModule } from '@/engine/vfx/gore/GoreModule';
import { drawStandIn } from '@/engine/vfx/gore/goreSprites';
import type { Look, PictureFile } from '@/engine/vfx/gore/SoldierArt';
import { createLighting, createMap, createScene, type TileSpec } from './fixture';

const STANDING = 8;
const DYING = 4;

/** Image file with eight views of a standing soldier and a fall of four images. */
export function createFile(animal = false): PictureFile & { reads: number } {
    const standing = drawStandIn(animal);
    const lying = layDown(standing, 0.4);
    const toImage = ({ width, height, data }: typeof standing) => ({ x: 0, y: 0, width, height, imageData: data });
    return {
        width: lying.width, height: lying.height, numImages: STANDING + DYING, reads: 0,
        getImage(index: number) {
            if (index < 0 || index >= this.numImages) {
                throw new RangeError('Image index out of bounds');
            }
            this.reads++;
            return toImage(index < STANDING + DYING - 2 ? standing : lying);
        },
    };
}
export const SEQUENCES = new Map([
    [SequenceType.Ready, { startFrame: 0, frameCount: 1, facingMult: 1 }],
    [SequenceType.Die1, { startFrame: STANDING, frameCount: DYING, facingMult: 0 }],
]);
const GAME_COLORS = {
    getColorAsHex: (index: number) => ((index * 7) & 255) << 16 | ((index * 13) & 255) << 8 | (index & 255),
    clone: () => GAME_COLORS,
    remap: () => GAME_COLORS,
};
export function createLook(name = 'GI', changes: Partial<Look> = {}): Look {
    return {
        name, animal: false, owner: 0x2f6fd8, file: createFile(), sequences: SEQUENCES,
        colors: { name: 'unit', owner: 0x2f6fd8, create: () => GAME_COLORS }, ...changes,
    };
}
export function createSoldier(rx: number, ry: number, changes: object = {}): any {
    return {
        name: 'E1', isSpawned: true, zone: ZoneType.Ground, deathType: DeathType.Normal, infDeathType: InfDeathType.Gunfire,
        position: { worldPosition: { x: rx * 256, y: 0, z: ry * 256 } },
        owner: { color: { asHex: () => 0x2f6fd8 } },
        art: { imageName: 'GI', useTheaterExtension: false, paletteType: 2, sequences: SEQUENCES },
        rules: { isHuman: true, ini: { getBool: () => false } },
        isInfantry: () => true, isTechno: () => true, isBuilding: () => false, isAircraft: () => false, isVehicle: () => false,
        ...changes,
    };
}
interface Spill {
    x: number;
    z: number;
    amount: number;
}
/**
 * The gore module on a flat map, in a match that knows only what the tests put into it.
 * @param isCrowded So many die already that the match has to show the others
 */
export function createGore(size = 8, spec?: (rx: number, ry: number) => TileSpec, isCrowded = false) {
    const world = createMap(size, spec);
    const lighting = createLighting();
    const events = new GameEventBus();
    const objects: any[] = [];
    const shown = new Map<object, object>();
    const file = createFile();
    const shroud = { isHidden: false };
    const settings = {
        weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true),
        pixelFilter: new BoxedVar(PixelFilter.Off),
    };
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: lighting.source, scene: createScene(), speed: { value: 2 }, settings,
    });
    const module = new GoreModule();
    const spills: Spill[] = [];
    const soot: { x: number; z: number }[] = [];
    /** What the terrain module would have made of the map: height of craters and of the snow in them, depth of puddles. */
    const ground = { relief: (_x: number, _z: number) => 0, water: 0, snow: 0 };
    const { ctx } = system;
    ctx.ground.relief = (x, z) => ground.relief(x, z);
    ctx.ground.pool = () => ground.water;
    ctx.terrain.install({
        dig: () => { }, press: () => { }, bloodAt: () => 0, wipeBlood: () => { spills.length = 0; },
        reliefAt: (x, z) => ground.relief(x, z), waterAt: () => ground.water, iceAt: () => 0, mudAt: () => 0, snowAt: () => ground.snow,
        scorch: (x, z) => soot.push({ x, z }),
        spill: (fluid, x, z, amount) => {
            if (fluid === Fluid.Blood) {
                spills.push({ x, z, amount });
            }
        },
    });
    ctx.water.install({ spill: (_film, x, z) => ctx.ground.isWater(x, z), ignite: () => { }, float: () => false });
    system.add(module);
    system.connect({
        game: {
            events, map: world.map, getWorld: () => ({ getAllObjects: () => objects }),
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => (shroud.isHidden ? 0 : 2) }) },
        },
        localPlayer: {}, theater: { getPalette: () => GAME_COLORS }, imageFinder: { findByObjectArt: () => file },
        renderableManager: { getRenderableByGameObject: (object: object) => shown.get(object) },
    } as unknown as MatchView);
    let now = 1000;
    const run = (seconds: number, each?: (seconds: number) => void) => {
        for (let i = Math.round(seconds * 60); i > 0; i--) {
            now += 1000 / 60;
            each?.(1 / 60);
            system.update(now);
        }
    };
    run(0.05);
    const parts = module as any;
    if (isCrowded) {
        parts.dying.limit = 0;
    }
    return {
        ...world, ctx, events, file, ground, lighting, module, objects, run, settings, shown, shroud, soot, spills, system,
        kill: (target: any, attackerInfo?: object) => events.dispatch({ type: EventType.ObjectDestroy, target, attackerInfo }),
        /** The corpses with their poses, `isHidden`... */
        get corpses(): any[] {
            return parts.corpses.corpses;
        },
        /** What the module follows at the moment. */
        count: () => ({
            scenes: parts.aftermath.count, corpses: parts.corpses.count, stains: parts.stains.count, wounds: parts.bleeding.count,
            trails: parts.crushTrail.count, waiting: parts.waiting.length, bodies: ctx.bodies.count, dying: parts.dying.count,
        }),
        /** Names of the pictures of everything that flies or rolls. */
        flying: (): string[] => (ctx.bodies as any).types.slice(0, ctx.bodies.count).map((type: any) => type.sprite.name),
        hasFailed: () => (system as any).slots[0].failed as boolean,
        blood: () => spills.reduce((sum, { amount }) => sum + amount, 0),
    };
}
