import { spyOn } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DataStream } from '@/data/DataStream';
import { IniFile } from '@/data/IniFile';
import { MixFile } from '@/data/MixFile';
import { TheaterType } from '@/engine/TheaterType';
import { CombatModule } from '@/engine/vfx/combat/CombatModule';
import type { MatchObject, MatchProjectile, MatchWeapon } from '@/engine/vfx/combat/matchTypes';
import type { Point } from '@/engine/vfx/combat/Shot';
import type { WarheadData } from '@/engine/vfx/combat/weaponClass';
import type { Fluid, TerrainSurface } from '@/engine/vfx/core/Terrain';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { ObjectDestroyEvent } from '@/game/event/ObjectDestroyEvent';
import { ObjectSpawnEvent } from '@/game/event/ObjectSpawnEvent';
import { WarheadDetonateEvent } from '@/game/event/WarheadDetonateEvent';
import { WeaponFireEvent } from '@/game/event/WeaponFireEvent';
import { GameEventBus } from '@/game/GameEventBus';
import { ShroudType } from '@/game/map/MapShroud';
import { Rules } from '@/game/rules/Rules';
import { WeaponType } from '@/game/WeaponType';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene, type TileSpec } from './fixture';

const PUBLIC = path.join(import.meta.dir, '../../../public');

function readIni(archive: string, name: string): IniFile {
    const { buffer, byteOffset, byteLength } = readFileSync(path.join(PUBLIC, archive));
    return new IniFile(new MixFile(new DataStream(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer)).openFile(name));
}
/** The rules of the original game as they come with the engine. */
export function loadRules(): Rules {
    const log = spyOn(console, 'log').mockImplementation(() => { });
    const ini = readIni('ini.mix', 'rules.ini').mergeWith(readIni('res/ra2cd.mix', 'rulescd.ini'));
    log.mockRestore();
    return new Rules(ini);
}
/** A weapon as the match hands it over, with the rules of the original game. */
export function createWeapon(rules: Rules, name: string, type: WeaponType = WeaponType.Primary): MatchWeapon & { warhead: { rules: WarheadData } } {
    const weapon = rules.getWeapon(name);
    return {
        type, rules: weapon, projectileRules: rules.getProjectile(weapon.projectile), warhead: { rules: rules.getWarhead(weapon.warhead) },
        getCooldownTicks: () => weapon.rof, hasBurstsLeft: () => false,
    };
}
type Kind = 'infantry' | 'vehicle' | 'aircraft' | 'building' | 'terrain' | 'overlay' | 'projectile' | 'debris';

export function createObject(kind: Kind, [x, y, z]: readonly [number, number, number], more: Partial<MatchProjectile> = {}): MatchProjectile {
    return {
        isSpawned: true, isDestroyed: false, direction: 0, rules: {}, position: { worldPosition: { x, y, z } },
        isInfantry: () => kind === 'infantry', isVehicle: () => kind === 'vehicle', isAircraft: () => kind === 'aircraft',
        isBuilding: () => kind === 'building', isTerrain: () => kind === 'terrain', isOverlay: () => kind === 'overlay',
        isProjectile: () => kind === 'projectile', isDebris: () => kind === 'debris', ...more,
    };
}
/** Ground that writes down what happens to it. */
export class TerrainRecorder implements TerrainSurface {
    craters: { x: number; z: number; radius: number; depth?: number }[] = [];
    scorches: { x: number; z: number; radius: number; strength: number }[] = [];
    water = 0;
    mud = 0;
    relief = 0;
    dig(x: number, z: number, radius: number, depth?: number): void {
        this.craters.push({ x, z, radius, depth });
    }
    scorch(x: number, z: number, radius: number, strength: number): void {
        this.scorches.push({ x, z, radius, strength });
    }
    spill(_fluid: Fluid): void { }
    press(): void { }
    wipeBlood(): void { }
    reliefAt(): number {
        return this.relief;
    }
    waterAt(): number {
        return this.water;
    }
    iceAt(): number {
        return 0;
    }
    mudAt(): number {
        return this.mud;
    }
    snowAt(): number {
        return 0;
    }
    bloodAt(): number {
        return 0;
    }
}
const FRAME_MS = 20;

/** The combat module on a flat map around the middle of the screen, in a match made of plain objects. */
export function createCombat(spec?: (rx: number, ry: number) => TileSpec, theater: TheaterType = TheaterType.Temperate) {
    const world = createMap(16, spec);
    const lighting = createLighting();
    const events = new GameEventBus();
    const scene = createScene();
    scene.camera.position.set(1024, 0, 1024);
    const system = new VfxSystem({
        map: world.map, theater, lighting: lighting.source, scene, speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const combat = new CombatModule();
    const terrain = new TerrainRecorder();
    const blasts: Blast[] = [];
    const { ctx } = system;
    ctx.terrain.install(terrain);
    system.add(combat);
    ctx.signals.blast.on((blast) => void blasts.push({ ...blast }));
    const shroud = { type: ShroudType.Explored };
    const game = {
        currentTick: 0, events, map: world.map, getWorld: () => ({ getAllObjects: () => [] }),
        mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => shroud.type }) },
    };
    let time = 1000;
    system.update(time);
    return {
        ...world, system, ctx, combat, terrain, blasts, events, game, shroud, scene,
        connect: (view: Partial<MatchView> = {}) => system.connect({ game, localPlayer: {}, ...view } as unknown as MatchView),
        /** Lets the match and the screen go on. */
        advance(seconds: number): void {
            for (let left = seconds; left > 0; left -= FRAME_MS / 1000) {
                game.currentTick += 0.6;
                system.update((time += FRAME_MS));
            }
        },
        /** The projectile appears, then the match reports the shot. */
        fire(weapon: MatchWeapon, shooter: MatchObject, goal: Readonly<Point>, victim?: MatchObject): MatchProjectile {
            const { x, y, z } = shooter.position.worldPosition;
            const projectile = createObject('projectile', [x, y + 60, z], {
                fromWeapon: weapon, fromObject: shooter, target: { obj: victim, getWorldCoords: () => goal },
            });
            events.dispatch(new ObjectSpawnEvent(projectile));
            events.dispatch(new WeaponFireEvent(weapon, shooter));
            return projectile;
        },
        /** The projectile disappears, then the match reports the explosion. */
        detonate(projectile: MatchProjectile, at: Readonly<Point>, warhead: unknown = projectile.fromWeapon?.warhead, anim?: string): void {
            Object.assign(projectile, { isSpawned: false, isDestroyed: true, position: { worldPosition: { ...at } } });
            events.dispatch(new ObjectDestroyEvent(projectile, undefined, false));
            events.dispatch(new WarheadDetonateEvent(warhead, { ...at }, anim, false));
        },
    };
}
