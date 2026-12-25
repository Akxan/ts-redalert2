import { SoundKey } from "./SoundKey";
import { ChannelType } from "./ChannelType";
import { SoundType, SoundControl, SoundPriority } from "./SoundSpecs";
import { getVolumeShift } from "./volumeShift";
import { clamp } from "../../util/math";
import { rectEquals } from "../../util/geometry";
import { ShroudType } from "../../game/map/MapShroud";
import { Coords } from "../../game/Coords";
import { isNotNullOrUndefined } from "../../util/typeGuard";
import { isPerformanceFeatureEnabled, measurePerformanceFeature } from "@/performance/PerformanceRuntime";
/** Sounds of the world that are heard at one time, loops not counted. Two big armies in one view ask for up to 90. */
const MAX_SINGLE_SOUNDS = 96;
/** What is loud enough to be heard over a distance at which one notices that sound takes its time. */
const BANGS = /^(Explosion|NukeExplosion|KirovEliteBomb|GenVehicleDie|BuildingGenericDie|PowerPlantDie|DemoTruckDie|MonumentCrumble)/;
interface WorldPosition {
    x: number;
    y: number;
    z: number;
}
interface GameObject {
    position: {
        worldPosition: WorldPosition;
    };
}
interface SoundSpec {
    name: string;
    volume: number;
    minVolume: number;
    type: SoundType[];
    control: Set<SoundControl>;
    priority: SoundPriority;
    limit: number;
    loop?: number;
    range: number;
    vShift?: {
        min: number;
        max: number;
    };
}
interface PlaybackHandle {
    isPlaying(): boolean;
    stop(): void;
    setVolume(volume: number): void;
    setPan(pan: number): void;
}
interface Sound {
    getSoundSpec(key: SoundKey | string): SoundSpec | undefined;
    playWithOptions(spec: SoundSpec, channel: ChannelType, volume: number, pan: number, limit: number, loops: number, way?: SoundWay): PlaybackHandle | undefined;
}
/** What the air between a place and the ear does to a sound: seconds until it arrives, and hertz above which nothing is left of it. */
interface SoundWay {
    readonly delay: number;
    readonly tone?: number;
}
interface Player {
}
interface Shroud {
    getShroudTypeByTileCoords(x: number, y: number, z: number): ShroudType;
}
interface WorldViewportHelper {
    distanceToViewportCenter(pos: WorldPosition): {
        x: number;
        y: number;
    };
    distanceToViewport(pos: WorldPosition): number;
}
interface MapTileIntersectHelper {
    getTileAtScreenPoint(point: {
        x: number;
        y: number;
    }): {
        rx: number;
        ry: number;
    } | undefined;
}
interface World {
    onObjectRemoved: {
        subscribe(handler: (obj: GameObject) => void): void;
        unsubscribe(handler: (obj: GameObject) => void): void;
    };
}
interface WorldScene {
    viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
}
interface Renderer {
    onFrame: {
        subscribe(handler: (time: number) => void): void;
        unsubscribe(handler: (time: number) => void): void;
    };
}
interface SoundInstance {
    spec: SoundSpec;
    gameObject?: GameObject;
    worldPos: WorldPosition;
    handle: PlaybackHandle;
    gain: number;
    volume: number;
    loop: boolean;
}
export class WorldSound {
    /** Lets the bang of an explosion come after its flash. Without it everything is heard at once. */
    throughAir?: (place: WorldPosition) => SoundWay;
    /** Whether the effects have a sound of their own for a signal of the dead, so that the one of the game is not needed. */
    hasOwnHordeSound?: (signal: number) => boolean;
    private static readonly noShroudKeys = [
        SoundKey.BuildingSlam,
        SoundKey.SellSound,
        SoundKey.BuildingGarrisonedSound,
        SoundKey.BuildingRepairedSound,
        SoundKey.SpySatActivationSound,
        SoundKey.SpySatDeactivationSound,
        SoundKey.CloakSound,
        SoundKey.ChronoInSound,
        SoundKey.ChronoOutSound,
        SoundKey.ChuteSound,
    ];
    private sound: Sound;
    private localPlayer: Player;
    private shroud: Shroud;
    private worldViewportHelper: WorldViewportHelper;
    private mapTileIntersectHelper: MapTileIntersectHelper;
    private world: World;
    private worldScene: WorldScene;
    private renderer: Renderer;
    private soundInstances: SoundInstance[] = [];
    private noShroudSpecs: SoundSpec[];
    private lastViewport?: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    private lastUpdate?: number;
    private tileAtViewportCenter?: {
        rx: number;
        ry: number;
    };
    private specCounts = new Map<SoundSpec, number>();
    constructor(sound: Sound, localPlayer: Player, shroud: Shroud, worldViewportHelper: WorldViewportHelper, mapTileIntersectHelper: MapTileIntersectHelper, world: World, worldScene: WorldScene, renderer: Renderer) {
        this.sound = sound;
        this.localPlayer = localPlayer;
        this.shroud = shroud;
        this.worldViewportHelper = worldViewportHelper;
        this.mapTileIntersectHelper = mapTileIntersectHelper;
        this.world = world;
        this.worldScene = worldScene;
        this.renderer = renderer;
        this.noShroudSpecs = WorldSound.noShroudKeys
            .map((key) => {
            const spec = this.sound.getSoundSpec(key);
            if (spec)
                return spec;
            console.warn(`Sound key "${key}" doesn't have a corresponding sound.ini entry`);
        })
            .filter(isNotNullOrUndefined);
    }
    private handleObjectRemoved = (obj: GameObject): void => {
        this.soundInstances.forEach((instance) => {
            if (instance.gameObject === obj) {
                instance.handle.stop();
            }
        });
    };
    private handleFrame = (time: number): void => {
        let shouldUpdate = false;
        if (!this.lastViewport || !rectEquals(this.worldScene.viewport, this.lastViewport)) {
            this.lastViewport = this.worldScene.viewport;
            shouldUpdate = true;
        }
        if (!this.lastUpdate || time - this.lastUpdate >= 200) {
            shouldUpdate = true;
        }
        if (shouldUpdate) {
            this.update();
            this.lastUpdate = time;
        }
    };
    init(): void {
        this.renderer.onFrame.subscribe(this.handleFrame);
        this.world.onObjectRemoved.subscribe(this.handleObjectRemoved);
    }
    /** Whether a recording of the surroundings that the map brings along can be heard right now. */
    get hasAmbience(): boolean {
        return this.soundInstances.some(({ spec, volume, gameObject }) => !gameObject && volume > 0 && spec.name.startsWith("_Amb_"));
    }
    changeLocalPlayer(player: Player, shroud: Shroud): void {
        this.localPlayer = player;
        this.shroud = shroud;
    }
    dispose(): void {
        this.renderer.onFrame.unsubscribe(this.handleFrame);
        this.world.onObjectRemoved.unsubscribe(this.handleObjectRemoved);
        this.soundInstances.forEach((instance) => instance.handle.stop());
    }
    private update(): void {
        measurePerformanceFeature('worldSoundLoopCache', () => isPerformanceFeatureEnabled('worldSoundLoopCache')
            ? this.updateOptimized()
            : this.updateLegacy());
    }
    private updateLegacy(): void {
        const centerTile = this.mapTileIntersectHelper.getTileAtScreenPoint({
            x: this.worldScene.viewport.x + this.worldScene.viewport.width / 2,
            y: this.worldScene.viewport.y + this.worldScene.viewport.height / 2,
        });
        if (centerTile) {
            this.tileAtViewportCenter = centerTile;
            this.cleanOldInstances();
            const specCounts = new Map<SoundSpec, number>();
            for (const instance of this.soundInstances) {
                const worldPos = instance.gameObject?.position.worldPosition ?? instance.worldPos;
                let { volume, pan } = this.computeVolumeAndPan(instance.spec, worldPos, instance.gain);
                if (volume > 0) {
                    const count = specCounts.get(instance.spec) ?? 0;
                    if (instance.loop && count >= instance.spec.limit) {
                        volume = 0;
                    }
                    else {
                        specCounts.set(instance.spec, count + 1);
                    }
                }
                instance.handle.setVolume(volume);
                instance.handle.setPan(pan);
                instance.volume = volume;
            }
        }
    }
    private updateOptimized(): void {
        const centerTile = this.mapTileIntersectHelper.getTileAtScreenPoint({
            x: this.worldScene.viewport.x + this.worldScene.viewport.width / 2,
            y: this.worldScene.viewport.y + this.worldScene.viewport.height / 2,
        });
        if (!centerTile) {
            return;
        }
        this.tileAtViewportCenter = centerTile;
        this.cleanOldInstances();
        this.specCounts.clear();
        for (const instance of this.soundInstances) {
            const worldPos = instance.gameObject?.position.worldPosition ?? instance.worldPos;
            let { volume, pan } = this.computeVolumeAndPan(instance.spec, worldPos, instance.gain);
            if (volume > 0) {
                const count = this.specCounts.get(instance.spec) ?? 0;
                if (instance.loop && count >= instance.spec.limit) {
                    volume = 0;
                }
                else {
                    this.specCounts.set(instance.spec, count + 1);
                }
            }
            instance.handle.setVolume(volume);
            instance.handle.setPan(pan);
            instance.volume = volume;
        }
    }
    private cleanOldInstances(): void {
        this.soundInstances = this.soundInstances.filter((instance) => instance.handle.isPlaying());
    }
    /** Of too many sounds the least important one gives way, or the oldest of these. */
    private limitSingleSounds(): void {
        this.cleanOldInstances();
        const singles = this.soundInstances.filter((instance) => !instance.loop && instance.volume > 0);
        if (singles.length > MAX_SINGLE_SOUNDS) {
            singles.reduce((a, b) => (b.spec.priority < a.spec.priority ? b : a)).handle.stop();
        }
    }
    playEffect(key: SoundKey | string, target: GameObject | WorldPosition, player: Player): PlaybackHandle | undefined {
        const spec = this.sound.getSoundSpec(key);
        if (!spec)
            return;
        if (spec.type.includes(SoundType.Player) && player !== this.localPlayer) {
            return;
        }
        let worldPos: WorldPosition;
        let gameObject: GameObject | undefined;
        if ('position' in target) {
            worldPos = target.position.worldPosition;
            gameObject = target;
        }
        else {
            worldPos = target;
        }
        const isLoop = spec.control.has(SoundControl.Loop) || spec.control.has(SoundControl.Ambient);
        const loops = isLoop ? spec.loop || Number.POSITIVE_INFINITY : 0;
        const gain = getVolumeShift(spec);
        let { volume, pan } = this.computeVolumeAndPan(spec, worldPos, gain);
        let limit = spec.limit;
        if (isLoop && spec.limit) {
            limit = 0;
            this.cleanOldInstances();
            const activeInstances = this.soundInstances.filter((instance) => instance.spec === spec && instance.volume > 0);
            if (activeInstances.length >= spec.limit) {
                volume = 0;
            }
        }
        if (!isLoop && !volume && spec.limit) {
            return;
        }
        const channel = spec.control.has(SoundControl.Ambient) || spec.name.startsWith("_Amb_")
            ? ChannelType.Ambient
            : ChannelType.Effect;
        const way = !isLoop && BANGS.test(spec.name) ? this.throughAir?.(worldPos) : undefined;
        const handle = this.sound.playWithOptions(spec, channel, volume, pan, limit, loops, way);
        if (handle) {
            this.soundInstances.push({
                spec,
                gameObject,
                worldPos,
                handle,
                gain,
                volume,
                loop: isLoop,
            });
            this.limitSingleSounds();
        }
        return handle;
    }
    private computeVolumeAndPan(spec: SoundSpec, worldPos: WorldPosition, gain: number): {
        volume: number;
        pan: number;
    } {
        let volume = (spec.volume / 100) * gain;
        let pan = 0;
        const isGlobal = spec.type.includes(SoundType.Global);
        if (spec.type.includes(SoundType.Screen) || isGlobal) {
            const distanceToCenter = this.worldViewportHelper.distanceToViewportCenter(worldPos);
            pan = clamp(distanceToCenter.x / (this.worldScene.viewport.width / 2), -1, 1);
            const distanceToViewport = this.worldViewportHelper.distanceToViewport(worldPos);
            const falloffDistance = (this.worldScene.viewport.height + this.worldScene.viewport.width) / 2 / 3;
            volume *= (window as any).THREE.MathUtils.lerp(1, 0, Math.min(1, distanceToViewport / falloffDistance));
            if (isGlobal) {
                volume = Math.max(volume, (spec.minVolume / 100) * gain);
            }
        }
        else if (spec.type.includes(SoundType.Local)) {
            if (this.tileAtViewportCenter) {
                const tileDistance = new (window as any).THREE.Vector2(worldPos.x / Coords.LEPTONS_PER_TILE - this.tileAtViewportCenter.rx, worldPos.z / Coords.LEPTONS_PER_TILE - this.tileAtViewportCenter.ry).length();
                const maxRange = spec.range * Math.SQRT2;
                if (maxRange < tileDistance) {
                    volume = 0;
                }
                else {
                    volume *= 1 - Math.min(1, (tileDistance / maxRange) ** 2);
                }
            }
            else {
                volume = 0;
            }
        }
        if (this.noShroudSpecs.includes(spec) &&
            !isGlobal &&
            this.shroud?.getShroudTypeByTileCoords(Math.floor(worldPos.x / Coords.LEPTONS_PER_TILE), Math.floor(worldPos.z / Coords.LEPTONS_PER_TILE), Math.floor(Coords.worldToTileHeight(worldPos.y))) === ShroudType.Unexplored) {
            volume = 0;
        }
        return { volume, pan };
    }
}
