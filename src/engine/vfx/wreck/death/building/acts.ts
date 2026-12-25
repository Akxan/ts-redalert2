import { fallSeconds, GRAVITY, toppleSeconds } from "@/engine/view3d/things/proportions";
import type { Cut } from "../../solid/carve";
import type { Piece, PieceOptions } from "../../solid/Piece";
import { fromDirection, turnVector } from "../../solid/rotation";
import type { Place } from "../../solid/Solid";
import { VOXEL } from "../../units";
import type { Block, Side, Spot } from "./Block";
import type { BuildingScene, Standing } from "./BuildingScene";
/** Direction on the map towards the viewer, and how far from it chimneys may fall. */
const TOWARDS_VIEWER = Math.PI / 4;
const TO_THE_SIDE = Math.PI * 0.62;
/** How much of a push things get that fall over, see `toppleSeconds`: the smaller, the harder. */
const HASTE = { block: 2.6, wall: 2.5, tower: 3.3, spire: 3 };
/** World units that the upper part of a building slides down a cut, and how much of its weight pulls it there. */
const SLIDE = 26 * VOXEL;
const SLIPPERY = 0.8;
/** Ways in which a building comes down. */
export type Collapse =
    /** Goes straight down floor by floor. */
    | "implode"
    /** Tips over in the direction of the hit and breaks. */
    | "lean"
    /** Its walls are blown out from inside, then the roof falls. */
    | "blowOut"
    /** Burns until only its frame stands, then that gives way. */
    | "burnDown"
    /** One wing falls first, the rest stands for a moment. */
    | "wingByWing"
    /** The roof falls in, then the walls fall outwards one by one. */
    | "caveIn"
    /** A beam cuts it, the upper part slides off. */
    | "slice"
    /** Shaken loose piece by piece from the top. */
    | "crumble"
    /** A tower breaks at its foot and falls as a whole. */
    | "topple"
    /** A tower breaks in the middle. */
    | "snap"
    /** Its energy goes off at the top and runs down. */
    | "discharge"
    /** Its tanks burst one after the other. */
    | "fireball"
    /** A reactor that glows and howls before it goes up. */
    | "meltdown";
