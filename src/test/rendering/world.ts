import * as THREE from 'three';
import { Renderer } from '../../engine/gfx/Renderer';
import { IsoCoords } from '../../engine/IsoCoords';
import { ImageFinder } from '../../engine/ImageFinder';
import { Lighting } from '../../engine/Lighting';
import { MapLighting } from '../../data/map/MapLighting';
import { LightingType } from '../../engine/type/LightingType';
import { WorldScene } from '../../engine/renderable/WorldScene';
import { ShpRenderable } from '../../engine/renderable/ShpRenderable';
import { EntityContainer } from '../../engine/gfx/EntityContainer';
import { MapRenderable } from '../../engine/renderable/entity/map/MapRenderable';
import { ShadowQuality } from '../../engine/renderable/entity/unit/ShadowQuality';
import { VxlBuilderFactory } from '../../engine/renderable/builder/VxlBuilderFactory';
import { Coords } from '../../game/Coords';
import { MapShroud } from '../../game/map/MapShroud';
import type { Tile } from '../../game/map/TileCollection';
import { BoxedVar } from '../../util/BoxedVar';
import { EventDispatcher } from '../../util/event';
import {
    createPalette, createShroudFile, createSpriteFile, createTiles, createVoxelFile, FakeTileSets, seeded, type Relief,
} from './worldFixture';

/**
 * Battlefield built from the real map, unit and scene classes with drawn assets.
 * Query: map=100x100 view=1280x720 vehicles infantry buildings trees shadows=0..3 relief=natural|rough seed manual=1
 */
const query = new URLSearchParams(location.search);
const size = (name: string, fallback: string) => (query.get(name) ?? fallback).split('x').map(Number) as [number, number];
const count = (name: string, fallback: number) => Number(query.get(name) ?? fallback);
const [mapWidth, mapHeight] = size('map', '100x100');
const [viewWidth, viewHeight] = size('view', '1280x720');
const random = seeded(count('seed', 7));
const output = document.querySelector('pre')!;

const tileSets = new FakeTileSets(random);
const tiles = createTiles(mapWidth, mapHeight, tileSets, random, (query.get('relief') ?? 'natural') as Relief);
const allTiles = tiles.getAll();
IsoCoords.init({ x: 0, y: 0 });
const isoPalette = createPalette();
const housePalettes = [[200, 40, 30], [40, 90, 200], [220, 180, 40], [60, 170, 70]].map((color) => createPalette(color as [number, number, number]));
const theater = { isoPalette, tileSets, settings: { extension: '.tem', newTheaterChar: 't' }, getPalette: () => isoPalette };
const sprites = {
    tree: Array.from({ length: 6 }, (_, i) => createSpriteFile(`tree${i}.shp`, 60, 72, 1, random, 64)),
    ore: Array.from({ length: 4 }, (_, i) => createSpriteFile(`ore${i}.shp`, 60, 30, 3, random, 32)),
    crater: createSpriteFile('crater.shp', 60, 30, 1, random, 224),
    infantry: createSpriteFile('infantry.shp', 40, 36, 24, random),
    building: Array.from({ length: 4 }, (_, i) => createSpriteFile(`building${i}.shp`, 220, 170, 4, random, 224)),
};
const images = new Map<string, any>([['shroud.shp', createShroudFile()]]);
const objectArts = new Map<string, any>();
function registerArt(name: string, file: any, extra: Record<string, unknown> = {}) {
    images.set(`${name}.shp`, file);
    objectArts.set(name, {
        imageName: name, useTheaterExtension: false, hasShadow: true, flat: false, paletteType: 'iso', customPaletteName: undefined,
        lightingType: LightingType.Full, getDrawOffset: () => ({ x: 0, y: 0 }), ...extra,
    });
    return { name, type: 0, isAnimated: false };
}
const treeRules = sprites.tree.map((file, i) => registerArt(`tree${i}`, file));
const oreRules = sprites.ore.map((file, i) => registerArt(`ore${i}`, file, { hasShadow: false }));
const smudgeRules = [registerArt('crater', sprites.crater, { hasShadow: false, flat: true })];
const rules = {
    terrainRules: new Map(treeRules.map((rule) => [rule.name, rule])),
    overlayRules: new Map(oreRules.map((rule) => [rule.name, rule])),
    smudgeRules: new Map(smudgeRules.map((rule) => [rule.name, rule])),
    getOverlayId: () => 102,
    radiation: { radLevelMax: 500, radLightFactor: 0.1, radColor: [0, 255, 0] },
};
const art = { hasObject: (name: string) => objectArts.has(name), getObject: (name: string) => objectArts.get(name), getAnimation: () => undefined as undefined };
const imageFinder = new ImageFinder(images, theater);
const gameMap = {
    tiles,
    tileOccupation: { onChange: new EventDispatcher() },
    mapBounds: {
        getClampedFullSize: () => ({ x: 0, y: 0, width: mapWidth, height: mapHeight }),
        getLocalSize: () => ({ x: 0, y: 0, width: mapWidth, height: mapHeight }),
        onLocalResize: new EventDispatcher(),
    },
};
const radiation = { onChange: new EventDispatcher(), getRadLevel: () => 0 };
const shroud = new MapShroud().fromTiles(tiles as any);
const lighting = new Lighting();
const baseLight = new MapLighting();
Object.assign(baseLight, { level: 0.032, ambient: 0.85, red: 1, green: 0.96, blue: 0.9, ground: 0.05 });
lighting.applyAmbientOverride(baseLight);

