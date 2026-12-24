// The page of shoot.mjs: puts models on the ground of the battlefield and photographs them with the renderer of the game.
// `plan` says what to show, see there. Everything below is measured in world units: 256 per cell, 51.2 per metre.
import * as THREE from 'three';
import { Renderer } from '@/engine/gfx/Renderer';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { PIXEL_IN_WORLD, ViewRig } from '@/engine/view3d/camera/ViewRig';
import { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { View3D } from '@/engine/view3d/View3D';
import { EffectsQuality, getQualityProfile } from '@/performance/quality/VisualQuality';
import { coverFootprint } from '@/tools/models/footprint';
import { PlainGround } from '@/tools/models/PlainGround';
import { Stand } from '@/tools/models/Stand';
import { setLight } from '@/tools/models/stageLight';

const FAR = 20000, METER = 51.2, SHADOW_SIZE = 4096, GRASS_HEIGHT = 40, FLAT_RING = 34, RISING_RING = 90;
/** Seconds on the clock of all pictures, so that two of the same thing are the same. */
const CLOCK = 12.5;
/** Free ground around what is shown, in game pixels, and between two things. */
const MARGIN = 9, GAP = 34;
const LABEL = 15;
const GROUNDS = { soil: Surface.Soil, grass: Surface.Grass, road: Surface.Hard, hard: Surface.Hard, rock: Surface.Rock, sand: Surface.Sand, snow: Surface.Snow, water: Surface.Water };
const TIERS = { minimal: EffectsQuality.Minimal, low: EffectsQuality.Low, medium: EffectsQuality.Medium, high: EffectsQuality.High, ultra: EffectsQuality.Ultra };
const NO_PUFFS = { add() { } }, corner = new THREE.Vector3();
const radians = (degrees) => degrees * Math.PI / 180;

class Studio {
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, FAR * 2);
    rig = new ViewRig();
    viewport = { x: 0, y: 0, width: 1, height: 1 };
    lands = new Map();
    stands = [];
    constructor(plan, library) {
        this.plan = plan;
        this.renderer = new Renderer(1, 1, plan.dpr);
        this.renderer.init(document.body);
        const { camera, rig, viewport } = this;
        this.view = new View3D({ scene: new THREE.Scene(), camera, rig }, library);
        const { pipeline } = this.view;
        this.ground = new PlainGround(pipeline.uniforms);
        pipeline.land.add(this.ground.group);
        // The finest picture that the screen can show. The game only draws more coarsely where the card is too slow.
        pipeline.sharpness.find = () => plan.sizes;
        this.renderer.addScene({ scene: new THREE.Scene(), camera, viewport, pipeline, create3DObject() { }, update() { }, handleContextRestored() { } });
        const profile = getQualityProfile(TIERS[plan.quality]);
        this.view.setQuality(profile, SHADOW_SIZE);
        // The surface that a colour has where the model names none: as metal, as masonry, as anything else.
        for (let i = 0, { data } = this.view.palette.texture.image; plan.surface >= 0 && i < 256; i++) {
            data.fill(plan.surface, (512 + i) * 4 + 1, (512 + i) * 4 + 4);
            data[(256 + i) * 4 + 2] = data[(256 + i) * 4 + 2] & 7 | plan.surface << 3;
        }
        this.ground.setQuality(profile.tier);
    }
    /** Sets up the things of a picture and turns the camera. */
    arrange(shot) {
        const { view, rig } = this, { figures } = view;
        this.stands.forEach(({ figure }) => figures.remove(figure));
        rig.look(radians(shot.yaw), radians(shot.pitch));
        const isWater = shot.ground === 'water';
        this.stands = [{ id: shot.model, library: shot.library }, ...shot.beside.map((id) => ({ id, library: libraries.a, isBeside: true }))].map(({ id, library, isBeside }) => {
            const model = library.get(id);
            if (!model) throw new Error(`the model ${id} could not be loaded`);
            const stand = new Stand(figures.show(model, shot.team), { id }, 0, false, isWater);
            stand.isBeside = isBeside;
            return stand;
        });
        // Things beside it stand to its right, whichever side the camera looks from.
        let edge = 0;
        this.stands.forEach((stand, i) => {
            const { home, def: { bounds: [x0, , z0, x1, , z1] } } = stand, scale = stand.factor = scaleOf(stand);
            const across = (x, z) => (x * rig.right.x + z * rig.right.z) * scale, sides = [across(x0, z0), across(x1, z0), across(x0, z1), across(x1, z1)];
            const left = Math.min(...sides), right = Math.max(...sides);
            const middle = across((x0 + x1) / 2, (z0 + z1) / 2), along = i ? edge + GAP - left : -middle;
            home.set(rig.right.x * along, 0, rig.right.z * along);
            if (!i) home.set(-(x0 + x1) / 2 * scale, 0, -(z0 + z1) / 2 * scale);
            edge = along + right;
        });
        this.move(shot);
    }
    move(shot) {
        const { view, stands } = this, { pipeline } = view, settings = {
            color: shot.team, state: shot.state, clip: shot.clip, rust: shot.age, soot: shot.soot, mud: shot.mud, snow: shot.snow, wet: shot.wet, works: shot.works, fires: false,
        };
        const moment = { dt: 0, clock: CLOCK, spin: shot.spin, way: 0, speed: 0, thrust: 0, lift: 0, door: shot.open, aim: 0, built: shot.built, lamps: shot.dark ? 0 : setLight(pipeline.lightState, shot.hour) };
        const course = { radius: 1000, speed: 0, height: 0 };
        pipeline.lamps.begin();
        for (const stand of stands) {
            const { figure } = stand, plain = { ...settings, state: '', clip: 'Ready', rust: 0, soot: 0, mud: 0 }, chosen = stand.isBeside ? plain : settings;
            const update = (dt) => stand.update({ ...moment, dt }, chosen, course, NO_PUFFS, pipeline.lamps, view.rotors);
            update(0);
            // Until the movement has passed over from the pose at rest.
            if (stand.isBody || figure.model.def.clips) for (let t = 0; t < shot.time; t += 0.02) { pipeline.lamps.begin(); update(Math.min(0.02, shot.time - t)); }
            figure.scale = stand.factor;
            figure.hasPower = !shot.dark;
            const garrison = shot.garrison && !stand.isBeside ? -1 : figure.pose.part('garrison');
            if (garrison >= 0) {
                figure.pose.show(garrison, false);
                figure.pose.compute();
            }
            if (!stand.isBeside && figure.model.def.anims?.turretNo) {
                figure.pose.choose('turretNo', shot.pick);
                figure.pose.compute();
            }
            // Doors of buildings, hatches and doors of vehicles
            if (shot.open && (figure.model.def.foundation || !stand.isBeside && figure.model.def.kind === 'vehicle')) {
                figure.model.def.parts.forEach(({ open }, part) => {
                    if (open?.way) figure.pose.shift(part, ...open.way.map((v) => v * shot.open));
                    else if (open) figure.pose.turn(part, ...open.axis, open.angle * shot.open);
                });
                figure.pose.compute();
            }
            if (!stand.isBeside && (shot.turret || shot.barrel)) {
                figure.model.def.parts.forEach(({ name }, part) => {
                    if (/^turret\d?$/.test(name)) figure.pose.turn(part, 0, 1, 0, radians(shot.turret));
                    if (/^barrel\d?$/.test(name)) figure.pose.turn(part, 0, 0, 1, radians(shot.barrel));
                });
            }
            if (figure.hasOwnPose) figure.pose.compute();
        }
        pipeline.lamps.end();
    }
    /** Corners of a thing on the screen, in game pixels at zoom 1. */
    measure(stands = this.stands) {
        const { rig } = this, box = new THREE.Box2();
        for (const { home, factor, rise, def: { bounds: b } } of stands) {
            for (let i = 0; i < 8; i++) {
                corner.set(b[i & 1 ? 3 : 0], i & 2 ? b[4] : Math.max(b[1], -20), b[i & 4 ? 5 : 2]).multiplyScalar(factor).add(home);
                corner.y += rise;
                box.expandByPoint({ x: corner.dot(rig.right) / PIXEL_IN_WORLD, y: corner.dot(rig.up) / PIXEL_IN_WORLD });
            }
        }
        return box;
    }
    /** What the picture is centred on: the middle of everything, a part, or a place in metres. */
    findFocus({ focus }) {
        const { rig, stands: [first] } = this, goal = new THREE.Vector3();
        if (!focus) {
            const { min, max } = this.measure();
            return goal.addScaledVector(rig.right, (min.x + max.x) / 2 * PIXEL_IN_WORLD).addScaledVector(rig.up, (min.y + max.y) / 2 * PIXEL_IN_WORLD);
        }
        const { figure } = first;
        if (Array.isArray(focus)) return goal.fromArray(focus).multiplyScalar(METER).add(first.home);
        const part = figure.model.def.parts.findIndex(({ name }) => name === focus);
        if (part < 0) return figure.locate(focus, goal) ?? fail(`${figure.model.name} has no part or point "${focus}": ${[...figure.model.def.parts.map(({ name }) => name), ...Object.keys(figure.model.def.points ?? {})].join(' ')}`);
        return figure.pose.locate(part, [0, 0, 0], goal) ?? goal.multiplyScalar(figure.scale).applyQuaternion(figure.turn).add(figure.place);
    }
    /** Grass lies flat below what stands there. */
    press() {
        const { press } = this.ground, reach = Math.max(...this.stands.map(({ home, reach: r }) => home.length() + r));
        press.clear(0, 0, reach * 2 + 500);
        this.stands.filter((stand) => !stand.isBody && stand.lowest < GRASS_HEIGHT).forEach(({ figure }) => coverFootprint(press, figure, figure.state));
        press.settle(FLAT_RING, RISING_RING);
        this.stands.filter((stand) => stand.isBody).forEach(({ figure: { place }, reach: r }) => press.tread(place.x, place.z, r + 74));
    }
    /** @returns The canvas, which holds the picture until the end of the task */
    shoot(shot, width, height) {
        const { viewport, camera, renderer, view, rig, ground } = this, { pipeline } = view, { lightState, uniforms } = pipeline;
        this.arrange(shot);
        this.press();
        if (viewport.width !== width || viewport.height !== height) {
            Object.assign(viewport, { width, height });
            renderer.setSize(width, height, this.plan.dpr);
            camera.left = -(camera.right = width / 2 * PIXEL_IN_WORLD);
            camera.bottom = -(camera.top = height / 2 * PIXEL_IN_WORLD);
        }
        setLight(lightState, shot.hour);
        lightState.overcast = Math.max(shot.wet * 0.75, shot.snow * 0.35);
        uniforms.uClimate.value.set(shot.snow, shot.wet, shot.wet, shot.snow);
        const goal = this.findFocus(shot);
        ground.setCloseness(PIXEL_IN_WORLD / shot.zoom);
        ground.show(GROUNDS[shot.ground]);
        ground.update(0.05, goal, { x: 60, z: 24 }, shot.wet);
        camera.position.copy(rig.back).multiplyScalar(FAR).add(goal);
        camera.rotation.set(-rig.pitch, Math.PI / 4 + rig.yaw, 0, 'YXZ');
        camera.zoom = shot.zoom;
        camera.updateProjectionMatrix();
        camera.updateMatrix();
        camera.updateMatrixWorld(true);
        rig.focusHeight = goal.y;
        // The first one brings new pictures onto the card.
        for (let i = 0; i < 2; i++) {
            view.update(CLOCK);
            chooseLevel(view.figures, shot.level);
            renderer.render();
        }
        return renderer.getCanvas();
    }
}
/** @param level core, detail or fine; nothing = what the game shows at that zoom */
function chooseLevel(figures, level) {
    if (figures.fix) return figures.fix(level || undefined);
    figures.simple = level === 'core';
    // This renderer never shows what is only there from near.
    if (level === 'fine') figures.entries.forEach(({ batches }, model) => batches.forEach((batch, state) => batch.setRange(model.range(state, 'fine'))));
}
/** As large as the game draws it. Models that were made in their true size say so. */
function scaleOf({ def, scale }) {
    return def.real ? 1 : scale;
}
function fail(message) {
    throw new Error(message);
}
const libraries = {};
/** The packs of every workspace have an address of their own, and the library asks for them relative to the page. */
async function load(names) {
    const base = document.querySelector('base');
    for (const [key, wanted] of Object.entries(names)) {
        base.href = `/${key}/`;
        const library = libraries[key] = new ModelLibrary();
        await library.need(wanted);
        for (const id of wanted) if (!library.get(id)) throw new Error(`the model ${id} could not be loaded`);
    }
}
export async function photograph(plan) {
    await load(plan.names);
    const studio = new Studio(plan, libraries.a), { shots, dpr } = plan, cells = new Map();
    // Pictures with the same zoom are all as large as the largest of them.
    for (const shot of shots) {
        shot.library = libraries[shot.from];
        if (plan.size) continue;
        studio.arrange(shot);
        const { min, max } = studio.measure(), cell = cells.get(shot.zoom) ?? cells.set(shot.zoom, [0, 0]).get(shot.zoom), even = (v, most) => Math.min(Math.ceil(v / 2) * 2, Math.floor(most / dpr / 2) * 2);
        cell[0] = Math.max(cell[0], even((max.x - min.x) * shot.zoom + MARGIN * 2, plan.most[0]));
        cell[1] = Math.max(cell[1], even((max.y - min.y) * shot.zoom + MARGIN * 2, plan.most[1]));
    }
    let x = 0, y = 0, row = 0, count = 0, zoom, wide = 0;
    const places = shots.map((shot) => {
        const [w, h] = plan.size ?? cells.get(shot.zoom), width = w * dpr, height = h * dpr + (shot.label ? LABEL : 0);
        if (count && (plan.columns ? count === plan.columns : x + width > plan.most[0] || zoom !== shot.zoom)) {
            y += row + 2;
            x = row = count = 0;
        }
        const place = { x, y, w, h };
        x += width + 2;
        count++;
        zoom = shot.zoom;
        row = Math.max(row, height);
        wide = Math.max(wide, x - 2);
        return place;
    });
    const sheet = Object.assign(document.createElement('canvas'), { width: wide, height: y + row }), context = sheet.getContext('2d');
    context.fillStyle = '#1b1d1c';
    context.fillRect(0, 0, sheet.width, sheet.height);
    context.font = '11px Menlo, monospace';
    context.fillStyle = '#e8e4d8';
    shots.forEach((shot, i) => {
        const { x: left, y: top, w, h } = places[i], under = shot.label ? LABEL : 0;
        const canvas = studio.shoot(shot, w, h);
        context.drawImage(canvas, left, top + under);
        if (shot.label) context.fillText(shot.label, left + 3, top + 11);
    });
    let result = sheet;
    if (plan.enlarge > 1) {
        result = Object.assign(document.createElement('canvas'), { width: sheet.width * plan.enlarge, height: sheet.height * plan.enlarge });
        const large = result.getContext('2d');
        large.imageSmoothingEnabled = false;
        large.drawImage(sheet, 0, 0, result.width, result.height);
    }
    const facts = Object.entries(plan.names).flatMap(([key, names]) => names.map((name) => {
        const { def, source: { picture: { image } } } = libraries[key].get(name), { bounds: b } = def, stand = new Stand(studio.view.figures.show(libraries[key].get(name)), { id: name }, 0, false, false), scale = scaleOf(stand) / METER;
        return { from: key, name, metres: [b[3] - b[0], b[4] - Math.max(0, b[1]), b[5] - b[2]].map((v) => +(v * scale).toFixed(2)), triangles: (def.levels?.detail ?? def.range)[1] / 3, core: (def.levels?.core[1] ?? def.core ?? 0) / 3, fine: (def.levels?.fine?.[1] ?? 0) / 3, states: Object.keys(def.states ?? {}), parts: def.parts.map((p) => p.name), picture: [image.width, image.height] };
    }));
    const blob = await new Promise((resolve) => result.toBlob(resolve, 'image/png'));
    return { blob, facts, width: result.width, height: result.height };
}
window.photograph = photograph;