export const COLLAPSES: Record<Collapse, (scene: BuildingScene) => void> = {
    implode(scene) {
        const { random, whole, size } = scene;
        const intro = random.range(0.55, 0.95);
        fellSpires(scene, 0, intro * 0.6);
        scene.shake(whole, intro);
        scene.charges(intro, 3 + Math.round(3 * size), 0.32, 0.12);
        scene.after(intro * 0.6, () => scene.glass(16 * size));
        scene.after(intro, () => fallStraight(scene, whole));
    },
    lean(scene) {
        const { random, whole, size, foot } = scene;
        const { x, z } = pickDirection(scene, 0.5);
        scene.boom(0.55 + 0.35 * size, { x: foot.x - x * 90, y: foot.y + 60, z: foot.z - z * 90 });
        whole.crack(hitPlace(scene, -x, -z), 60 * size, 6);
        scene.shake(whole, 0.35);
        scene.glass(14 * size);
        whole.char(3, 90);
        const seconds = tip(scene, whole, x, z, random.range(0.42, 0.6));
        scene.settle(seconds + 0.5);
    },
    blowOut(scene) {
        const { random, whole, size, foot } = scene;
        const intro = random.range(0.45, 0.8);
        whole.lightWindows(0.85);
        scene.animate(intro, (progress) => whole.heat(progress * random.range(0.7, 1)));
        scene.shake(whole, intro);
        scene.jets(intro, 9 * size);
        scene.after(intro * 0.5, () => scene.glass(26 * size));
        scene.after(intro, () => {
            const middle = { x: foot.x, y: foot.y + 90, z: foot.z };
            scene.boom(0.9 + 0.75 * size, middle, "fire");
            scene.boom(0.6 + 0.4 * size, middle);
            scene.spillGoods(7 * size);
            scene.rollDust(1.1);
            throwSpires(scene);
            const [roof, walls] = whole.openRoof();
            scene.release(walls, 7 + 4 * size, ({ outX, outZ, up }) => ({
                vx: outX * random.range(200, 380), vy: random.range(80, 260) + up * 160, vz: outZ * random.range(200, 380),
                wx: outZ * random.range(1.4, 4), wz: -outX * random.range(1.4, 4), wy: random.spread(0.8), burn: random.chance(0.5) ? random.range(2, 6) : 0,
            }), 70);
            const half = random.spread(0.6);
            scene.release(roof, 3 + 2 * size, ({ outX, outZ }) => ({
                vx: outX * 90, vy: random.range(330, 520), vz: outZ * 90, wx: outZ * 0.8 + half, wz: -outX * 0.8, burn: 4,
            }), 70);
            scene.fling(9 * size, () => scene.pickGround(0.5), 420, 900);
        });
        const { x, z } = pickDirection(scene, 0.6);
        const stand = intro + random.range(1.3, 1.9);
        scene.layFloor();
        const rear = scene.createRear(1);
        if (rear) {
            scene.after(intro + 0.7, () => scene.shake(rear, stand - intro - 0.7));
            scene.after(stand, () => tip(scene, rear, x, z, 0.45, 0.4));
        }
        scene.settle(intro + 0.8, 1.5);
    },
    burnDown(scene) {
        const { random, whole, size, foot } = scene;
        const seconds = random.range(2, 2.8);
        scene.boom(0.45 + 0.3 * size, scene.pickWall(0.3), "fire");
        whole.lightWindows(0.7);
        whole.heat(0.8);
        whole.char(seconds * 0.7, 245);
        scene.jets(seconds, 6 * size, 0.8);
        scene.burn(seconds + 0.6, 34);
        fellSpires(scene, seconds * 0.4, seconds, true);
        scene.glass(14 * size);
        scene.layFloor();
        const frame = scene.createFrame();
        scene.during(seconds, 5, () => whole.heat(random.range(0.55, 1)));
        scene.animate(seconds, (progress) => whole.thin(Math.max(0, progress - 0.22) * 0.95));
        scene.after(seconds * 0.8, () => scene.fling(5 * size, () => scene.pickWall(0.7), 90, 60));
        scene.after(seconds, () => {
            scene.release(whole, 6 + 3 * size, ({ outX, outZ }) => ({ vx: outX * 60, vz: outZ * 60, wx: outZ, wz: -outX, burn: random.range(2, 5) }), 200);
            scene.raiseDust(5 * size, 200);
            if (!frame) {
                return;
            }
            const { x, z } = pickDirection(scene, 1.2);
            tip(scene, frame, x, z, random.range(0.35, 0.55));
            scene.boom(0.4 + 0.2 * size, foot, "fire");
        });
        scene.settle(seconds + 0.9, 1.7);
    },
    wingByWing(scene) {
        const { random, whole, size, foot } = scene;
        const { x, z } = pickDirection(scene, 0.3);
        scene.boom(0.7 + 0.4 * size, { x: foot.x - x * 160 * size, y: foot.y + 70, z: foot.z - z * 160 * size });
        const across = turnToBuilding(-x, -z);
        const isDeep = scene.end.depth > scene.end.width;
        fellSpires(scene, 0, 0.6, true);
        // Across its longer side, the wing that was hit is the first one.
        const side = Math.sign(isDeep ? across.x : across.y) || 1;
        const distance = random.range(-6, 10);
        const plane: Cut = { x: isDeep ? side : 0, y: isDeep ? 0 : side, z: 0, distance, ragged: 5, glow: 0 };
        const [hit, rest] = whole.cut(plane);
        // Where the wing in front is gone, one looks into the rooms of the other one.
        const rooms = side < 0 ? scene.createSection(isDeep ? 0 : 1, -distance, 0.7) : undefined;
        scene.shake(hit, 0.2);
        scene.glass(18 * size);
        scene.after(0.22, () => scene.goDown(hit, { dirX: -x, dirZ: -z, angle: 0.22 }));
        const pause = Math.max(1.3, scene.getFall(hit)) + random.range(0.1, 0.8);
        rest.char(pause + 1, 120);
        scene.after(0.9, () => {
            scene.shake(rest, pause - 0.9);
            scene.jets(pause - 0.9, 5 * size, 0.7);
        });
        const isLeaning = random.chance(0.5);
        for (const block of rooms ? [rest, rooms] : [rest]) {
            scene.after(pause, () => isLeaning ? tip(scene, block, -x, -z, 0.45) : scene.goDown(block));
        }
        scene.settle(pause + 1);
    },
    caveIn(scene) {
        const { random, whole, size, foot, end: { width, depth } } = scene;
        scene.boom(0.45 + 0.35 * size, scene.pickSurface());
        scene.glass(12 * size);
        scene.spillGoods(5 * size);
        fellSpires(scene, 0, 0.25, true);
        scene.layFloor();
        // The floors of a model go down with its roof, so there is nothing to see behind the walls.
        const inside = scene.isSkinned ? scene.takeInside() : undefined;
        const rear = scene.isSkinned ? undefined : scene.createRear(0.8);
        const [roof, walls] = whole.openRoof();
        const sides = walls.openCorner(width, depth);
        inside && roof.join(inside);
        const { z: top } = roof.center;
        const drop = top * VOXEL * 0.5, fall = scene.isSkinned ? scene.getFall(roof) : fallSeconds(drop);
        roof.pieces.forEach((piece) => piece.behind = 40);
        const { x, z } = pickDirection(scene, Math.PI);
        // One side gives way first while the other one still hangs on its wall.
        const edge = turnToBuilding(-x, -z);
        if (!scene.isSkinned) {
            roof.hingeAt({ x: (edge.x * depth) / 2 / VOXEL, y: (edge.y * width) / 2 / VOXEL, z: top });
        }
        const angle = Math.min(0.42, (top * VOXEL * 0.45) / (Math.abs(edge.x) * depth + Math.abs(edge.y) * width));
        // It comes down between the walls, and they can stand farther back than the edge of the footprint.
        const away = scene.isSkinned ? 0 : (roof.findCover(scene.shell.whole) + 6) * VOXEL;
        const { foot: under } = roof;
        scene.after(0.15, () => {
            if (scene.isSkinned) {
                scene.goDown(roof, { dirX: x, dirZ: z, angle: 0.16, spread: 0.2 });
            }
            else {
                scene.animate(fall, (progress) => {
                    under.x = foot.x - away * progress;
                    under.z = foot.z - away * progress;
                    roof.move({ dirX: x, dirZ: z, angle: angle * progress, sunk: progress * progress * drop });
                });
            }
            sides.forEach(({ wall }) => scene.shake(wall, fall));
        });
        scene.after(0.15 + fall, () => scene.release(roof, 5 + size, () => ({})));
        scene.after(0.3 + fall, () => {
            scene.raiseDust(6 * size + 3, 420);
            scene.clatter(700);
            scene.spillGoods(4 * size);
        });
        const stand = fall + random.range(1.5, 2.1);
        if (rear) {
            scene.after(fall + 0.8, () => scene.shake(rear, stand - fall - 0.8));
            scene.after(stand, () => tip(scene, rear, x, z, 0.4, 0.4));
        }
        // They fall flat on the ground outside, one after the other.
        const first = random.int(0, sides.length - 1);
        sides.forEach((_, i) => scene.after(0.35 + fall + i * random.range(0.35, 0.6), () => fallFlat(scene, sides[(first + i) % sides.length])));
        scene.boom(0.3, foot);
        scene.settle(fall + 1.2);
    },
    slice(scene) {
        const { random, whole, size } = scene;
        const slant = random.sign() * random.range(0.35, 0.6);
        const isAlong = random.chance(0.5);
        const length = Math.hypot(1, slant);
        const middle = whole.height * random.range(0.38, 0.55);
        const plane: Cut = {
            x: isAlong ? slant / length : 0, y: isAlong ? 0 : slant / length, z: 1 / length, distance: middle / length, ragged: 0.5, glow: 255,
        };
        scene.layFloor();
        const rear = scene.createRear(0.6);
        if (rear) {
            whole.join(rear);
        }
        const [upper, stump] = whole.cut(plane);
        // It slides down the cut.
        const down = turnVector(fromDirection(0), isAlong ? Math.sign(slant) : 0, isAlong ? 0 : Math.sign(slant), 0);
        [upper, stump].forEach((block) => block.heat(1, 0.62));
        scene.boom(0.3 + 0.2 * size, scene.pickWall(0.45), "fire");
        scene.during(0.6, 24, () => scene.flash(scene.pickWall(0.45), 160, "fire", 0.1, 0.6));
        scene.fling(3 * size, () => scene.pickWall(0.5), 200, 300);
        const slide = Math.sqrt((2 * SLIDE * length) / (GRAVITY * SLIPPERY * Math.abs(slant)));
        const { foot } = upper;
        const start = { x: foot.x, y: foot.y, z: foot.z };
        scene.after(0.35, () => scene.animate(slide, (progress) => {
            const way = progress * progress * SLIDE;
            foot.x = start.x + down.x * way;
            foot.z = start.z + down.z * way;
            foot.y = start.y - way * Math.abs(slant);
            upper.move({ dirX: down.x, dirZ: down.z, angle: 0.24 * progress });
        }));
        scene.after(0.35 + slide, () => {
            foot.y = start.y;
            scene.release(upper, 6 + 3 * size, ({ outX, outZ }) => ({
                vx: down.x * 210 + outX * 60, vy: -120, vz: down.z * 210 + outZ * 60, wx: down.z * 1.3 + random.spread(1), wz: -down.x * 1.3 + random.spread(1),
            }), 120);
            scene.spillGoods(4 * size);
        });
        scene.after(0.35 + slide + 0.35, () => {
            scene.rollDust(0.8, { x: start.x + down.x * 200, y: start.y, z: start.z + down.z * 200 });
            scene.clatter(800);
        });
        const pause = 0.35 + slide + random.range(0.9, 1.5);
        scene.after(0.35 + slide, () => scene.shake(stump, pause - 0.35 - slide));
        scene.after(pause, () => scene.goDown(stump));
        scene.settle(pause + 0.8, 0.7);
    },
    crumble(scene) {
        const { random, whole, size } = scene;
        const intro = random.range(0.4, 0.7);
        scene.boom(0.35 + 0.2 * size, scene.pickWall(0.5));
        for (let n = 0; n < 3; n++) {
            whole.crack(hitPlace(scene, random.spread(1), random.spread(1)), 46 * size, 5);
        }
        scene.shake(whole, intro, 2);
        fellSpires(scene, 0, intro * 0.8);
        scene.after(intro, () => {
            const pieces = scene.release(whole, 12 + 6 * size, () => ({}));
            const top = Math.max(...pieces.map(({ body }) => body.y));
            for (const piece of pieces) {
                const { body } = piece;
                const share = (top - body.y) / Math.max(1, top - scene.foot.y);
                const flatX = body.x - scene.foot.x;
                const flatZ = body.z - scene.foot.z;
                const flat = Math.hypot(flatX, flatZ) || 1;
                piece.isHeld = true;
                scene.after(share * random.range(1.1, 1.9), () => {
                    piece.release((flatX / flat) * random.range(20, 130), 0, (flatZ / flat) * random.range(20, 130), random.spread(1.4), random.spread(0.6), random.spread(1.4));
                    scene.blowDust({ x: body.x, y: body.y, z: body.z, outX: flatX / flat, outZ: flatZ / flat, up: 1 - share }, 2);
                });
            }
        });
        for (const delay of [0.5, 0.9, 1.4]) {
            scene.after(intro + delay, () => scene.rollDust(0.55));
        }
        scene.settle(intro + 1.6, 0.4);
    },
    topple(scene) {
        const { random, whole, foot, size } = scene;
        const { x, z } = pickDirection(scene, 0.25);
        scene.boom(0.6 + 0.3 * size, { x: foot.x - x * 50, y: foot.y + 40, z: foot.z - z * 50 });
        const [tower, stump] = whole.cut({ x: 0, y: 0, z: 1, distance: whole.height * random.range(0.1, 0.18), ragged: 5, glow: 60 });
        const reach = 9;
        const hinge = turnToBuilding(x, z);
        tower.hingeAt({ x: hinge.x * reach, y: hinge.y * reach, z: whole.height * 0.12 });
        const seconds = fallLikeTree(scene, tower, x, z);
        stump.char(2, 120);
        scene.after(seconds + 1.5, () => scene.goDown(stump));
        scene.settle(seconds + 0.4, 0.7);
    },
    snap(scene) {
        const { random, whole, size } = scene;
        const { x, z } = pickDirection(scene, 0.5);
        const middle = random.range(0.42, 0.6);
        const [upper, lower] = whole.cut({ x: 0, y: 0, z: 1, distance: whole.height * middle, ragged: 6, glow: 120 });
        scene.boom(0.6 + 0.3 * size, { ...scene.foot, y: scene.foot.y + scene.height * middle });
        scene.fling(5, () => scene.pickWall(middle), 260, 380);
        [upper, lower].forEach((block) => block.heat(1, 0.6));
        const hinge = turnToBuilding(x, z);
        const reach = 7;
        upper.hingeAt({ x: hinge.x * reach, y: hinge.y * reach, z: whole.height * middle });
        const seconds = toppleSeconds(whole.height * (1 - middle) * VOXEL, HASTE.block);
        scene.animate(seconds, (progress) => upper.move({ dirX: x, dirZ: z, angle: 1.05 * accelerate(progress, HASTE.block) }));
        scene.after(seconds, () => scene.release(upper, 4 + 2 * size, () => ({ vx: x * 70, vz: z * 70 })));
        const pause = seconds + random.range(0.9, 1.6);
        lower.char(pause, 150);
        scene.after(seconds, () => scene.shake(lower, pause - seconds));
        scene.after(pause, () => random.chance(0.5) ? scene.goDown(lower) : tip(scene, lower, -x, -z, 0.6));
        scene.settle(pause + 0.7, 0.8);
    },
    discharge(scene) {
        const { random, whole, size, foot } = scene;
        const hold = random.range(0.9, 1.4);
        whole.lightWindows(0.6);
        fellSpires(scene, hold * 0.4, hold * 0.9);
        scene.flicker(whole, hold);
        scene.shake(whole, hold);
        scene.during(hold, 26, (progress) => scene.arcs(1 + Math.round(2 * progress), 1 - progress, 1));
        scene.during(hold, 9, (progress) => {
            whole.heat(random.chance(0.6) ? 0.4 + 0.6 * progress : 0.05);
            scene.flash({ ...foot, y: foot.y + scene.height * (1 - progress * 0.7) }, 420, "electric", 0.1, 0.5 + 0.5 * progress);
        });
        const top = { ...foot, y: foot.y + scene.height * 0.85 };
        scene.after(hold * 0.45, () => scene.boom(0.4, top, "electric"));
        scene.after(hold, () => {
            scene.boom(0.8 + 0.4 * size, top, "electric");
            scene.boom(0.7 + 0.3 * size, top);
            const [upper, lower] = whole.cut({ x: 0, y: 0, z: 1, distance: whole.height * random.range(0.5, 0.62), ragged: 7, glow: 255 });
            scene.release(upper, 6 + 3 * size, ({ outX, outZ }) => ({
                vx: outX * random.range(120, 320), vy: random.range(180, 460), vz: outZ * random.range(120, 320), wx: random.spread(5), wz: random.spread(5), heat: 1,
            }), 230);
            scene.glass(20 * size, top);
            scene.fling(7 * size, () => top, 420, 520);
            // The rest of the charge runs down what still stands.
            const rest = random.range(0.7, 1.1);
            scene.during(rest, 22, (progress) => scene.arcs(1, 0, 0.55 * (1 - progress) + 0.1));
            scene.after(rest, () => {
                const { x, z } = pickDirection(scene, 1);
                return random.chance(0.5) ? scene.goDown(lower) : tip(scene, lower, x, z, 0.5);
            });
            scene.during(rest + 3.5, 5, (progress) => random.chance(1 - progress) && scene.arcs(1, 0, 0.12));
        });
        scene.settle(hold + 1.5, 0.8);
    },
    fireball(scene) {
        const { random, whole, size, foot, tools: { fires, ctx: { ground } } } = scene;
        const count = 2 + Math.round(random.next() + size);
        scene.jets(0.5, 8 * size);
        whole.lightWindows(0.8);
        whole.heat(1);
        whole.char(1.6, 220);
        let time = random.range(0.1, 0.3);
        for (let i = 0; i < count; i++) {
            scene.after(time, () => {
                const place = scene.pickSurface();
                scene.boom(1 + 0.5 * size, place, "fire");
                scene.fling(5, () => place, 420, 900);
                scene.spillGoods(2);
            });
            // Burning fuel runs out into the street.
            for (let n = 0; n < 3; n++) {
                const spot = scene.pickWall(0);
                const way = random.range(60, 300);
                scene.after(time + 0.2 + way / 420, () => fires.add({
                    x: spot.x + spot.outX * way + random.spread(60), y: ground.groundY(spot.x, spot.z) + 10, z: spot.z + spot.outZ * way + random.spread(60),
                    size: random.range(0.4, 0.75), seconds: random.range(8, 16), isOily: true,
                }));
            }
            time += random.range(0.28, 0.5);
        }
        scene.burn(time + 0.6, 30);
        scene.after(time, () => {
            scene.boom(1.1 + 0.6 * size, { ...foot, y: foot.y + 70 }, "fire");
            throwSpires(scene);
            const [roof, walls] = whole.openRoof();
            const flying = ({ outX, outZ }: Spot): Partial<PieceOptions> => ({
                vx: outX * random.range(120, 330), vy: random.range(260, 620), vz: outZ * random.range(120, 330), wx: random.spread(4), wz: random.spread(4), burn: random.range(3, 7),
            });
            scene.release(roof, 5 + 3 * size, flying, 220);
            scene.release(walls, 5 + 3 * size, ({ outX, outZ }) => ({ vx: outX * 170, vy: 60, vz: outZ * 170, wx: outZ * 1.6, wz: -outX * 1.6, burn: 5 }), 200);
            scene.rollDust(0.9);
        });
        scene.settle(time + 0.6, 1.8);
    },
    meltdown(scene) {
        const { random, whole, size, foot, tools: { ctx: { particles, kit, palette } } } = scene;
        const seconds = random.range(2.2, 2.8);
        whole.lightWindows(0.95);
        scene.flicker(whole, seconds);
        scene.shake(whole, seconds);
        scene.during(seconds, 12, (progress) => {
            // The glow swells and dies faster and faster.
            const pulse = 0.5 + 0.5 * Math.sin(progress * progress * 60);
            whole.heat(0.25 + pulse * (0.35 + 0.4 * progress));
            scene.flash(scene.pickSurface(), 460, "acid", 0.14, 0.35 + 0.5 * progress);
        });
        scene.during(seconds, 2.6, () => {
            const top = scene.pickSurface();
            scene.flash(top, 520, "blood", 0.22, 1);
            particles.spawn(kit.steam, top.x, top.y, top.z, 0, 240, 0, 2);
        });
        scene.during(seconds, 16, () => {
            const { x, y, z, outX, outZ } = scene.pickWall();
            particles.spawn(random.chance(0.5) ? kit.steam : kit.smoke, x, y, z, outX * 330, random.range(40, 260), outZ * 330, 1, random.chance(0.5) ? palette.row("acid-fume") : -1);
        });
        scene.charges(seconds, 4, 0.3);
        fellSpires(scene, seconds * 0.4, seconds * 0.75);
        scene.after(seconds, () => {
            const core = { ...foot, y: foot.y + 110 };
            scene.boom(1.6 + 0.8 * size, core, "toxic");
            scene.boom(1.4 + 0.7 * size, core, "fire");
            whole.heat(1, 0.9);
            scene.release(whole, 14 + 5 * size, ({ outX, outZ, up }) => ({
                vx: outX * random.range(180, 460), vy: random.range(240, 700) + up * 200, vz: outZ * random.range(180, 460), wx: random.spread(6), wz: random.spread(6),
                burn: random.chance(0.4) ? 4 : 0,
            }), 255).forEach((piece) => piece.cooling = 0.86);
            scene.fling(14 * size, () => scene.pickGround(0.5), 520, 1100);
            scene.rollDust(1.3);
            scene.during(5, 7, (progress) => {
                const { x, y, z } = scene.pickGround();
                particles.spawn(kit.smoke, x, y + 40, z, 0, 260 * (1 - progress * 0.5), 0, 2, palette.row("acid-fume"), random.range(1.2, 2.4));
                scene.flash(foot, 380, "acid", 0.25, 0.5 * (1 - progress) + 0.1);
            });
        });
        scene.settle(seconds + 0.5, 1.4);
    },
};
/** Down and to rubble. */
function fallStraight(scene: BuildingScene, block: Block): void {
    const { x, z } = pickDirection(scene, Math.PI);
    scene.settle(scene.goDown(block, { dirX: x, dirZ: z, angle: scene.random.range(0.02, 0.1) }));
}
/**
 * Leans over faster and faster while its foot is crushed, then it breaks in the air.
 * @param dust 1 = as much as a whole building makes
 * @returns Seconds until it breaks
 */
