import * as THREE from "three";
import { dugGround } from "@/engine/gfx/material/dugGround";
import { snowCover } from "@/engine/gfx/material/snowCover";
import { setSpare } from "@/engine/gfx/rehearsal/cues";
import { BrokenGround } from "@/engine/renderable/entity/map/BrokenGround";
import { EventType } from "@/game/event/EventType";
import type { TerrainBreachEvent } from "@/game/event/TerrainBreachEvent";
import { RoadBed } from "../breach/road/RoadBed";
import { Surface, type GroundObject, type OccupationChange } from "../core/GroundModel";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { rockMap } from "../breach/RockMap";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { PitFx } from "./crater/PitFx";
import { StrikeCraters } from "./crater/StrikeCraters";
import { blownWater } from "../air/wet/BlownWater";
import { GroundCanvas } from "./GroundCanvas";
import { GroundLook } from "./GroundLook";
import { Levelling } from "./Levelling";
import { MapCraters } from "./MapCraters";
import { getSunshine, MudClimate } from "./MudClimate";
import { readTrackDrift } from "../snow/trackDrift";
import { getPuddleLevel } from "./TerrainFlow";
import { TerrainGrid } from "./TerrainGrid";
import { TerrainPicture, type PictureDetail } from "./TerrainPicture";
import { breakParts, getTileParts, type TileParts } from "./TileParts";
import { LivingWater } from "./water/LivingWater";
interface Detail {
    pages: number;
    /** Cells to work on per frame, and pages to send to the graphics card. */
    work: number;
    uploads: number;
    /** Samples along a line of sight, 0 = craters without depth. */
    steps: number;
    /** Glitter on lakes. */
    waves: number;
    /** How finely the ground is painted where the quality level wants it, see `PictureDetail`. */
    painted: number;
    /** Seconds before the ground is painted again, 0 keeps up with every frame. */
    interval: number;
}
const DETAILS: Record<QualityProfile["tier"], Detail> = {
    [EffectsQuality.Minimal]: { pages: 48, work: 1500, uploads: 1, steps: 0, waves: 0, painted: 0, interval: 0 },
    [EffectsQuality.Low]: { pages: 64, work: 2500, uploads: 2, steps: 0, waves: 0, painted: 1, interval: 0.06 },
    [EffectsQuality.Medium]: { pages: 96, work: 6000, uploads: 3, steps: 8, waves: 1, painted: 2, interval: 0.045 },
    [EffectsQuality.High]: { pages: 160, work: 14000, uploads: 5, steps: 12, waves: 1, painted: 3, interval: 0.03 },
    [EffectsQuality.Ultra]: { pages: 225, work: 25000, uploads: 8, steps: 18, waves: 1, painted: 3, interval: 0 },
};
/** The ground of the battlefield: craters, tracks, puddles, mud, snow and blood that act on each other. */
export class TerrainModule implements VfxModule {
    readonly name = "terrain";
    grid!: TerrainGrid;
    picture!: TerrainPicture;
    private ctx!: VfxContext;
    /** Everything that paints the ground. */
    private ground = new THREE.Object3D();
    private canvas!: GroundCanvas;
    water!: LivingWater;
    private craters?: MapCraters;
    /** Broken ground in the classic view. */
    private broken?: BrokenGround;
    /** A match in which ground can break, until `broken` is there. */
    private world?: VfxWorld;
    private mud!: MudClimate;
    private renderer?: { getWebGLRenderer?(): THREE.WebGLRenderer };
    private pitFx!: PitFx;
    private strikes!: StrikeCraters;
    private parts?: TileParts;
    private detail!: Detail;
    private levelling!: Levelling;
    private lastWeather = "";
    private lastLight = 0;
    /** The 3D view draws the ground. */
    private isHidden = false;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.detail = DETAILS[ctx.quality.tier];
        this.mud = new MudClimate(ctx.ground.isSnowy);
        this.grid = new TerrainGrid(ctx.ground, ctx.random, this.detail.pages);
        this.picture = new TerrainPicture(this.grid, ctx.ground, ctx.light, ctx.view, this.getPictureDetail(ctx.quality));
        this.levelling = new Levelling(this.grid, ctx.models);
        this.grid.onPage = (page, exists) => {
            this.picture.addPage(page, exists);
            if (!exists && !this.grid.isKept(page)) {
                this.craters?.restore(page);
            }
        };
        this.grid.isNear = this.picture.isNear;
        this.updateDepth();
        this.pitFx = new PitFx(ctx, this.grid);
        this.grid.slides.onSlide = this.pitFx.slide;
        this.strikes = new StrikeCraters(ctx, this.grid);
        ctx.zeros.onStrike.on((zero) => this.strikes.start(zero));
        ctx.ground.relief = (x, z) => this.grid.reliefAt(x, z);
        ctx.ground.pool = (x, z) => this.grid.waterAt(x, z);
        ctx.terrain.install(this.grid);
        this.canvas = new GroundCanvas(this.ground, this.picture);
        this.ground.matrixAutoUpdate = false;
        this.ground.add(this.picture.root);
        ctx.root.add(this.ground, this.canvas.cover);
        this.water = new LivingWater(ctx, this.ground);
        ctx.source.map.tileOccupation.onChange.subscribe(this.handleOccupation);
    }
    connect(world: VfxWorld): void {
        const { tileSets, isoPalette } = world.theater;
        try {
            const parts = this.parts = getTileParts(this.ctx.ground, world.game.map.tiles.getAll(), tileSets, isoPalette);
            this.picture.setParts(parts);
            this.water.connect(world, parts);
            const look = new GroundLook(this.ctx.ground, this.ctx.source.map.tiles, this.ctx.ground.isSnowy);
            look.setArt(world.theater);
            this.grid.look = look;
            this.grid.setParts(parts);
            this.connectRoad(world);
        }
        catch (error) {
            // The map only tells what most of a tile is, so roads and coasts get straight edges then.
            console.warn("The pictures of the map tiles could not be read", error);
        }
        this.craters = new MapCraters(world, this.grid, this.ctx.view);
        world.on(EventType.ObjectDestroy, ({ target }: { target: GroundObject }) => {
            if (target.isBuilding()) {
                this.ctx.ground.flatten(target);
            }
        });
        this.renderer = world.renderer;
        this.watchScene(world);
        this.world = world.game.breachTrait ? world : undefined;
    }
    /** In matches where rock breaks, the ground that has moved gets a floor of its own. */
    private connectRoad(world: VfxWorld): void {
        const { game: { breachTrait } } = world, { ctx: { ground }, grid } = this;
        if (breachTrait) {
            const road = grid.road = new RoadBed(grid, ground, breachTrait);
            world.on(EventType.TerrainBreach, ({ cause, cells }: TerrainBreachEvent) => road.move(cells.map(({ tile: { rx, ry } }) => rx + ry * ground.width), cause));
        }
    }
    onContextRestored(): void {
        this.grid.turf.invalidate();
        this.picture.invalidate();
        this.canvas.release();
        this.water.invalidate();
    }
    /** Makes the ground of the whole map as muddy as you like, 0 to 1, for tests and the lab. The weather takes it from there. */
    soak(mud: number): void {
        this.mud.soak(mud);
    }
    update({ dt, time, realDt }: VfxFrame): void {
        const { turned } = this.ctx.ground.motion;
        if (turned.length) {
            this.turn(turned);
        }
        this.readWeather(dt);
        this.levelling.update();
        this.craters?.update(time);
        this.water.update(dt, time);
        if (dt > 0) {
            this.pitFx.update(dt);
            this.grid.update(dt, this.detail.work, this.picture.isVisible);
            this.strikes.update(dt, this.detail.work);
        }
        this.grid.recall();
        this.grid.turf.send(realDt, this.picture.isVisible);
        this.picture.updateShader(this.renderer?.getWebGLRenderer?.());
        this.picture.wind.update(this.ctx.wind, dt);
        this.showBroken();
        if (this.ctx.ground.motion.touched.length || turned.length) {
            this.canvas.expire();
        }
        this.picture.update(time, realDt, this.water.isShown ? 0 : this.detail.waves, this.detail.uploads);
        this.canvas.advance(realDt);
        if (this.lastLight !== this.ctx.light.version) {
            this.lastLight = this.ctx.light.version;
            this.canvas.expire();
        }
    }
    onQualityChange(profile: QualityProfile): void {
        this.detail = { ...DETAILS[profile.tier], pages: this.detail.pages };
        this.updateDepth();
        this.picture.setDetail(this.getPictureDetail(profile));
    }
    /** Leaves the drawing to the 3D view. The picture and the water go on working out what it needs. */
    set isDrawnIn3D(isDrawnIn3D: boolean) {
        this.picture.isDrawnIn3D = this.water.isDrawnIn3D = this.isHidden = isDrawnIn3D;
        [this.ground, this.canvas.cover].forEach((object) => setSpare(object, isDrawnIn3D));
        if (this.broken) {
            this.broken.isDrawnIn3D = isDrawnIn3D;
        }
        this.updateDepth();
    }
    /** At the lowest levels the classic picture only shades its craters, but the 3D view digs them at every level. */
    private updateDepth(): void {
        this.grid.isFlat = !this.detail.steps && !this.isHidden;
    }
    dispose(): void {
        const { ctx } = this;
        ctx.source.map.tileOccupation.onChange.unsubscribe(this.handleOccupation);
        ctx.terrain.install();
        ctx.ground.relief = ctx.ground.pool = undefined;
        snowCover.value = 0;
        dugGround.dugSoaked.value = 0;
        ctx.root.remove(this.ground, this.canvas.cover);
        this.craters?.dispose();
        this.strikes?.clear();
        if (this.broken) {
            ctx.root.remove(this.broken.root);
            this.broken.dispose();
        }
        this.water.dispose();
        this.canvas.dispose();
        this.picture.dispose();
        this.grid.turf.dispose();
    }
    /** Another camera than that of the match, like the one of the 3D view, sees the ground without the canvas. */
    private watchScene({ worldScene, guard, onDispose }: VfxWorld): void {
        const scene: THREE.Scene | undefined = worldScene?.scene;
        if (scene) {
            const original = scene.onBeforeRender;
            scene.onBeforeRender = guard((renderer, _scene, camera) => {
                const isOwn = this.picture.isPainted && !this.isHidden && camera === worldScene.camera;
                this.canvas.prepare(renderer, isOwn ? worldScene.camera : undefined, this.detail.interval);
            });
            onDispose(() => (scene.onBeforeRender = original));
        }
    }
    rehearse(): void {
        this.showBroken();
    }
    private showBroken(): void {
        const { world, ctx: { ground, light, root }, picture } = this, { tileLayer, mapSurface } = world?.mapRenderable ?? {};
        // The pictures of the map are made for its first frame.
        if (world && tileLayer?.atlas) {
            this.world = undefined;
            const { game: { map: { tiles } }, theater } = world, loose = ground.findLoose();
            // Whoever comes into a running match finds ground that has broken before.
            if (loose.length) {
                this.turn(loose);
            }
            try {
                this.broken = new BrokenGround(ground, light, picture, rockMap.uniforms, tileLayer, mapSurface, theater.isoPalette, (rx, ry) => tiles.getByMapCoords(rx, ry));
                this.broken.isDrawnIn3D = this.isHidden;
                this.broken.show(loose);
                root.add(this.broken.root);
            }
            catch (error) {
                console.warn("The classic view cannot show how the ground breaks", error);
            }
        }
        this.broken?.update();
    }
    private getPictureDetail({ paintedGround }: QualityProfile): PictureDetail {
        const { steps, painted } = this.detail;
        return { steps, painted: paintedGround ? painted : 0 };
    }
    private readWeather(dt: number): void {
        const { weather, wind } = this.ctx;
        const { rain, snowfall, wetness, snow, heat, parched, gale } = weather;
        const { climate } = this.grid;
        if (weather.soil) {
            this.mud.copy(weather.soil);
        }
        else {
            this.mud.update(dt, weather, Math.hypot(wind.x, wind.z));
        }
        Object.assign(climate, { rain, snowfall, wetness, snow, heat, parched, gale });
        this.grid.turf.sun = getSunshine(weather.kind) * (1 - rain) * (1 - snowfall);
        snowCover.value = snow;
        climate.mud = this.mud.mud;
        climate.frozen = this.mud.frozen;
        dugGround.dugSoaked.value = Math.max(0.55 * wetness, climate.mud);
        climate.drift = readTrackDrift(wind);
        blownWater.moisture.puddles = getPuddleLevel(climate);
        blownWater.moisture.thawed = climate.frozen ? 0 : 1;
        // Pages at rest have to notice that something changes.
        const state = [rain > 0.01, snowfall > 0.01, climate.frozen, Math.round(wetness * 8), Math.round(snow * 8), Math.round(climate.mud * 8), climate.drift.rate > 0].join();
        if (state !== this.lastWeather) {
            this.lastWeather = state;
            this.grid.wake();
        }
    }
    /** Ground has broken: other earth lies there from now on, without the marks of the old one. */
    private turn(cells: readonly number[]): void {
        if (this.parts) {
            breakParts(this.parts, this.ctx.ground, cells);
        }
        this.picture.turn(cells);
        this.grid.reshape(cells);
        this.water.turn(cells);
    }
    private handleOccupation = ({ type, tiles, object }: OccupationChange): void => {
        if (type === "added" && object.isBuilding()) {
            for (const { rx, ry } of tiles) {
                if (this.ctx.ground.surfaceAt((rx + 0.5) * 256, (ry + 0.5) * 256) !== Surface.Water) {
                    this.levelling.add(rx, ry, object);
                }
            }
        }
    };
}
