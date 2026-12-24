import * as THREE from 'three';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { Renderer } from '@/engine/gfx/Renderer';
import { EffectsQuality, getQualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import { CLASSIC_PITCH, PIXEL_IN_WORLD, ViewRig } from '@/engine/view3d/camera/ViewRig';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import type { ModelDef } from '@/engine/view3d/model/ModelPack';
import { View3D } from '@/engine/view3d/View3D';
import { PlainGround } from './PlainGround';
export type DayTime = 'day' | 'dusk' | 'night';
export interface StageSettings {
    color: number;
    state: string;
    clip: string;
    rust: number;
    soot: number;
    mud: number;
    snow: number;
    wet: number;
    dayTime: DayTime;
    ground: Surface;
    /** The view walks around the model by itself. */
    circles: boolean;
    moves: boolean;
    drives: boolean;
    works: boolean;
    turretTurns: boolean;
}
const LIGHTS: Record<DayTime, { sun: number[]; shade: number[]; tint: number[]; sky: number }> = {
    day: { sun: [1.12, 1.07, 0.96], shade: [0.5, 0.52, 0.72], tint: [1, 1, 1], sky: 0.07 },
    dusk: { sun: [1.2, 0.86, 0.58], shade: [0.42, 0.37, 0.6], tint: [1, 0.96, 0.94], sky: 0.05 },
    night: { sun: [0.4, 0.5, 0.76], shade: [0.17, 0.21, 0.42], tint: [0.92, 0.96, 1.06], sky: 0.03 },
};
const LOWEST_ZOOM = 0.25;
const HIGHEST_ZOOM = 8;
const BEST_ZOOM = 5;
const CAMERA_DISTANCE = 20000;
/** World units per second. */
const DRIVE_SPEED = 330;
const CIRCLE = 1700;
const BUILD_TIME = 4.5;
/** How fast people get along, world units per second. */
const WALKING: Record<string, number> = { Walk: 170, Panic: 300, Crawl: 70, Swim: 110 };
const WORK = /^(cutter|conveyor|pour|spark|field|mixer|saw)/;
const FLYING_HEIGHT = 330;
/** Doors and lids. The game opens them, they do not swing by the clock. */
const DOORS = /^(G|N)A(WEAP|GATE|MISL)|^NAWEAP|^lift|^ramp/;
interface Stand {
    figure: Figure;
    def: ModelDef;
    home: THREE.Vector3;
    /** Time it has been standing here, for movements that begin with a click. */
    phase: number;
}
/** Shows models in the light, on the ground and with the weather of the battlefield. */
export class ModelStage {
    readonly settings: StageSettings = {
        color: 0xc22018, state: '', clip: 'Ready', rust: 0, soot: 0, mud: 0, snow: 0, wet: 0, dayTime: 'day', ground: Surface.Grass,
        circles: true, moves: true, drives: false, works: false, turretTurns: false,
    };
    readonly rig = new ViewRig();
    private readonly renderer: Renderer;
    private readonly camera = new THREE.OrthographicCamera();
    private readonly viewport = { x: 0, y: 0, width: 1, height: 1 };
    private readonly view: View3D;
    private readonly ground: PlainGround;
    private readonly centre = new THREE.Vector3();
    /** By how much the player has moved the view. */
    private readonly shift = new THREE.Vector3();
    private stands: Stand[] = [];
    private zoom = 2;
    private targetZoom = 2;
    private clock = 0;
    private way = 0;
    private walked = 0;
    /** How far aircraft have taken off, 0..1. */
    private lift = 0;
    private clipTime = 0;
    private built = 1;
    private door = 0;
    private wantsDoor = false;
    private lastTime?: number;
    private request = 0;
    private isNew = true;
    private readonly side = new THREE.Vector3();
    constructor(container: HTMLElement, readonly library: ModelLibrary, tier: QualityTier = EffectsQuality.Ultra) {
        this.renderer = new Renderer(1, 1);
        this.renderer.init(container);
        this.view = new View3D({ scene: new THREE.Scene(), camera: this.camera, rig: this.rig }, library);
        this.view.setQuality(getQualityProfile(tier), 4096);
        this.ground = new PlainGround(this.view.pipeline.uniforms);
        this.view.pipeline.land.add(this.ground.group);
        this.renderer.addScene({
            scene: new THREE.Scene(), camera: this.camera, viewport: this.viewport, pipeline: this.view.pipeline,
            create3DObject: () => { }, update: () => { }, handleContextRestored: () => this.view.handleContextRestored(),
        });
        this.rig.look(0.5);
    }
    get canvas(): HTMLCanvasElement {
        return this.renderer.getCanvas();
    }
    get currentZoom(): number {
        return this.zoom;
    }
    get triangles(): number {
        return this.renderer.getWebGLRenderer().info.render.triangles;
    }
    get hasDoor(): boolean {
        return this.stands.some(({ def }) => Object.entries(def.anims ?? {}).some(([name, { kind }]) => kind === 'slide' && DOORS.test(name)));
    }
    setSize(width: number, height: number): void {
        this.viewport.width = width;
        this.viewport.height = height;
        this.renderer.setSize(width, height);
        const { camera } = this;
        camera.left = -(camera.right = width / 2 * PIXEL_IN_WORLD);
        camera.bottom = -(camera.top = height / 2 * PIXEL_IN_WORLD);
        camera.near = 0;
        camera.far = CAMERA_DISTANCE * 2;
    }
    /** Shows one model in the middle, or several in rows. */
    async show(names: readonly string[]): Promise<boolean> {
        const request = ++this.request;
        await this.library.need(names);
        if (request !== this.request) {
            return false;
        }
        const { figures } = this.view;
        this.stands.forEach(({ figure }) => figures.remove(figure));
        this.stands = names.flatMap((name) => {
            const figure = figures.add(name, this.settings.color);
            return figure ? [{ figure, def: figure.model.def, home: new THREE.Vector3(), phase: Math.random() }] : [];
        });
        this.arrange();
        this.clipTime = this.walked = 0;
        this.built = 1;
        this.door = 0;
        this.wantsDoor = false;
        return true;
    }
    /** Fits the zoom to what is there. */
    fit(): void {
        const box = new THREE.Box3();
        for (const { def: { bounds: [x0, y0, z0, x1, y1, z1] }, home } of this.stands) {
            box.expandByPoint(new THREE.Vector3(x0, Math.max(-100, y0), z0).add(home)).expandByPoint(new THREE.Vector3(x1, y1, z1).add(home));
        }
        if (box.isEmpty()) {
            return;
        }
        const size = box.getSize(new THREE.Vector3());
        box.getCenter(this.centre);
        this.shift.set(0, 0, 0);
        const wide = Math.hypot(size.x, size.z), high = size.y * 0.87 + wide * 0.5, { width, height } = this.viewport;
        const room = this.stands.length > 1 ? 1.12 : 0.76;
        const zoom = Math.min(width * room / wide, height * room / high) * PIXEL_IN_WORLD;
        // Whole numbers show the pixels of the models one to one.
        this.zoomTo(zoom >= 2 ? Math.min(BEST_ZOOM, Math.floor(zoom)) : zoom);
        this.zoom = this.targetZoom;
        this.isNew = true;
    }
    zoomTo(zoom: number): void {
        this.targetZoom = THREE.MathUtils.clamp(zoom, LOWEST_ZOOM, HIGHEST_ZOOM);
    }
    zoomBy(factor: number): void {
        this.zoomTo(this.targetZoom * factor);
    }
    /** Pixels of the screen. */
    moveBy(dx: number, dy: number): void {
        const { right, pitch, yaw } = this.rig, unit = PIXEL_IN_WORLD / this.zoom, turn = Math.PI / 4 + yaw;
        this.shift.addScaledVector(right, -dx * unit);
        this.shift.x -= Math.sin(turn) * dy * unit / Math.sin(pitch);
        this.shift.z -= Math.cos(turn) * dy * unit / Math.sin(pitch);
    }
    resetView(): void {
        this.rig.reset();
        this.shift.set(0, 0, 0);
    }
    look(yaw: number, pitch: number = CLASSIC_PITCH): void {
        this.rig.look(yaw, pitch);
    }
    /** Plays the construction once. */
    build(): void {
        this.built = 0;
    }
    toggleDoor(): void {
        this.wantsDoor = !this.wantsDoor;
    }
    restartClip(): void {
        this.clipTime = 0;
    }
    /** @param time Milliseconds */
    update(time: number): void {
        const dt = Math.min(0.1, Math.max(0, (time - (this.lastTime ?? time)) / 1000));
        this.lastTime = time;
        const { settings, rig, view } = this;
        this.clock += settings.moves ? dt : 0;
        this.clipTime += settings.moves ? dt : 0;
        this.built = Math.min(1, this.built + dt / BUILD_TIME);
        this.door += Math.sign((this.wantsDoor ? 1 : 0) - this.door) * Math.min(Math.abs((this.wantsDoor ? 1 : 0) - this.door), dt / 1.6);
        this.way += settings.drives ? dt * DRIVE_SPEED : 0;
        this.lift += ((settings.drives ? 1 : 0) - this.lift) * (1 - Math.exp(-dt * 1.5));
        this.walked += settings.moves && this.stands[0]?.def.rig ? dt * (WALKING[settings.clip] ?? 0) : 0;
        if (settings.circles) {
            rig.look(rig.yaw + dt * 0.35, rig.pitch);
        }
        else {
            rig.update(time);
        }
        this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 12));
        if (Math.abs(this.zoom / this.targetZoom - 1) < 0.0008) {
            this.zoom = this.targetZoom;
        }
        const { lightState, uniforms, lamps } = view.pipeline, light = LIGHTS[settings.dayTime];
        lightState.sun.fromArray(light.sun);
        lightState.shade.fromArray(light.shade);
        lightState.tint.fromArray(light.tint);
        lightState.sky = light.sky;
        lightState.overcast = Math.max(settings.wet * 0.75, settings.snow * 0.35);
        uniforms.uClimate.value.set(settings.snow, settings.wet, settings.wet, settings.snow);
        const gust = 60 + 45 * Math.sin(this.clock * 0.5) + 25 * Math.sin(this.clock * 1.7);
        this.ground.update(dt, this.centre, { x: gust, z: gust * 0.4 }, settings.wet);
        this.ground.show(settings.ground);
        lamps.begin();
        this.stands.forEach((stand) => this.pose(stand));
        lamps.end();
        this.pressGround(this.isNew);
        this.isNew = false;
        this.placeCamera();
        view.update(this.clock);
        this.renderer.render();
    }
    dispose(): void {
        this.view.dispose();
        this.renderer.dispose();
    }
    /** Grass lies flat below what stands there and behind what drives there. Water foams. */
    private pressGround(isNew: boolean): void {
        const { press } = this.ground, { settings } = this;
        if (isNew) {
            press.clear(this.centre.x, this.centre.z);
        }
        for (const { figure: { place, turn }, def: { kind, bounds: [x0, y0, z0, x1, , z1] } } of this.stands) {
            const isMachine = kind === 'vehicle' || kind === 'ship';
            if (kind === 'building' || kind === 'wall' || kind === 'bridge') {
                if (isNew) {
                    press.cover(place.x + x0 - 20, place.z + z0 - 20, place.x + x1 + 20, place.z + z1 + 20, 0.22);
                    press.cover(place.x + x0 + 14, place.z + z0 + 14, place.x + x1 - 14, place.z + z1 - 14, 1);
                }
            }
            else if (isMachine && y0 < 20 && place.y < 20) {
                if (isNew && !settings.drives) {
                    press.step(place.x, place.z, Math.min(x1 - x0, z1 - z0) * 0.42, 0.24);
                }
                else if (settings.drives) {
                    const side = this.side.set(0, 0, (z1 - z0) / 2 - 22).applyQuaternion(turn);
                    press.step(place.x + side.x, place.z + side.z, 20, 0.5);
                    press.step(place.x - side.x, place.z - side.z, 20, 0.5);
                }
            }
            else if (this.walked && (kind === 'person' || kind === 'animal')) {
                press.step(place.x, place.z, 12, 0.16);
            }
        }
    }
    private arrange(): void {
        const { stands } = this;
        if (stands.length < 2) {
            return;
        }
        const sizes = stands.map(({ def: { bounds: b } }) => Math.max(b[3] - b[0], b[5] - b[2]) + 70);
        const total = sizes.reduce((sum, size) => sum + size * size, 0), wide = Math.sqrt(total) * 1.15;
        let x = 0, z = 0, row = 0;
        stands.forEach(({ home, def: { bounds: b } }, i) => {
            if (x > 0 && x + sizes[i] > wide) {
                x = 0;
                z += row;
                row = 0;
            }
            home.set(x + sizes[i] / 2 - (b[0] + b[3]) / 2, 0, z + sizes[i] / 2 - (b[2] + b[5]) / 2);
            x += sizes[i];
            row = Math.max(row, sizes[i]);
        });
    }
    private pose({ figure, def, home, phase }: Stand): void {
        const { settings, clock, view: { palette } } = this;
        const isPerson = def.kind === 'person' || def.kind === 'animal', isMachine = def.kind === 'vehicle' || def.kind === 'ship' || def.kind === 'aircraft';
        figure.team = palette.team(settings.color);
        figure.state = settings.state;
        figure.rust = settings.rust;
        figure.soot = settings.soot;
        figure.mud = isMachine || isPerson ? settings.mud : settings.mud * 0.5;
        figure.built = this.built;
        figure.place.copy(home);
        figure.face(0);
        const clip = isPerson || def.clips ? figure.model.clip(settings.clip) ?? figure.model.clip('Ready') : undefined;
        if (!clip && !def.anims && this.built === 1 && !settings.turretTurns) {
            return;
        }
        const { pose } = figure;
        pose.reset();
        if (clip) {
            figure.place.x += this.walked;
            const at = this.clipTime / clip.seconds + (clip.loop && this.stands.length > 1 ? phase : 0);
            // What ends lies still for a while before it begins again.
            const share = clip.loop ? at : Math.min(1, (this.clipTime % (clip.seconds + 1.6)) / clip.seconds);
            pose.playClip(clip, share * (clip.loop ? clip.frames.length : clip.frames.length - 1));
        }
        let left = this.way, right = this.way;
        if (settings.drives && isMachine) {
            const turn = this.way / CIRCLE;
            figure.place.y += def.kind === 'aircraft' ? FLYING_HEIGHT * this.lift : 0;
            figure.place.x += Math.sin(turn) * CIRCLE;
            figure.place.z += (Math.cos(turn) - 1) * CIRCLE;
            figure.face(turn);
            left *= 1 - 58 / CIRCLE;
            right *= 1 + 58 / CIRCLE;
        }
        pose.animate({ time: clock + phase * 3, way: this.way, wayLeft: left, wayRight: right }, (name) => this.runs(name, def));
        for (const [name, anim] of Object.entries(def.anims ?? {})) {
            if (anim.kind === 'slide') {
                pose.slide(name, name === 'gear' ? ease(this.lift) : DOORS.test(name) ? ease(this.door) : name === 'load' ? 0 : 0.5 - 0.5 * Math.cos(clock));
            }
            else if (name.endsWith('Speed')) {
                pose.choose(name, settings.moves ? 1 : 0);
            }
            else if (name === 'turretNo') {
                pose.choose(name, Math.floor(clock / 2.5));
            }
        }
        const turret = settings.turretTurns ? pose.part('turret') : -1;
        if (turret >= 0) {
            pose.turn(turret, 0, 1, 0, Math.sin(clock * 0.7) * 2.6);
        }
        if (this.built < 1) {
            pose.raise(figure.model.tops, this.built);
        }
        pose.compute();
        if (settings.dayTime !== 'day') {
            this.light(figure, settings.dayTime === 'night' ? 1 : 0.55);
        }
    }
    private runs(name: string, { kind }: ModelDef): boolean {
        const { settings } = this;
        return WORK.test(name) ? settings.works || kind === 'person' : !name.startsWith('screw') || settings.drives;
    }
    private light(figure: Figure, strength: number): void {
        const { points } = figure.model.def, { lamps } = this.view.pipeline, place = new THREE.Vector3();
        for (const [name, reach, color] of [['lamp', 420, 0xffc070], ['beacon', 300, 0xff5030], ['light', 420, 0xffd090]] as const) {
            points?.[name]?.at.slice(0, 6).forEach((_, i) => {
                if (figure.locate(name, place, i)) {
                    lamps.add(place.x, place.y + 6, place.z, reach, color, 0.8 * strength);
                }
            });
        }
    }
    private placeCamera(): void {
        const { camera, rig, zoom, stands: [first] } = this, goal = this.centre.clone().add(this.shift);
        if (first && (this.walked || this.settings.drives)) {
            goal.add(first.figure.place).sub(first.home);
        }
        const unit = PIXEL_IN_WORLD / zoom;
        const x = Math.round(goal.dot(rig.right) / unit) * unit, y = Math.round(goal.dot(rig.up) / unit) * unit;
        camera.position.copy(rig.back).multiplyScalar(CAMERA_DISTANCE + goal.dot(rig.back)).addScaledVector(rig.right, x).addScaledVector(rig.up, y);
        camera.rotation.set(-rig.pitch, Math.PI / 4 + rig.yaw, 0, 'YXZ');
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        camera.updateMatrix();
        camera.updateMatrixWorld(true);
        rig.focusHeight = 0;
    }
}
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