function tip(scene: BuildingScene, block: Block, dirX: number, dirZ: number, angle: number, dust = 1): number {
    const { random, size, foot } = scene;
    const height = block.top * VOXEL;
    const seconds = toppleSeconds(height, HASTE.block);
    const { width, depth } = scene.end;
    const side = turnToBuilding(dirX, dirZ);
    // The side it falls to goes into the ground.
    block.hingeAt({ x: (side.x * depth * 0.16) / VOXEL, y: (side.y * width * 0.16) / VOXEL, z: 0 });
    scene.giveWay(seconds + fallSeconds(height * 0.3), dust, { x: foot.x + dirX * height * 0.45, y: foot.y, z: foot.z + dirZ * height * 0.45 });
    scene.animate(seconds, (progress) => {
        block.move({ dirX, dirZ, angle: angle * accelerate(progress, HASTE.block), sunk: height * 0.2 * Math.pow(progress, 2.5) });
        scene.crush(block);
        if (random.chance(0.6)) {
            scene.blowDust({ ...scene.pickWall(0.04), outX: dirX, outZ: dirZ }, 1 + 2 * progress);
        }
    });
    scene.after(seconds * 0.55, () => scene.rollDust(0.5 * dust));
    scene.after(seconds, () => {
        scene.release(block, 7 + 5 * size, ({ outX, outZ, up }) => ({
            vx: outX * random.range(10, 70), vz: outZ * random.range(10, 70), wx: random.spread(0.7), wz: random.spread(0.7), burn: up > 0.5 && random.chance(0.2) ? 5 : 0,
        }));
        scene.fling(6 * size, () => scene.pickWall(0.6), 240, 260);
        scene.spillGoods(4 * size);
        scene.glass(10 * size);
    });
    scene.after(seconds + fallSeconds(height * 0.3), () => {
        const reach = height * 0.45;
        scene.rollDust(dust, { x: foot.x + dirX * reach, y: foot.y, z: foot.z + dirZ * reach });
        scene.raiseDust((6 * size + 2) * dust);
        scene.clatter(900);
    });
    return seconds;
}
/** A wall that turns over its foot until it lies outside. */
function fallFlat(scene: BuildingScene, { wall, dirX, dirZ }: Side): void {
    const { random, size, end: { width, depth }, foot } = scene;
    const seconds = toppleSeconds(wall.top * VOXEL, HASTE.wall);
    scene.giveWay(seconds, 0.5, { x: foot.x + dirX * width * 0.7, y: foot.y, z: foot.z + dirZ * depth * 0.7 });
    scene.animate(seconds, (progress) => {
        wall.move({ dirX, dirZ, angle: 1.35 * accelerate(progress, HASTE.wall) });
        scene.crush(wall, 0.3);
    });
    scene.after(seconds, () => {
        const place = { x: foot.x + dirX * width * 0.7, y: foot.y, z: foot.z + dirZ * depth * 0.7 };
        const pieces = scene.release(wall, 3 + 5 * size, () => ({ vx: dirX * random.range(10, 60), vz: dirZ * random.range(10, 60), wx: random.spread(0.5), wz: random.spread(0.5) }));
        pieces.forEach(calm);
        scene.rollDust(0.45, place);
        scene.clatter(800);
        scene.fling(5, () => ({ x: place.x + random.spread(150), y: foot.y + 20, z: place.z + random.spread(150) }), 170, 300);
    });
}
/** A tower that falls as a whole and breaks along its length on the ground. Returns the seconds that takes. */
function fallLikeTree(scene: BuildingScene, tower: Block, dirX: number, dirZ: number): number {
    const { random, foot, size } = scene;
    const height = tower.top * VOXEL;
    const seconds = toppleSeconds(height, HASTE.tower);
    scene.giveWay(seconds, 1, { x: foot.x + dirX * height * 0.6, y: foot.y, z: foot.z + dirZ * height * 0.6 });
    scene.animate(seconds, (progress) => {
        tower.move({ dirX, dirZ, angle: 1.45 * accelerate(progress, HASTE.tower) });
        scene.crush(tower, 0.3);
        if (random.chance(0.4)) {
            scene.blowDust({ ...scene.pickGround(0.4), outX: dirX, outZ: dirZ, up: 0 }, 1);
        }
    });
    scene.after(seconds, () => {
        scene.release(tower, 4 + 2 * size, () => ({ vy: random.range(30, 130), vx: random.spread(40), vz: random.spread(40), wx: random.spread(0.5), wz: random.spread(0.5) }));
        for (const share of [0.25, 0.5, 0.75, 1]) {
            const x = foot.x + dirX * height * share * 0.9;
            const z = foot.z + dirZ * height * share * 0.9;
            scene.after(share * 0.07, () => {
                scene.tools.debris.puff(x, foot.y, z, 70);
                scene.fling(3, () => ({ x: x + random.spread(60), y: foot.y + 20, z: z + random.spread(60) }), 200, 330);
            });
        }
        scene.rollDust(0.6, { x: foot.x + dirX * height * 0.6, y: foot.y, z: foot.z + dirZ * height * 0.6 });
        scene.clatter(950);
        scene.glass(8, { x: foot.x + dirX * height * 0.8, y: foot.y + 30, z: foot.z + dirZ * height * 0.8 });
    });
    return seconds;
}
/**
 * Chimneys, masts and statues break off and fall over, each at some moment between the two.
 * @param isApart The whole does not wait for that, so they leave it at once
 */