const renderer = new Renderer(viewWidth, viewHeight);
renderer.init(document.getElementById('render')!);
const shadows = new BoxedVar<ShadowQuality>(count('shadows', ShadowQuality.High));
const world = WorldScene.factory({ x: 0, y: 0, width: viewWidth, height: viewHeight }, new BoxedVar(true), shadows);
const center = IsoCoords.screenTileToWorld(mapWidth / 2, mapHeight / 2);
world.setLightFocusPoint(center.x, center.y);
world.setShadowReceiverHeights(Coords.tileHeightToWorld(tiles.getMinTileHeight()), Coords.tileHeightToWorld(tiles.getMaxTileHeight() + 4));
world.applyLighting(lighting);
const wireframes = new BoxedVar(false);
const gameSpeed = new BoxedVar(1);
const map = new MapRenderable(gameMap, query.get('shroud') === '0' ? undefined : shroud, radiation, lighting, theater, rules, art, imageFinder,
    world.camera, wireframes, gameSpeed, undefined, true);
world.add(map as any);
const units = new EntityContainer(world.camera);
world.add(units);
lighting.onChange.subscribe((changed: Tile[] | undefined) => {
    world.applyLighting(lighting as any);
    map.updateLighting(changed);
});

const mapPixels = { width: (2 * mapWidth - 1) * 30, height: mapHeight * 30 };
/** Position on the terrain below a map pixel, so units follow plateaus like in a match. */
function groundAt(px: number, py: number): THREE.Vector3 {
    const dx = Math.floor(px / 30), dy = Math.floor(py / 15);
    const tile = tiles.getByDisplayCoords(dx, dy - ((dx + dy) % 2 ? 1 : 0)) ?? allTiles[0];
    return Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z) as any;
}
interface Mover {
    get3DObject(): THREE.Object3D | undefined;
    create3DObject(): void;
    update(time: number): void;
}
const node = (...children: THREE.Object3D[]) => {
    const object = new THREE.Object3D();
    object.matrixAutoUpdate = false;
    object.add(...children);
    return object;
};
const voxelFiles = Array.from({ length: 10 }, () => createVoxelFile(random, 14));
const voxelBuilders = new VxlBuilderFactory({ get: (section: any) => section.geometry } as any, true, world.camera);
class Unit implements Mover {
    protected object?: THREE.Object3D;
    protected readonly path = { x: 0, y: 0, rx: 40 + random() * 260, ry: 20 + random() * 120, speed: 0.0001 + random() * 0.0004, phase: random() * 6.28 };
    protected readonly position = new THREE.Vector3();
    constructor(protected readonly moves: boolean) {
        // Half of the units fight in the middle of the map, the rest are spread out.
        const spread = random() < 0.5 ? 1 : 0.3;
        this.path.x = (0.5 + (random() - 0.5) * spread) * mapPixels.width;
        this.path.y = (0.5 + (random() - 0.5) * spread) * mapPixels.height;
        this.place(0);
    }
    get3DObject() {
        return this.object;
    }
    create3DObject() { }
    update(_time: number) { }
    getPosition() {
        return this.position;
    }
    /** Called at simulation rate, like position changes in a match. */
    place(time: number) {
        const { x, y, rx, ry, speed, phase } = this.path;
        const angle = this.moves ? phase + time * speed : phase;
        this.position.copy(groundAt(x + Math.cos(angle) * rx, y + Math.sin(angle) * ry));
        this.move();
    }
    protected move() {
        if (this.object) {
            this.object.position.copy(this.position);
            this.object.matrix.setPosition(this.position);
            this.object.matrixWorldNeedsUpdate = true;
        }
    }
}
class VehicleUnit extends Unit {
    private turret!: THREE.Object3D;
    private heading!: THREE.Object3D;
    create3DObject() {
        if (this.object) {
            return;
        }
        const file = voxelFiles[Math.floor(random() * voxelFiles.length)];
        const builder = voxelBuilders.create(file as any, undefined, housePalettes, housePalettes[Math.floor(random() * 4)]);
        const model = builder.build();
        this.turret = builder.getSection('turret')!;
        (builder as any).setExtraLight(new THREE.Vector3(0.05, 0.02, 0));
        this.heading = node(node(node(model)));
        this.object = node(node(node(this.heading)));
        this.move();
    }
    update(time: number) {
        if (!this.moves) {
            return;
        }
        this.heading.rotation.y = time * 0.0005 + this.path.phase;
        this.heading.updateMatrix();
        this.turret.rotation.z = Math.sin(time * 0.001 + this.path.phase);
        this.turret.updateMatrix();
    }
}
class SpriteUnit extends Unit {
    private sprite!: ShpRenderable;
    constructor(moves: boolean, private readonly file: any, private readonly frames: number) {
        super(moves);
    }
    create3DObject() {
        if (this.object) {
            return;
        }
        this.sprite = ShpRenderable.factory(this.file, housePalettes[0], world.camera, { x: 0, y: 0 }, true);
        this.sprite.setBatched(true);
        this.sprite.setBatchPalettes(housePalettes);
        this.sprite.setPalette(housePalettes[Math.floor(random() * 4)]);
        this.sprite.setExtraLight(new THREE.Vector3(-0.05, -0.05, -0.02));
        this.sprite.create3DObject();
        this.object = node(node(this.sprite.get3DObject()!));
        this.move();
    }
    update(time: number) {
        if (this.moves) {
            this.sprite.setFrame(Math.floor(time / 90 + this.path.phase * 7) % this.frames);
        }
    }
}
const movers: Unit[] = [
    ...Array.from({ length: count('vehicles', 260) }, (_, i) => new VehicleUnit(i % 4 !== 0)),
    ...Array.from({ length: count('infantry', 320) }, (_, i) => new SpriteUnit(i % 3 !== 0, sprites.infantry, 24)),
    ...Array.from({ length: count('buildings', 70) }, () => new SpriteUnit(false, sprites.building[Math.floor(random() * 4)], 4)),
];
units.add(...movers as any[]);
const start = { x: Math.round(mapPixels.width / 2), y: Math.round(mapPixels.height / 2) };
/** Map pixels start at the top left corner of the map, camera pan at the world origin. */
function pan(x: number, y: number, zoom = 1) {
    world.cameraPan.setPan({ x: x - (mapWidth - 1) * 30, y: y + (mapWidth + 1) * 15 });
    (world.cameraZoom as any).zoom = zoom;
}
pan(start.x, start.y);

