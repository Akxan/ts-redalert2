import * as THREE from 'three';
import { Renderer } from '@/engine/gfx/Renderer';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { CLASSIC_PITCH, PIXEL_IN_WORLD, ViewRig } from '@/engine/view3d/camera/ViewRig';
import type { LoadedModel, ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { METER } from '@/engine/view3d/things/proportions';
import { View3D } from '@/engine/view3d/View3D';
import type { QualityProfile } from '@/performance/quality/VisualQuality';
import type { Exhibit } from './exhibits';
import { coverFootprint, findTop } from './footprint';
import { isMachine, WATER_CLIP } from './movements';
import { placeBehind } from './placeBehind';
import { PlainGround } from './PlainGround';
import { Puffs } from './Puffs';
import { Stand, type Course, type StageMoment, type StandSettings } from './Stand';
import { setLight } from './stageLight';
export interface StageSettings extends StandSettings {
    /** All 0..1. */
    snow: number;
    wet: number;
    /** 0 = noon, 0.5 = sunset, 1 = night. */
    hour: number;
    /** What the visitor wants below the exhibits, undefined = what fits them. */
    ground?: Surface;
    /** The view walks around the exhibit by itself. */
    circles: boolean;
    /** Somebody stands beside it. */
    hasCompanion: boolean;
    drives: boolean;
    aims: boolean;
    opens: boolean;
}
export const DEFAULT_SETTINGS: Readonly<StageSettings> = {
    color: 0xc22018, state: '', clip: 'Ready', rust: 0, soot: 0, mud: 0, snow: 0, wet: 0, hour: 0, ground: undefined,
    circles: true, hasCompanion: true, drives: false, aims: false, opens: false, works: false, fires: false,
};
const LOWEST_ZOOM = 0.12, HIGHEST_ZOOM = 60;
/** Closer than that nobody wants to begin: the pixels of the models get as large as those of a wall. */
const BEST_ZOOM = 13;
/** Things below this size, in world units, are looked at from close by. Whoever stands beside them is only partly seen then. */
const SMALL = 0.7 * METER, BEST_ZOOM_OF_SMALL = 40;
/** Up to this size, in world units, somebody who gets between the viewer and the exhibit covers all of it. */
const LOW = 1.5 * METER;
/** Radians that the view swings to both sides of a low exhibit. It walks around all others. */
const SWING = 1;
const CAMERA_DISTANCE = 20000;
const CELL = 256;
const SHADOW_SIZE = 4096;
/** Radians per second of the walk around an exhibit. */
const WALK_AROUND = 0.26;
const BUILD_TIME = 5;
const DOOR_TIME = 1.7;
/** Circle in which people and animals walk. */
const WALK_RADIUS = 620;
/** What hangs higher lets the grass below it live. */
const GRASS_HEIGHT = 40;
/** Width of the ring of flat grass around everything, and of the one in which it rises again, in world units. */
const FLAT_RING = 34, RISING_RING = 90;
/** World units between two footprints of a machine on legs. */
const STRIDE = 58;
/** Who swims beside what lives in the water. */
const SWIMMER = 'SEAL';
/** Where the companion looks: at the visitor. */
const TO_VISITOR = -Math.PI / 4;
/** Shows models in the light, on the ground and with the weather of the battlefield. */
export class ModelStage {
    readonly settings: StageSettings = { ...DEFAULT_SETTINGS };
    readonly rig = new ViewRig();
    /** Length, width and height of the exhibit in metres. */
    readonly measures = new THREE.Vector3();
    private readonly renderer: Renderer;
    private readonly camera = new THREE.OrthographicCamera();
    private readonly viewport = { x: 0, y: 0, width: 1, height: 1 };
    private readonly view: View3D;
    private readonly ground: PlainGround;
    private readonly puffs: Puffs;
    private readonly centre = new THREE.Vector3();
    private isLow = false;
    /** How far the view would have walked around the exhibit, in radians. */
    private walked = 0;
    /** By how much the visitor has moved the view. */
    private readonly shift = new THREE.Vector3();
    private readonly goal = new THREE.Vector3();
    private readonly box = new THREE.Box3();
    private readonly wind = { x: 0, z: 0 };
    private stands: Stand[] = [];
    private companions: Stand[] = [];
    private exhibit?: Exhibit;
    private companion?: string;
    private zoom = 2;
    private targetZoom = 2;
    private readonly moment: StageMoment = {
        dt: 0, clock: 0, spin: 0, way: 0, speed: 0, thrust: 0, lift: 0, door: 0, aim: 0, built: 1, lamps: 0,
    };
    private stride = 0;
    private lastTime?: number;
    private request = 0;
    /** Footprints have to be drawn anew. */
    private isMoved = true;
    private pressed = '';
    constructor(container: HTMLElement, readonly library: ModelLibrary, private readonly getOutputScale: () => number) {
        this.renderer = new Renderer(1, 1, getOutputScale());
        this.renderer.init(container);
        this.view = new View3D({ scene: new THREE.Scene(), camera: this.camera, rig: this.rig }, library);
        const { pipeline } = this.view;
        this.ground = new PlainGround(pipeline.uniforms);
        pipeline.land.add(this.ground.group);
        this.puffs = new Puffs(this.rig);
        pipeline.late.add(this.puffs.mesh);
        this.renderer.addScene({
            scene: new THREE.Scene(), camera: this.camera, viewport: this.viewport, pipeline,
            create3DObject: () => { }, update: () => { }, handleContextRestored: () => this.view.pipeline.handleContextRestored(),
        });
        this.camera.near = 0;
        this.camera.far = CAMERA_DISTANCE * 2;
    }
    get canvas(): HTMLCanvasElement {
        return this.renderer.getCanvas();
    }
    get currentZoom(): number {
        return this.zoom;
    }
    get models(): LoadedModel[] {
        return this.stands.map(({ figure }) => figure.model);
    }
    /** What is below the exhibits right now. */
    get shownGround(): Surface {
        const { settings, exhibit, stands: [first] } = this;
        return this.isFloating || first?.isBody && WATER_CLIP.test(settings.clip) ? Surface.Water : settings.ground ?? exhibit?.ground ?? Surface.Grass;
    }
    /** Does the exhibit belong in the water? */
    get isFloating(): boolean {
        return this.exhibit?.ground === Surface.Water;
    }
    setQuality(profile: QualityProfile): void {
        this.view.setQuality(profile, SHADOW_SIZE);
        this.ground.setQuality(profile.tier);
    }
    setSize(width: number, height: number): void {
        const { viewport, camera } = this, isFirst = viewport.width === 1;
        viewport.width = width;
        viewport.height = height;
        this.renderer.setSize(width, height, this.getOutputScale());
        camera.left = -(camera.right = width / 2 * PIXEL_IN_WORLD);
        camera.bottom = -(camera.top = height / 2 * PIXEL_IN_WORLD);
        if (isFirst || !this.shift.lengthSq()) {
            this.fit();
        }
    }
    /**
     * @param companion Model of somebody who shows how large the exhibit is
     * @returns False if something else has been asked for in the meantime
     */
    async show(exhibit: Exhibit, companion?: string): Promise<boolean> {
        const request = ++this.request;
        await this.library.need([...exhibit.pieces.map(({ id }) => id), ...companion ? [companion, SWIMMER] : []]);
        if (request !== this.request) {
            return false;
        }
        const { figures } = this.view, { settings, moment } = this;
        [...this.stands, ...this.companions].forEach(({ figure }) => figures.remove(figure));
        this.puffs.clear();
        this.exhibit = exhibit;
        this.companion = companion;
        const isWater = exhibit.ground === Surface.Water;
        this.stands = exhibit.pieces.flatMap((piece) => {
            const model = this.library.get(piece.id);
            return model ? [new Stand(figures.show(model, settings.color), piece, exhibit.pieces.length > 1 ? Math.random() : 0, false, isWater)] : [];
        });
        this.companions = [];
        this.arrange();
        this.measure();
        this.boundAll(this.stands);
        this.isLow = !this.stands[0]?.def.rig && Math.max(...this.box.getSize(this.goal).toArray()) < LOW;
        this.walked = 0;
        this.addCompanion(isWater);
        Object.assign(moment, { way: 0, speed: 0, thrust: 0, lift: 0, door: 0, aim: 0, built: 1 });
        this.isMoved = true;
        return true;
    }
    /** Fits the zoom to what is there, and goes back to the middle. */
    fit(): void {
        const { box, viewport: { width, height }, rig, stands, companions } = this;
        this.boundAll(stands);
        if (box.isEmpty()) {
            return;
        }
        const isSmall = Math.max(...box.getSize(this.goal).toArray()) < SMALL;
        if (!isSmall) {
            this.boundAll([...stands, ...companions.filter(({ carrier }) => !carrier)]);
        }
        const size = box.getSize(this.goal), wide = Math.hypot(size.x, size.z), high = size.y;
        box.getCenter(this.centre);
        this.shift.set(0, 0, 0);
        const room = stands.length > 6 ? 0.96 : isSmall ? 0.2 : 0.74, tall = high * Math.cos(rig.pitch) + wide * Math.sin(rig.pitch);
        // Room for the name above it and the line with the hints below.
        const zoom = Math.min(width * room / wide, Math.max(120, height - 90) * (room + 0.08) / tall) * PIXEL_IN_WORLD;
        this.targetZoom = this.zoom = THREE.MathUtils.clamp(zoom, LOWEST_ZOOM, isSmall ? BEST_ZOOM_OF_SMALL : BEST_ZOOM);
        this.ground.setCloseness(PIXEL_IN_WORLD / this.zoom);
    }
    zoomBy(factor: number): void {
        this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * factor, LOWEST_ZOOM, HIGHEST_ZOOM);
    }
    /** Pixels of the page. */
    moveBy(dx: number, dy: number): void {
        const { right, pitch, yaw } = this.rig, unit = PIXEL_IN_WORLD / this.zoom, turn = Math.PI / 4 + yaw;
        this.shift.addScaledVector(right, -dx * unit);
        this.shift.x -= Math.sin(turn) * dy * unit / Math.sin(pitch);
        this.shift.z -= Math.cos(turn) * dy * unit / Math.sin(pitch);
    }
    turnBy(yaw: number, pitch: number): void {
        this.rig.turnBy(yaw, pitch);
    }
    resetView(): void {
        this.rig.reset();
        const { zoom } = this;
        this.fit();
        // The way back is a flight, not a jump.
        this.zoom = zoom;
    }
    look(yaw: number, pitch: number = CLASSIC_PITCH): void {
        this.rig.look(yaw, pitch);
    }
    /** Plays the construction once. */
    build(): void {
        this.moment.built = 0;
    }
    /** @param time Milliseconds */
    update(time: number): void {
        const dt = Math.min(0.1, Math.max(0, (time - (this.lastTime ?? time)) / 1000));
        this.lastTime = time;
        const { settings, rig, view, moment, stands, companions, puffs } = this, { pipeline } = view;
        const course = this.advance(dt);
        if (settings.circles) {
            const way = dt * WALK_AROUND;
            this.walked += way;
            rig.look(rig.yaw + way * (this.isLow ? Math.cos(this.walked / SWING) : 1), rig.pitch);
        }
        rig.update(time);
        this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 13));
        if (Math.abs(this.zoom / this.targetZoom - 1) < 0.0006) {
            this.zoom = this.targetZoom;
        }
        const { lightState, uniforms, lamps } = pipeline;
        moment.lamps = setLight(lightState, settings.hour);
        lightState.overcast = Math.max(settings.wet * 0.75, settings.snow * 0.35);
        puffs.light.copy(lightState.sun).multiplyScalar(0.6).addScaledVector(lightState.shade, 0.55).multiply(lightState.tint);
        uniforms.uClimate.value.set(settings.snow, settings.wet, settings.wet, settings.snow);
        const { wind } = this;
        wind.x = 60 + 45 * Math.sin(moment.clock * 0.5) + 25 * Math.sin(moment.clock * 1.7);
        wind.z = wind.x * 0.4;
        lamps.begin();
        const color = view.palette.team(settings.color), isWater = this.shownGround === Surface.Water;
        for (const stand of stands) {
            stand.figure.team = color;
            stand.update(moment, settings, course, puffs, lamps, view.rotors);
        }
        for (const stand of companions) {
            stand.figure.isVisible = settings.hasCompanion;
            stand.figure.team = color;
            stand.update(moment, settings, course, puffs, lamps, view.rotors);
        }
        lamps.end();
        puffs.update(dt, { x: wind.x * 0.35, z: wind.z * 0.35 });
        this.pressGround(course, isWater);
        this.placeCamera();
        this.ground.show(isWater ? Surface.Water : this.shownGround);
        this.ground.update(dt, this.goal, wind, settings.wet);
        view.update(moment.clock);
        this.renderer.render();
    }
    dispose(): void {
        this.puffs.dispose();
        this.ground.dispose();
        this.view.dispose();
        this.renderer.dispose();
    }
    /** Lets time go by: how far everything has moved, opened and risen. */
    private advance(dt: number): Course {
        const { moment, settings, stands: [first] } = this;
        const follow = (from: number, to: number, haste: number) => {
            const next = from + (to - from) * (1 - Math.exp(-dt * haste));
            return Math.abs(next - to) < 0.0005 ? to : next;
        };
        const glide = (from: number, to: number, seconds: number) => from + Math.sign(to - from) * Math.min(Math.abs(to - from), dt / seconds);
        moment.dt = dt;
        moment.clock += dt;
        moment.built = Math.min(1, moment.built + dt / BUILD_TIME);
        moment.door = glide(moment.door, settings.opens ? 1 : 0, DOOR_TIME);
        moment.aim = follow(moment.aim, settings.aims ? 1 : 0, 2.6);
        let course: Course = { radius: WALK_RADIUS, speed: 0, height: 0 };
        if (first && isMachine(first.def) && !first.def.clips) {
            course = first.course;
            const isPlane = first.def.kind === 'aircraft', goal = settings.drives ? 1 : 0;
            moment.lift = isPlane ? glide(moment.lift, goal, 2.6) : 0;
            // Nobody stops in the air: first down, then slower.
            moment.thrust = follow(moment.thrust, isPlane ? moment.lift : goal, 1.7);
            moment.speed = moment.thrust * course.speed;
            moment.spin = goal || moment.lift > 0.02 ? 1 : 0;
        }
        else {
            moment.speed = first ? follow(moment.speed, first.paceOf(settings.clip), 9) : 0;
            moment.thrust = moment.speed > 1 ? 1 : 0;
            moment.lift = moment.spin = 0;
        }
        moment.way += moment.speed * dt;
        return course;
    }
    /** Sets up what has no place of its own in rows, as square as they get. */
    private arrange(): void {
        const { stands } = this;
        const loose = stands.filter(({ piece }) => !piece.at);
        for (const { piece: { at }, home, def, scale } of stands) {
            if (at) {
                const middle = def.foundation ? 0 : CELL / 2;
                home.set(at[0] * CELL + middle, 0, at[1] * CELL + middle);
            }
            else if (loose.length === 1) {
                const [x0, , z0, x1, , z1] = def.bounds;
                home.set(def.foundation ? -(x0 + x1) / 2 * scale : 0, 0, def.foundation ? -(z0 + z1) / 2 * scale : 0);
            }
        }
        if (loose.length < 2) {
            return;
        }
        const sizes = loose.map(({ def: { bounds: b }, scale }) => Math.max(b[3] - b[0], b[5] - b[2]) * scale * 1.06 + 50);
        const total = sizes.reduce((sum, size) => sum + size * size, 0), wide = Math.sqrt(total) * 1.12;
        let x = 0, z = 0, row = 0;
        loose.forEach(({ home, scale, def: { bounds: b } }, i) => {
            if (x > 0 && x + sizes[i] > wide) {
                x = 0;
                z += row;
                row = 0;
            }
            home.set(x + sizes[i] / 2 - (b[0] + b[3]) / 2 * scale, 0, z + sizes[i] / 2 - (b[2] + b[5]) / 2 * scale);
            x += sizes[i];
            row = Math.max(row, sizes[i]);
        });
    }
    /** Beside the exhibit, on the deck of a ship, or in the water next to a dolphin. */
    private addCompanion(isWater: boolean): void {
        const { box, view: { figures }, settings, stands: [first] } = this;
        const hasDeck = first?.def.kind === 'ship' && this.stands.length === 1 && first.figure.count('hatch') > 0, isBridge = isWater && first?.def.kind === 'bridge';
        const id = isWater && !hasDeck && !isBridge ? SWIMMER : this.companion;
        const model = this.companion && first ? this.library.get(id!) : undefined;
        if (!model) {
            return;
        }
        const figure = figures.show(model, settings.color);
        this.boundAll(this.stands);
        const { min, max } = box, stand = new Stand(figure, { id: id! }, 0.35, true, isWater), { home } = stand;
        home.set(min.x + Math.min(60, (max.x - min.x) * 0.2), 0, max.z + 75);
        stand.look = TO_VISITOR;
        if (this.isLow) {
            const { x, z } = placeBehind(box.getCenter(this.goal), Math.hypot(max.x - min.x, max.z - min.z) / 2, this.rig.yaw);
            home.set(x, 0, z);
            stand.look += this.rig.yaw;
        }
        if (hasDeck) {
            stand.carrier = first;
        }
        else if (isBridge) {
            home.set((min.x + max.x) / 2, 0, (min.z + max.z) / 2);
            home.y = this.stands.reduce((top, { figure: { model, scale }, home: place }) => Math.max(top, findTop({ model, scale, place }, home.x, home.z) ?? 0), 0);
        }
        else if (isWater) {
            stand.pastime = 'Tread';
        }
        this.companions.push(stand);
    }
    private boundAll(stands: readonly Stand[]): void {
        const { box, goal } = this;
        box.makeEmpty();
        for (const { home, scale, rise, def: { bounds: [x0, y0, z0, x1, y1, z1] } } of stands) {
            box.expandByPoint(goal.set(x0, Math.max(-60 / scale, y0), z0).multiplyScalar(scale).add(home).setY(Math.max(0, y0 * scale + rise + home.y)));
            box.expandByPoint(goal.set(x1, y1, z1).multiplyScalar(scale).add(home).setY(y1 * scale + rise + home.y));
        }
    }
    private measure(): void {
        const { measures, stands } = this;
        this.boundAll(stands);
        if (stands.length === 1) {
            const [{ scale, def: { bounds: b } }] = stands;
            measures.set(b[3] - b[0], b[4] - Math.min(0, b[1]), b[5] - b[2]).multiplyScalar(scale / METER);
        }
        else {
            this.box.getSize(measures).divideScalar(METER);
        }
    }
    /** Grass lies flat below what stands there and behind what drives there. Water foams. */
    private pressGround({ radius }: Course, isWater: boolean): void {
        const { press } = this.ground, { moment, stands, companions, settings } = this, [first] = stands;
        if (!first) {
            return;
        }
        // Wrecks and ruins cover other ground than the thing did before.
        const key = `${isWater} ${settings.hasCompanion} ${first.figure.state}`;
        if (key !== this.pressed && moment.way === 0) {
            this.isMoved = true;
        }
        if (this.isMoved) {
            this.isMoved = false;
            this.pressed = key;
            this.boundAll(stands);
            const { min, max } = this.box, wide = Math.max(max.x - min.x, max.z - min.z) + 500;
            const isGoing = isMachine(first.def) || !!first.def.rig;
            press.clear((min.x + max.x) / 2, (min.z + max.z) / 2 - (isGoing ? radius : 0), wide + (isGoing ? radius * 2 : 0));
            const all = [...stands, ...settings.hasCompanion ? companions.filter(({ carrier, home }) => !carrier && !home.y) : []];
            all.filter((stand) => !stand.isBody && stand.lowest < GRASS_HEIGHT).forEach(({ figure }) => coverFootprint(press, figure, figure.state));
            press.settle(isWater ? 8 : FLAT_RING, isWater ? 60 : RISING_RING);
            all.filter((stand) => stand.isBody).forEach(({ figure: { place }, reach }) => press.tread(place.x, place.z, reach + (isWater ? 20 : 74)));
        }
        if (moment.way > 0) {
            const angle = moment.way / radius, stride = Math.floor(moment.way / STRIDE), isStep = stride !== this.stride;
            this.stride = stride;
            for (const { figure: { place }, def: { kind, clips, bounds: [x0, , z0, x1, , z1] }, scale } of stands) {
                if (kind === 'vehicle' && clips) {
                    // On legs: single holes in place of ruts.
                    for (const way of isStep ? [0.36, -0.36] : []) {
                        const aside = (z1 - z0) * scale * way;
                        press.step(place.x + Math.sin(angle) * aside, place.z + Math.cos(angle) * aside, 15, 0.62);
                    }
                }
                else if (kind === 'vehicle') {
                    const wide = (z1 - z0) / 2 * scale, long = (x1 - x0) / 2 * scale, side = wide - 24;
                    press.drive(place.x, place.z, angle, long * 0.92, wide + 6, 0.36);
                    for (const way of [side, -side]) {
                        press.drive(place.x + Math.sin(angle) * way, place.z + Math.cos(angle) * way, angle, long * 0.8, 17, 0.62);
                    }
                }
                else if (kind === 'ship') {
                    const wide = (z1 - z0) / 2 * scale, long = (x1 - x0) / 2 * scale;
                    // Foam along the hull, and more of it behind the screws.
                    press.drive(place.x, place.z, angle, long, wide + 7, 0.3);
                    press.drive(place.x - Math.cos(angle) * long * 0.96, place.z + Math.sin(angle) * long * 0.96, angle, 26, wide * 0.62, 0.42);
                }
                else if (kind === 'person' || kind === 'animal') {
                    press.step(place.x, place.z, kind === 'person' ? 13 : 22, isWater ? 0.3 : 0.2);
                }
            }
        }
    }
    private placeCamera(): void {
        const { camera, rig, zoom, goal, stands: [first], moment } = this;
        goal.copy(this.centre).add(this.shift);
        if (first && (moment.way > 0 || first.figure.place.y > first.home.y + first.rise)) {
            goal.add(first.figure.place).sub(first.home);
            goal.y -= first.rise;
        }
        camera.position.copy(rig.back).multiplyScalar(CAMERA_DISTANCE).add(goal);
        camera.rotation.set(-rig.pitch, Math.PI / 4 + rig.yaw, 0, 'YXZ');
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        camera.updateMatrix();
        camera.updateMatrixWorld(true);
        rig.focusHeight = goal.y;
    }
}