function fellSpires(scene: BuildingScene, from: number, to: number, isApart = false): void {
    const { random, foot } = scene;
    for (const spire of scene.takeSpires()) {
        const { block, place } = spire;
        const hit = pickDirection(scene, 0.7);
        // To the outside, and never away from the viewer.
        const angle = Math.atan2((place.z - foot.z) / 300 + hit.z, (place.x - foot.x) / 300 + hit.x);
        const turned = Math.max(-TO_THE_SIDE, Math.min(TO_THE_SIDE, wrapAngle(angle - TOWARDS_VIEWER)));
        const dirX = Math.cos(TOWARDS_VIEWER + turned);
        const dirZ = Math.sin(TOWARDS_VIEWER + turned);
        const start = random.range(from, to);
        const seconds = toppleSeconds(block.height * VOXEL, HASTE.spire);
        if (isApart) {
            scene.partSpire(spire);
        }
        scene.after(start, () => {
            crackOff(scene, spire);
            scene.animate(seconds, (progress) => block.move({ dirX, dirZ, angle: accelerate(progress, HASTE.spire) }));
        });
        scene.after(start + seconds, () => scene.release(block, 1, () => ({ vx: dirX * 70, vz: dirZ * 70 })));
    }
}
/** The same by an explosion below them: they turn over in the air. */
function throwSpires(scene: BuildingScene): void {
    const { random, foot } = scene;
    for (const spire of scene.takeSpires()) {
        const { block, place } = spire;
        crackOff(scene, spire);
        const x = (place.x - foot.x) * 0.5 + random.spread(160);
        const z = (place.z - foot.z) * 0.5 + random.spread(160);
        const turn = random.range(0.008, 0.016);
        scene.release(block, 1, () => ({ vx: x, vy: random.range(520, 820), vz: z, wx: z * turn, wy: random.spread(1), wz: -x * turn, burn: random.chance(0.5) ? 4 : 0 }));
    }
}
function crackOff(scene: BuildingScene, spire: Standing): void {
    const { block, place } = spire;
    scene.partSpire(spire);
    scene.tools.debris.puff(place.x, place.y, place.z, 26 + block.height * 0.5);
    scene.fling(1 + block.height / 24, () => place, 190, 240);
}
/** Direction of the hit, or a little beside it. */
function pickDirection({ random, end: { blow } }: BuildingScene, spread: number): { x: number; z: number } {
    const angle = Math.atan2(blow.dirZ, blow.dirX) + random.spread(spread);
    return { x: Math.cos(angle), z: Math.sin(angle) };
}
/** Place on the walls of a building where something hits it that comes from this direction of the map, in its own space. */
function hitPlace({ random, shell, end: { width, depth, levels } }: BuildingScene, x: number, z: number): Place {
    const from = turnToBuilding(x, z);
    const height = Math.min(shell.height, (levels * 104.5) / VOXEL);
    return { x: (from.x * depth) / 2 / VOXEL, y: (from.y * width) / 2 / VOXEL, z: height * random.range(0.2, 0.6) };
}
/** A direction of the map in the space of a building. */
function turnToBuilding(x: number, z: number): Place {
    return { x: -z, y: -x, z: 0 };
}
function wrapAngle(angle: number): number {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
}
/** 0 to 1 like something that falls over: slow at first, then faster and faster. */
function accelerate(progress: number, haste: number): number {
    return (Math.cosh(progress * haste) - 1) / (Math.cosh(haste) - 1);
}
/** It lies already, so it does not break once more. */
function calm(piece: Piece): void {
    piece.strike(0);
}
