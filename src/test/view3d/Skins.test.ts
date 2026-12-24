import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { FactoryStatus } from '@/game/gameobject/trait/FactoryTrait';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import { DamageType } from '@/engine/renderable/entity/building/DamageType';
import { ViewArea } from '@/engine/view3d/camera/ViewArea';
import { PressField } from '@/engine/view3d/ground/PressField';
import type { Lamps } from '@/engine/view3d/light/Lamps';
import type { PaletteTexture } from '@/engine/view3d/material/PaletteTexture';
import type { Figure } from '@/engine/view3d/model/Figure';
import { FigureField } from '@/engine/view3d/model/FigureField';
import type { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import type { AnimDef, ModelDef } from '@/engine/view3d/model/ModelPack';
import { Pose } from '@/engine/view3d/model/Pose';
import { createViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';
import { BuildingSkin } from '@/engine/view3d/things/BuildingSkin';
import { OverlaySkin, TreeSkin } from '@/engine/view3d/things/ScenerySkin';
import { FigureSkin, Wardrobe, type Moment } from '@/engine/view3d/things/Skin';
import { VehicleSkin } from '@/engine/view3d/things/VehicleSkin';
import { createModel, createPicture, createRandom, createSource } from './fakes';

const FRAME = 1 / 60;
const FAR = 30000;
function createWorld() {
    const source = createSource(600, createPicture()), models = new Map(['TREE01', 'GEM01', 'MTNK', 'HARV', 'BOAT', 'HELI'].map((name, i) => [name, createModel(name, source, 40, { '': [i * 30, 30], damaged: [i * 30, 27] })]));
    const library = { get: (name: string) => models.get(name), has: (name: string) => models.has(name), release: () => { } } as unknown as ModelLibrary;
    const palette = { texture: createPicture(), surfaces: { value: null }, team: (color: number) => color & 63 } as unknown as PaletteTexture;
    const figures = new FigureField(library, palette, createViewUniforms()), area = new ViewArea(), press = new PressField(), craters = new Map<string, number>();
    const camera = new THREE.OrthographicCamera(-900, 900, 500, -500, 0, 20000), focus = new THREE.Vector3();
    let reliefs = 0;
    const terrain = {
        reliefAt: (x: number, z: number) => {
            reliefs++;
            return craters.get(`${Math.floor(x / 256)},${Math.floor(z / 256)}`) ?? 0;
        },
        waterAt: () => 0,
    };
    const wardrobe = new Wardrobe(figures, library, {} as Lamps, terrain, press, undefined, undefined, area), skins: { update(moment: Moment): void }[] = [];
    const moment: Moment = { time: 0, dt: 0, tick: 0, progress: 0 };
    /** One picture, in the order of `Battlefield3D`. */
    const frame = (dt = FRAME) => {
        moment.time += dt;
        moment.dt = dt;
        moment.tick = Math.floor(moment.time * 15);
        moment.progress = moment.time * 15 - moment.tick;
        reliefs = 0;
        area.update(camera, focus);
        figures.look(area);
        skins.forEach((skin) => skin.update(moment));
        press.follow(focus.x, focus.z);
        press.update(dt);
        figures.update(area, camera.zoom);
        return reliefs;
    };
    const look = (x: number, z: number) => {
        focus.set(x, 0, z);
        camera.position.set(x + 3500, 4082, z + 3500);
        camera.lookAt(focus);
        camera.updateMatrixWorld();
    };
    look(0, 0);
    const skin = <T extends FigureSkin>(one: T): T => {
        skins.push(one);
        return one;
    };
    return { models, wardrobe, figures, area, press, craters, moment, frame, look, skin };
}
/** Counts how often it is looked after, and the time that it is told about. */
class Probe extends FigureSkin {
    readonly place = new THREE.Vector3();
    count = 0;
    time = 0;
    seen = 0;
    protected override get whereabouts(): THREE.Vector3 {
        return this.place;
    }
    protected findName(): string {
        return 'MTNK';
    }
    protected showPicture(): void { }
    protected dress(figure: Figure, { dt }: Moment): void {
        this.count++;
        this.time += dt;
        figure.place.copy(this.place);
        this.seen += this.isSeen(figure) ? 1 : 0;
    }
}
const createObject = (more: object = {}) => ({ updateWorldMatrix() { }, matrix: new THREE.Matrix4(), matrixWorld: new THREE.Matrix4(), position: new THREE.Vector3(), visible: true, ...more });
function createVehicle(id: number, name: string) {
    const place = new THREE.Vector3(), poseObj = createObject(), object = createObject(), art = { imageName: name.toLowerCase(), isVoxel: true };
    const unit = {
        id, name, art, rules: { storage: 20 } as object, direction: 0, zone: ZoneType.Ground as ZoneType, onBridge: false, isMoving: false, owner: { isNeutral: false, color: { asHex: () => 0xff0000 } },
        healthTrait: { health: 100 }, warpedOutTrait: { isActive: () => false }, turretTrait: { facing: 0 }, harvesterTrait: { status: HarvesterStatus.Idle, ore: 0, gems: 0 },
        tilterTrait: { tilt: { yaw: 0, pitch: 0 } },
    };
    const drawn = {
        rules: { hasObject: () => false }, currentTurretIdx: 0, getPosition: () => place, get3DObject: () => object, posObj: createObject(), mainObj: createObject(), poseObj,
        rockingTiltObj: createObject(), tiltObj: createObject(),
    };
    const move = (x: number, z: number) => {
        place.set(x, 0, z);
        poseObj.matrixWorld.makeTranslation(x, 0, z);
    };
    return { unit, drawn, move };
}
function createBuilding(id: number, name: string) {
    const object = createObject({ add() { } }), poseObj = createObject(), place = new THREE.Vector3(id * 300 - 450, 0, 0);
    poseObj.matrixWorld.makeTranslation(place.x, 0, 0);
    const building = {
        id, name, tile: { rx: id, ry: 0 }, art: { imageName: name.toLowerCase(), height: 2 }, owner: { isNeutral: false, color: { asHex: () => 0xff0000 } }, getFoundation: () => ({ width: 2, height: 2 }),
        healthTrait: { health: 100 }, warpedOutTrait: { isActive: () => false }, turretTrait: undefined as { facing: number } | undefined, factoryTrait: { status: FactoryStatus.Idle },
        garrisonTrait: { isManned: false, isOccupied() { return this.isManned; } },
    };
    const drawn = {
        spriteWrap: createObject(), intersectTarget: [], get3DObject: () => object, getPosition: () => place, poseObj, powered: true, lastSuperWeaponAlmostCharged: false,
        currentAnimType: AnimationType.IDLE as AnimationType, animObjects: new Map(), animations: new Map(),
        computeDamageType: (health: number) => health > 50 ? DamageType.NORMAL : health > 0 ? DamageType.CONDITION_YELLOW : DamageType.DESTROYED,
    };
    return { building, drawn };
}
function createThing(rx: number, ry: number, name: string, more: object = {}) {
    const object = createObject(), thing = {
        tile: { rx, ry }, art: { imageName: name }, overlayId: 5, value: 3, isTiberium: () => true, isBridge: () => false, isLowBridge: () => false, isHighBridge: () => false, ...more,
    };
    return { thing, drawn: { get3DObject: () => object, getPosition: () => new THREE.Vector3(rx * 256, 0, ry * 256) }, object };
}

describe('skins of what rests', () => {
    test('nobody misses what is far away: a few looks per second, no time is lost, none of its parts move', () => {
        const { skin, wardrobe, frame } = createWorld(), near = skin(new Probe(wardrobe)), far = Array.from({ length: 40 }, () => skin(new Probe(wardrobe)));
        far.forEach(({ place }, i) => place.set(FAR + i * 256, 0, 0));
        for (let i = 0; i < 300; i++) {
            frame();
        }
        expect(near.count).toBe(300);
        expect(near.seen).toBe(300);
        const looks = far.reduce((sum, { count }) => sum + count, 0) / far.length;
        expect(looks).toBeGreaterThan(5 / 0.26);
        expect(looks).toBeLessThan(5 / 0.14);
        for (const { time, seen } of far) {
            expect(time).toBeGreaterThan(5 - 0.27);
            expect(time).toBeLessThan(5 + 1e-6);
            expect(seen).toBe(0);
        }
    });
    test('far looks are spread over the frames', () => {
        const { skin, wardrobe, frame } = createWorld(), far = Array.from({ length: 200 }, () => skin(new Probe(wardrobe)));
        far.forEach(({ place }, i) => place.set(FAR + i * 256, 0, 0));
        let most = 0;
        for (let i = 0; i < 400; i++) {
            const before = far.reduce((sum, { count }) => sum + count, 0);
            frame();
            most = i < 200 ? 0 : Math.max(most, far.reduce((sum, { count }) => sum + count, 0) - before);
        }
        // On average it is every 12th.
        expect(most).toBeLessThan(200 / 4);
    });
    test('whoever comes into view is where he belongs in the same frame', () => {
        const { skin, wardrobe, frame, look } = createWorld(), far = skin(new Probe(wardrobe));
        far.place.set(FAR, 0, 0);
        frame();
        frame();
        far.place.set(FAR + 500, 0, 0);
        frame();
        expect(far.model!.place.x).toBe(FAR);
        look(FAR + 500, 0);
        frame();
        expect(far.model!.place.x).toBe(FAR + 500);
        expect(far.model!.isInView).toBe(true);
        far.place.x += 3;
        frame();
        expect(far.model!.place.x).toBe(FAR + 503);
        // One that jumps into the picture.
        look(0, 0);
        frame();
        frame();
        far.place.set(0, 0, 0);
        frame();
        expect(far.model!.isInView).toBe(true);
        expect(far.model!.place.x).toBe(0);
    });
    test('who is asked for is brought up to date once', () => {
        const { skin, wardrobe, frame } = createWorld(), far = skin(new Probe(wardrobe));
        far.place.set(FAR, 0, 0);
        frame();
        frame();
        far.place.x = FAR + 77;
        const { count, seen } = far;
        far.wake();
        expect(far.model!.place.x).toBe(FAR + 77);
        expect([far.count, far.seen]).toEqual([count + 1, seen + 1]);
        far.wake();
        expect(far.count).toBe(count + 1);
    });
});

describe('vehicles', () => {
    const anims: Record<string, Record<string, AnimDef>> = {
        MTNK: { trackL: { kind: 'tread', parts: [1, 2], way: 5 }, turretNo: { kind: 'frames', parts: [1, 2], seconds: 1 } },
        HARV: { harvest: { kind: 'spin', part: 1, axis: [0, 0, 1], turnsPerSecond: 1 }, pour: { kind: 'swing', part: 2, axis: [1, 0, 0], angle: 1, seconds: 2 }, load: { kind: 'slide', part: 2, way: [0, 9, 0], seconds: 1 } },
        BOAT: { screw: { kind: 'spin', part: 1, axis: [1, 0, 0], turnsPerSecond: 2 } },
        HELI: { rotor: { kind: 'spin', part: 1, axis: [0, 1, 0], turnsPerSecond: 4, blades: { part: 2, count: 4, from: [1, 0, 0], radius: 40, width: 4, root: 0.1, tip: 0.9 } }, gear: { kind: 'slide', part: 2, way: [0, 5, 0], seconds: 1 } },
    };
    test('a pose that is left out is one that would have been the same', () => {
        const random = createRandom(11), world = createWorld(), { models, wardrobe, frame, skin } = world;
        const pairs = Object.keys(anims).map((name, i) => {
            const def = models.get(name)!.def as { anims?: ModelDef['anims']; parts: { name: string }[] };
            def.anims = anims[name];
            def.parts[1].name = name === 'MTNK' ? 'turret' : def.parts[1].name;
            const vehicle = createVehicle(i, name), saving = skin(new VehicleSkin(wardrobe, vehicle.unit, vehicle.drawn)), whole = skin(new VehicleSkin(wardrobe, vehicle.unit, vehicle.drawn));
            return { ...vehicle, saving, whole, x: i * 300 - 450 };
        });
        pairs.forEach(({ move, x }) => move(x, 0));
        let saved = 0, made = 0;
        for (let i = 0; i < 1500; i++) {
            const isBusy = i % 150 < 40;
            for (const pair of pairs) {
                const { unit, drawn, move, whole } = pair;
                if (isBusy) {
                    unit.isMoving = random() < 0.5;
                    pair.x += unit.isMoving ? random() * 5 - 2.4 : 0;
                    move(pair.x, 0);
                    unit.direction = random() < 0.1 ? random() * 360 : unit.direction;
                    unit.turretTrait.facing = random() < 0.1 ? random() * 360 : unit.turretTrait.facing;
                    unit.harvesterTrait.status = [HarvesterStatus.Idle, HarvesterStatus.Harvesting, HarvesterStatus.Unloading][Math.floor(random() * 3)];
                    unit.harvesterTrait.ore = Math.floor(random() * 20);
                    unit.zone = random() < 0.05 ? ZoneType.Air : random() < 0.1 ? ZoneType.Ground : unit.zone;
                    drawn.currentTurretIdx = random() < 0.1 ? Math.floor(random() * 2) : drawn.currentTurretIdx;
                }
                else {
                    unit.isMoving = false;
                    unit.harvesterTrait.status = HarvesterStatus.Idle;
                    unit.zone = ZoneType.Ground;
                }
                // The other one forgets what its last pose was made of.
                (whole as unknown as { posed: { figure?: Figure } }).posed.figure = undefined;
            }
            const poses = pairs.map(({ saving, whole }) => [saving, whole].map(({ model }) => model?.pose));
            let count = 0;
            poses.forEach(([pose], k) => {
                if (pose) {
                    const compute = pose.compute.bind(pose);
                    pose.compute = () => {
                        count++;
                        delete (pose as { compute?: unknown }).compute;
                        compute();
                    };
                }
                void k;
            });
            frame();
            made += count;
            saved += pairs.length - count;
            pairs.forEach(({ saving, whole }) => {
                // Two rotors never begin at the same angle.
                if (saving.model!.model.name !== 'HELI') {
                    expect([...saving.model!.pose.matrices]).toEqual([...whole.model!.pose.matrices]);
                }
            });
        }
        expect(made).toBeGreaterThan(1000);
        expect(saved).toBeGreaterThan(3000);
        // Nothing moves any more, not even a rotor that has run down.
        for (let i = 0; i < 1200; i++) {
            frame();
        }
        pairs.forEach(({ saving }) => saving.model!.pose.compute = () => {
            throw new Error('This pose is the last one');
        });
        frame();
    });
    test('and so is that of a building', () => {
        const random = createRandom(12), { models, wardrobe, frame, skin } = createWorld();
        const works: Record<string, Record<string, AnimDef>> = {
            GAWEAP: { GAWEAP_door: { kind: 'slide', part: 1, way: [0, 30, 0], seconds: 1 }, sparks: { kind: 'blink', part: 2, seconds: 0.4, on: 0.5 } },
            NAMISL: { NAMISL_lid: { kind: 'slide', part: 1, way: [9, 0, 0], seconds: 1 }, radar: { kind: 'spin', part: 2, axis: [0, 1, 0], turnsPerSecond: 0.3 } },
            GAGATE: { GAGATE_A: { kind: 'slide', part: 1, way: [9, 0, 0], seconds: 1 }, flag: { kind: 'swing', part: 2, axis: [0, 1, 0], angle: 1, seconds: 1 } },
            NALASR: {},
        };
        const pairs = Object.keys(works).map((name, i) => {
            const model = createModel(name, models.get('MTNK')!.source, 60, { '': [i * 30, 30], damaged: [i * 30, 27], ruin: [0, 6] }), def = model.def as { anims?: ModelDef['anims']; parts: { name: string }[] };
            models.set(name, model);
            def.anims = name === 'NALASR' ? undefined : works[name];
            def.parts[1].name = name === 'NALASR' ? 'turret' : def.parts[1].name;
            def.parts[2].name = name === 'NALASR' ? 'garrison' : def.parts[2].name;
            const { building, drawn } = createBuilding(i, name);
            return { building, drawn, saving: skin(new BuildingSkin(wardrobe, building, drawn)), whole: skin(new BuildingSkin(wardrobe, building, drawn)) };
        });
        let made = 0, saved = 0;
        for (let i = 0; i < 1500; i++) {
            for (const { building, drawn, whole } of pairs) {
                if (i % 250 < 30) {
                    building.factoryTrait.status = random() < 0.5 ? FactoryStatus.Delivering : FactoryStatus.Idle;
                    building.turretTrait = building.name === 'NALASR' ? { facing: random() * 360 } : undefined;
                    drawn.lastSuperWeaponAlmostCharged = random() < 0.5;
                    drawn.powered = random() < 0.5;
                    drawn.currentAnimType = random() < 0.5 ? AnimationType.IDLE : AnimationType.PRODUCTION;
                    building.garrisonTrait.isManned = random() < 0.5;
                    building.healthTrait.health = random() < 0.1 ? 0 : 100;
                }
                (whole as unknown as { isPosed: boolean }).isPosed = false;
            }
            let count = 0;
            for (const { saving: { model } } of pairs) {
                if (model) {
                    const { pose } = model, compute = Pose.prototype.compute;
                    pose.compute = () => {
                        count++;
                        compute.call(pose);
                    };
                }
            }
            frame();
            made += count;
            saved += pairs.length - count;
            for (const { saving, whole } of pairs) {
                expect([...saving.model!.pose.matrices]).toEqual([...whole.model!.pose.matrices]);
            }
        }
        expect(made).toBeGreaterThan(300);
        expect(saved).toBeGreaterThan(1500);
    });
    test('grass below somebody who stands lies as if he pressed it down in every frame', () => {
        const random = createRandom(5), one = new PressField(), other = new PressField(), def = { kind: 'vehicle', bounds: [-60, 0, -40, 60, 50, 40], parts: [], anims: {} } as unknown as ModelDef;
        const standing = Array.from({ length: 12 }, () => ({ place: new THREE.Vector3(random() * 6000 - 3000, 0, random() * 6000 - 3000), scale: 1, model: { def }, angle: random() * 6, since: -1, z: 0 }));
        let rolls = 0, focus = 0;
        for (let i = 0; i < 1200; i++) {
            if (i === 700 || i > 900 && i < 910) {
                focus += 1700;
            }
            for (const field of [one, other]) {
                field.follow(focus, focus / 2);
            }
            for (const it of standing) {
                one.roll(it, it.angle);
                if (it.since < 0 || other.hasRisen(it.place.z, 120, it.since)) {
                    rolls++;
                    other.roll(it, it.angle);
                    it.since = other.moment;
                }
            }
            const dt = random() * 0.04;
            one.update(dt);
            other.update(dt);
            if (i % 40 === 0 || i > 695 && i < 720) {
                const [texels, others] = [one, other].map(({ texture }) => texture.image.data as Uint8Array);
                expect(texels.findIndex((texel, k) => texel !== others[k])).toBe(-1);
            }
        }
        expect(rolls).toBeLessThan(1200 * standing.length / 10);
    });
});

describe('scenery', () => {
    test('trees and ore ask for the ground below them only now and then, and sink into a new crater soon', () => {
        const { skin, wardrobe, frame, craters } = createWorld();
        const things = Array.from({ length: 60 }, (_, i) => {
            const { thing, drawn } = createThing(i % 10 - 5, Math.floor(i / 10) - 3, i % 2 ? 'TREE01' : 'GEM01');
            return skin(i % 2 ? new TreeSkin(wardrobe, thing, drawn) : new OverlaySkin(wardrobe, thing, drawn));
        });
        frame();
        let looks = 0;
        for (let i = 0; i < 120; i++) {
            looks += frame();
        }
        // Two seconds, a tree asks once at a time and ore five times.
        expect(looks).toBeLessThan(60 * 3 * 2 / 0.24);
        for (let rx = -6; rx < 6; rx++) {
            for (let ry = -4; ry < 4; ry++) {
                craters.set(`${rx},${ry}`, -50);
            }
        }
        for (let i = 0; i < 0.46 * 60 + 1; i++) {
            frame();
        }
        things.forEach(({ model }) => expect(model!.place.y).toBeLessThan(-35));
    });
    test('a change is seen at once, though everything rests', () => {
        const { skin, wardrobe, frame } = createWorld(), { thing, drawn, object } = createThing(0, 0, 'GEM01'), ore = skin(new OverlaySkin(wardrobe, thing, drawn));
        for (let i = 0; i < 5; i++) {
            frame();
        }
        expect(ore.model!.state).toBe('3');
        thing.value = 7;
        frame();
        expect(ore.model!.state).toBe('7');
        object.visible = false;
        frame();
        expect(ore.model!.isVisible).toBe(false);
        object.visible = true;
        frame();
        expect(ore.model!.isVisible).toBe(true);
    });
});

test('a pose that is set back is that of a new model', () => {
    const def = {
        parts: ['body', 'garrison', 'a', 'b', 'c'].map((name, i) => ({ name, parent: i ? 0 : -1, pivot: [i, 0, 1] })),
        anims: { walk: { kind: 'frames', parts: [2, 3, 4], seconds: 1 } },
    } as unknown as ModelDef;
    const pose = new Pose(def), rest = [...pose.matrices];
    expect(pose.isShown(1)).toBe(false);
    expect([2, 3, 4].map((part) => pose.isShown(part))).toEqual([true, false, false]);
    for (let i = 0; i < 3; i++) {
        pose.animate({ time: 0.4 + i, way: 0 });
        pose.turn(0, 0, 1, 0, 1);
        pose.shift(3, 1, 2, 3);
        pose.show(1, true);
        pose.compute();
        expect([...pose.matrices]).not.toEqual(rest);
        pose.reset();
        pose.compute();
        expect([...pose.matrices]).toEqual(rest);
    }
});