const mapObject = (rule: { name: string }, tile: Tile) => ({
    name: rule.name, rules: { ...rule, wall: false }, art: objectArts.get(rule.name), tile,
    getFoundation: () => ({ width: 1, height: 1 }), position: { worldPosition: Coords.tile3dToWorld(tile.rx, tile.ry, tile.z) },
});
renderer.addScene(world);
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
const mapSprites: { layer: any; layerRules: typeof treeRules; object: ReturnType<typeof mapObject> }[] = [];
function addMapSprite(layer: any, layerRules: typeof treeRules) {
    const tile = pick(allTiles), rule = pick(layerRules);
    const object = mapObject(rule, tile);
    object.rules = rule as any;
    layer.addObject(object);
    mapSprites.push({ layer, layerRules, object });
}
function decorate() {
    const layers = [[map.terrainLayer, treeRules, count('trees', 900)], [map.overlayLayer, oreRules, count('ore', 1200)], [map.smudgeLayer, smudgeRules, 300]] as const;
    for (const [layer, layerRules, amount] of layers) {
        for (let i = 0; i < amount; i++) {
            addMapSprite(layer, layerRules);
        }
    }
}
/** Ore grows and is harvested, trees fall, craters appear. */
function changeMapSprites(times: number) {
    for (let i = 0; i < times; i++) {
        const index = Math.floor(random() * mapSprites.length);
        const { layer, layerRules, object } = mapSprites[index];
        if (i % 3 === 0) {
            layer.setObjectFrame(object, Math.floor(random() * layer.getObjectFrameCount(object)));
        }
        else if (i % 3 === 1) {
            layer.removeObject(object);
            mapSprites.splice(index, 1);
        }
        else {
            addMapSprite(layer, layerRules);
        }
    }
    lighting.forceUpdate([]);
}
renderer.update(0);
decorate();
map.updateLighting(undefined);

