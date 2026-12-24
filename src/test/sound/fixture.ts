import { spyOn } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { DataStream } from '@/data/DataStream';
import { IniFile } from '@/data/IniFile';
import { MixFile } from '@/data/MixFile';
import { Eva } from '@/engine/sound/Eva';
import { EvaSpecs } from '@/engine/sound/EvaSpecs';
import { Sound } from '@/engine/sound/Sound';
import { SoundSpecs } from '@/engine/sound/SoundSpecs';
import { WorldSound } from '@/engine/sound/WorldSound';
import { ObjectType } from '@/engine/type/ObjectType';
import { Art } from '@/game/art/Art';
import { GameEventBus } from '@/game/GameEventBus';
import { SideType } from '@/game/SideType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { Rules } from '@/game/rules/Rules';
import { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';
import { SoundHandler } from '@/gui/screen/game/SoundHandler';
import { EventDispatcher } from '@/util/event';

const PUBLIC = path.join(import.meta.dir, '../../../public');

function openMix(archive: string): MixFile {
    const { buffer, byteOffset, byteLength } = readFileSync(path.join(PUBLIC, archive));
    return new MixFile(new DataStream(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer));
}
/** The lists of the original game as they come with the engine. */
function readGameData() {
    const log = spyOn(console, 'log').mockImplementation(() => { });
    const mix = openMix('ini.mix');
    const changes = openMix('res/ra2cd.mix');
    const rulesIni = new IniFile(mix.openFile('rules.ini')).mergeWith(new IniFile(changes.openFile('rulescd.ini')));
    const artIni = new IniFile(mix.openFile('art.ini')).mergeWith(new IniFile(changes.openFile('artcd.ini')));
    const rules = new Rules(rulesIni) as any;
    const data = {
        rules,
        art: new Art(rules, artIni, undefined, undefined),
        audioVisual: rulesIni.getSection('AudioVisual')!,
        soundIni: new IniFile(mix.openFile('sound.ini')),
        soundSpecs: new SoundSpecs(new IniFile(mix.openFile('sound.ini'))),
        evaIni: new IniFile(mix.openFile('eva.ini')),
    };
    log.mockRestore();
    return data;
}
let gameData: ReturnType<typeof readGameData> | undefined;
export const getGameData = () => (gameData ??= readGameData());

export class FakeHandle {
    volume: number;
    pan = 0;
    private isRunning = true;
    constructor(public readonly files: string[], volume: number, public readonly isLoop: boolean) {
        this.volume = volume;
    }
    isPlaying(): boolean {
        return this.isRunning;
    }
    stop(): void {
        this.isRunning = false;
    }
    setVolume(volume: number): void {
        this.volume = volume;
    }
    setPan(pan: number): void {
        this.pan = pan;
    }
}
/** Notes what is played instead of playing it. Sounds go on until somebody stops them. */
export class FakeAudioSystem {
    handles: FakeHandle[] = [];
    private start(files: string[], volume: number = 1, isLoop: boolean = false): FakeHandle {
        const handle = new FakeHandle(files, volume, isLoop);
        this.handles.push(handle);
        return handle;
    }
    playWavFile(file: string, _channel: number, volume?: number, _pan?: number, _delay?: number, _rate?: number, loop?: boolean): FakeHandle {
        return this.start([file], volume, loop);
    }
    playWavSequence(files: string[], _channel: number, volume?: number): FakeHandle {
        return this.start(files, volume);
    }
    playWavLoop(files: string[], _channel: number, volume?: number): FakeHandle {
        return this.start(files, volume, true);
    }
    /** Lets everything that is no loop come to its end. */
    finish(): void {
        this.handles.filter((handle) => !handle.isLoop).forEach((handle) => handle.stop());
    }
}
/** The sound classes of the game over the lists of the original game. All files are there except for the missing ones. */
export function createSound(missingFiles: string[] = []) {
    const { soundSpecs, audioVisual } = getGameData();
    const audioSystem = new FakeAudioSystem();
    const audioFiles = { has: (name: string) => !missingFiles.includes(name), get: (name: string) => name };
    const sound = new Sound(audioSystem as any, audioFiles, soundSpecs, { ini: audioVisual }, {} as Document);
    return { sound: sound as any, audioSystem };
}
export interface FakeView {
    /** Distance of everything to the screen in pixels. */
    distance: number;
}
export function createWorldSound(sound: any, localPlayer: any, view: FakeView = { distance: 0 }) {
    (globalThis as any).window ??= {};
    (globalThis as any).window.THREE ??= THREE;
    const onFrame = new EventDispatcher<unknown, number>();
    const onObjectRemoved = new EventDispatcher<unknown, any>();
    const worldSound = new WorldSound(sound, localPlayer, undefined as any, {
        distanceToViewportCenter: () => ({ x: 0, y: 0 }),
        distanceToViewport: () => view.distance,
    }, { getTileAtScreenPoint: () => ({ rx: 0, ry: 0 }) }, { onObjectRemoved: onObjectRemoved.asEvent() } as any, {
        viewport: { x: 0, y: 0, width: 800, height: 600 },
    }, { onFrame: onFrame.asEvent() } as any);
    worldSound.init();
    return { worldSound, onFrame, onObjectRemoved };
}
export function createPlayer(name: string, more: Record<string, unknown> = {}): any {
    return { name, color: { asHexString: () => '#ffffff' }, buildings: new Set(), isObserver: false, defeated: false, production: { getAvailableObjects: () => [] }, ...more };
}
export function createObject(name: string, type: ObjectType, owner: any, more: Record<string, unknown> = {}): any {
    const { rules, art } = getGameData();
    return {
        name, owner, rules: rules.getObject(name, type), art: art.getObject(name, type), tile: { rx: 5, ry: 5, z: 0 },
        position: { worldPosition: new THREE.Vector3() },
        isSpawned: true, isDestroyed: false, isCrashing: false, deathType: DeathType.Normal, infDeathType: InfDeathType.Gunfire, zone: ZoneType.Ground,
        unitOrderTrait: { getCurrentTask: () => undefined },
        isTechno: () => true, isUnit: () => type !== ObjectType.Building, isBuilding: () => type === ObjectType.Building,
        isInfantry: () => type === ObjectType.Infantry, isVehicle: () => type === ObjectType.Vehicle, isAircraft: () => type === ObjectType.Aircraft,
        ...more,
    };
}
/** A match of the player "me" with an ally and an enemy. Only its events are real, everything is on the screen. */
export function createMatch({ missingFiles = [], player = createPlayer('me') }: {
    missingFiles?: string[];
    player?: any;
} = {}) {
    const { rules, art, evaIni } = getGameData();
    const { sound, audioSystem } = createSound(missingFiles);
    const { worldSound, onFrame, onObjectRemoved } = createWorldSound(sound, player);
    const ally = createPlayer('ally');
    const enemy = createPlayer('enemy');
    const events = new GameEventBus();
    const names: string[] = [];
    const eva = new Eva(new EvaSpecs(SideType.GDI).readIni(evaIni), sound, { onFrame: onFrame.asEvent() } as any);
    eva.init();
    const say = eva.play.bind(eva);
    eva.play = (name, queue) => {
        names.push(name);
        say(name, queue);
    };
    const start = sound.playWithOptions.bind(sound);
    sound.playWithOptions = (spec: any, ...rest: any[]) => {
        names.push(spec.name);
        return start(spec, ...rest);
    };
    const messageList = new MessageList(10, 6, player);
    const occupied = new Map<any, any>();
    const game = {
        rules, art, events,
        alliances: { areAllied: (a: any, b: any) => a !== b && a !== enemy && b !== enemy },
        map: {
            getGroundObjectsOnTile: () => [] as any[],
            tileOccupation: { isTileOccupiedBy: (tile: any, building: any) => occupied.get(building) === tile },
        },
    };
    const handler = new SoundHandler(game, worldSound, eva, sound, events, messageList, { get: (...text: unknown[]) => text.join(' ') }, player);
    handler.init();
    return {
        handler, game, sound, audioSystem, onFrame, onObjectRemoved, messageList, occupied, player, ally, enemy,
        /** Sends an event and returns the names of all that is played for it. */
        send(event: any): string[] {
            events.dispatch(event);
            return names.splice(0);
        },
        takeNames: () => names.splice(0),
    };
}