let ticks = 0;
/** One simulation step at 15 per second: units change position and look around. */
function tick() {
    const time = ++ticks * (1000 / 15);
    for (const mover of movers) {
        mover.place(time);
    }
    if (ticks % 3 === 0) {
        for (let i = 0; i < 6; i++) {
            const mover = movers[Math.floor(random() * movers.length)];
            const { x, z } = mover.getPosition();
            const tile = tiles.getByMapCoords(Math.floor(x / 256), Math.floor(z / 256));
            if (tile) {
                shroud.revealAround(tile, 5);
            }
        }
        shroud.update();
    }
}
function reveal(radius = 60) {
    const middle = groundAt(start.x, start.y);
    const tile = tiles.getByMapCoords(Math.floor(middle.x / 256), Math.floor(middle.z / 256))!;
    shroud.revealAround(tile, radius);
    shroud.update();
}
reveal(Number(query.get('reveal') ?? 40));
function frame(time: number) {
    renderer.update(time);
    renderer.render();
}
function pixels(): Uint8Array {
    const gl = (renderer as any).renderer.getContext() as WebGL2RenderingContext;
    const data = new Uint8Array(viewWidth * viewHeight * 4);
    gl.readPixels(0, 0, viewWidth, viewHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return data;
}
function flash(level: number) {
    const light = new MapLighting().copy(baseLight);
    light.ambient += level;
    light.blue += level * 0.5;
    lighting.applyAmbientOverride(light);
}
/** Local light, like radiation or a lit wreck. */
function lightTile(px: number, py: number, radius: number, intensity: number) {
    const middle = groundAt(px, py);
    const rx = Math.floor(middle.x / 256), ry = Math.floor(middle.z / 256);
    const changed: Tile[] = [];
    for (let x = -radius; x <= radius; x++) {
        for (let y = -radius; y <= radius; y++) {
            const tile = tiles.getByMapCoords(rx + x, ry + y);
            if (tile && x * x + y * y <= radius * radius) {
                lighting.addTileLight(tile as any, { intensity, red: 0, green: intensity, blue: 0 });
                changed.push(tile);
            }
        }
    }
    lighting.forceUpdate(changed);
}
const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
async function run() {
    const samples = 300, warmup = 60;
    const cost: number[] = [];
    let last = await nextFrame(), interval = 0;
    for (let i = 0; i < warmup + samples; i++) {
        const now = await nextFrame();
        if (i % 4 === 0) {
            tick();
        }
        pan(start.x + Math.round(Math.sin(i / 40) * 600), start.y + Math.round(Math.cos(i / 55) * 300));
        const begin = performance.now();
        frame(now);
        if (i >= warmup) {
            cost.push(performance.now() - begin);
            interval += now - last;
        }
        last = now;
    }
    cost.sort((a, b) => a - b);
    const { calls, triangles } = (renderer as any).renderer.info.render;
    output.textContent = `${allTiles.length} cells · ${movers.length} units · ${viewWidth} × ${viewHeight}\n` +
        `frame work median ${cost[samples >> 1].toFixed(2)} ms · p95 ${cost[Math.floor(samples * 0.95)].toFixed(2)} ms · ` +
        `${(samples * 1000 / interval).toFixed(1)} fps · ${calls} draws · ${Math.round(triangles)} triangles`;
}
(window as any).worldFixture = {
    renderer, world, map, units, movers, shroud, lighting, start, tick, frame, pan, pixels, flash, lightTile, reveal, shadows, mapPixels, changeMapSprites,
};
if (query.get('manual')) {
    output.textContent = 'Ready';
}
else {
    run().catch((error) => { output.textContent = String(error); });
}
