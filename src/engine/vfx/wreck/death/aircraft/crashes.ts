import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import type { Piece } from "../../solid/Piece";
import { eatSkin, type CrashScene } from "./CrashScene";
/** The match lets the bombs of an airship explode about so many seconds after the shot. */
const CABIN_SECONDS = 1.5;
/** Share of its heat that the frame of an airship keeps in a second on the ground. */
const GROUND_COOLING = 0.6;
/** Ways in which an aircraft comes down. */
export type CrashFate =
    /** Its engine burns and it dives into the ground. */
    | "dive"
    /** A wing breaks off, the rest rolls around the other one. */
    | "loseWing"
    /** The tail breaks off and it tumbles nose over tail. */
    | "loseTail"
    /** Turns around itself like a falling leaf. */
    | "flatSpin"
    /** Lands on its belly and slides until it burns. */
    | "glide"
    /** Falls to burning pieces in the air. */
    | "burst"
    /** Without its tail rotor it whirls around itself. */
    | "loseTailRotor"
    /** The main rotor flies away and the hull falls like a stone. */
    | "loseRotor"
    /** Comes down hard with its last lift and tips over. */
    | "hardLanding"
    /** The fire eats its skin from the tail to the nose. */
    | "burnThrough"
    /** Breaks in the middle, both halves sink with the broken end first. */
    | "fold"
    /** Loses its gas and sinks nose first. */
    | "sag"
    /** Its load goes off in the air. */
    | "bombsGoOff";
/** What happens at the hit. Each of them tells the scene what to do on the ground. */
export const CRASHES: Record<CrashFate, (scene: CrashScene) => void> = {
    dive(scene) {
        const { random } = scene.tools.ctx;
        hitEngine(scene, -0.6);
        scene.steer({ nose: 0.95, rolling: random.sign() * random.range(40, 200), weight: 0.75 });
        scene.burnAlong(3, 1.1, -1, -0.35);
        scene.onLand = () => smash(scene, 1.5, 0.45);
    },
    loseWing(scene) {
        const { random } = scene.tools.ctx;
        const side = findHitSide(scene);
        hitEngine(scene, 0, side * 0.45);
        breakWing(scene, side, 190);
        // The other wing still carries.
        scene.steer({ nose: 0.6, rolling: -side * random.range(900, 1500), turning: side * random.range(20, 80) });
        scene.smokeFrom = -0.1;
        scene.burnAlong(3, 0.8, -0.3, 0.2);
        scene.onLand = () => smash(scene, 1.3, 0.4);
    },
    loseTail(scene) {
        const { random } = scene.tools.ctx;
        hitEngine(scene, -0.6);
        const tail = scene.shed({ x: -1, y: 0, z: 0, distance: scene.art.hull.solid.half[0] * 0.36, ragged: 2, glow: 230 }, { out: 170, up: 170, turn: 7 });
        fallBurning(scene, tail, 0.3);
        scene.steer({ pitching: random.range(420, 700), turning: random.spread(200), wobble: 4 });
        scene.smokeFrom = -0.3;
        scene.onLand = () => smash(scene, 1.25, 0.35);
    },
    flatSpin(scene) {
        const { random } = scene.tools.ctx;
        const side = random.sign();
        hitEngine(scene, -0.4, side * 0.4);
        scene.steer({ pitch: 13, roll: side * 17, turning: side * random.range(650, 1000), wobble: 5 });
        scene.smokeFrom = -0.9;
        scene.burnAlong(3, 0.7, -0.8, -0.1);
        scene.onLand = () => {
            const { hull } = scene;
            const place = scene.locate(0, 0, 0.4);
            scene.boom(1.15 * scene.size, place);
            scene.fling(9 * scene.size, place, 480, 760);
            slow(hull, 0.3);
            const halves = scene.split({ x: 0.94, y: 0.34, z: 0, distance: 0, ragged: 2, glow: 220 }, { out: 210, up: 260, turn: 4 });
            for (const half of halves) {
                half.body.wy = side * PACE * random.range(3, 6);
                half.burn = random.range(3, 6);
            }
            scene.after(0.5, () => scene.settle(random.range(12, 20)));
            scene.popShells(2.5, 1.4);
        };
    },
    glide(scene) {
        const { random } = scene.tools.ctx;
        hitEngine(scene, -0.7);
        scene.steer({ pitch: -9, nose: 0.3, roll: random.spread(14), wobble: 3.5 });
        scene.burnAlong(2.6, 0.7, -1, -0.5);
        scene.onLand = () => slide(scene);
    },
    burst(scene) {
        const { random } = scene.tools.ctx;
        const middle = scene.locate(0, 0, 0.5);
        scene.boom(1.5 * scene.size, middle, "fire");
        scene.boom(1.1 * scene.size, middle);
        scene.burst(random.int(6, 9), 420);
        rain(scene, 14);
        scene.sparks(24, middle, 760);
    },
    loseTailRotor(scene) {
        const { random } = scene.tools.ctx;
        const side = random.sign();
        const place = scene.locate(-0.9, 0, 0.7);
        scene.boom(0.45 * scene.size, place);
        scene.fling(5, place, 330, 420);
        const tail = scene.shed({ x: -1, y: 0, z: 0, distance: scene.art.hull.solid.half[0] * 0.55, ragged: 2, glow: 230 }, { out: 190, up: 140, turn: 9 });
        fallBurning(scene, tail, 0.2);
        scene.char(2.5, 170);
        scene.steer({ turning: side * random.range(800, 1200), roll: side * 15, pitch: 9, wobble: 8, weight: 0.45 });
        scene.smokeFrom = -0.6;
        scene.burnAlong(2.5, 0.8, -0.7, -0.2);
        scene.onLand = () => tumble(scene, side);
    },
    loseRotor(scene) {
        const { random } = scene.tools.ctx;
        const mast = scene.locate(0, 0, 1.05);
        scene.boom(0.5 * scene.size, mast);
        scene.sparks(18, mast, 520);
        scene.loseRotor();
        scene.char(2.5, 170);
        scene.steer({ rolling: random.sign() * random.range(160, 420), pitching: random.range(60, 210), weight: 0.8 });
        scene.burnAlong(2, 0.9, -0.5, 0.3);
        scene.onLand = () => smash(scene, 1.25, 0.5);
    },
    hardLanding(scene) {
        const { random } = scene.tools.ctx;
        const side = random.sign();
        hitEngine(scene, -0.3);
        scene.steer({ pitch: 15, roll: side * 9, turning: side * random.range(60, 170), wobble: 4, weight: 0.32 });
        scene.burnAlong(3 / PACE, 0.8, -0.6, 0);
        // The pilot pulls it up at the last moment.
        scene.inFlight(0.7, () => scene.steer({ pitch: -14 }));
        scene.onLand = () => {
            const { hull } = scene;
            const place = scene.locate(0, 0, 0.1);
            scene.boom(0.4 * scene.size, place);
            scene.sparks(16, place, 480);
            scene.throwRotors(520);
            slow(hull, 0.6);
            hull.body.friction = 0.55;
            const tip = scene.turnIntoWorld(1, 0, 0);
            hull.release(0, random.range(130, 220), 0, tip.x * side * 3.4, side * 0.8, tip.z * side * 3.4);
            scene.bailOut(0.7);
            scene.burnAlong(2.6, 1.4);
            scene.after(random.range(2, 3), () => {
                const roof = scene.locate(0, 0, 0.6);
                scene.boom(1.05 * scene.size, roof, "fire");
                scene.boom(0.7 * scene.size, roof);
                scene.split({ x: 1, y: 0, z: 0, distance: random.spread(3), ragged: 2, glow: 240 }, { out: 150, up: 230, turn: 3 });
                scene.fling(8, roof, 420, 860);
                scene.settle(random.range(14, 22));
            });
        };
    },
    burnThrough(scene) {
        const { random } = scene.tools.ctx;
        const stern = scene.locate(-0.85, 0, 0.6);
        scene.boom(0.65 * scene.size, stern, "fire");
        scene.fling(5, stern, 260, 300);
        scene.openSkin(-1);
        scene.burnSkin(random.range(2, 2.5) / PACE);
        // The stern has no gas any more.
        scene.steer({ pitch: -random.range(11, 19), turning: random.spread(16), weight: 0.17 });
        dropCabin(scene);
        scene.inFlight(random.range(1.15, 1.5), () => {
            const { hull, art: { hull: { solid } } } = scene;
            scene.boom(0.45 * scene.size, scene.locate(-0.4, 0, 0.5), "fire");
            const tail = scene.shed({ x: -1, y: 0, z: 0, distance: solid.half[0] * 0.26, ragged: 3, glow: 255 }, { out: 50, up: 0, turn: 0.7 });
            if (tail) {
                tail.wear.heat = hull.wear.heat;
                sinkBurning(scene, tail, 0.55, 0.8);
            }
        });
        scene.onLand = () => collapse(scene);
    },
    fold(scene) {
        const { random } = scene.tools.ctx;
        const middle = scene.locate(0, 0, 0.4);
        scene.boom(0.9 * scene.size, middle, "fire");
        scene.boom(0.6 * scene.size, middle);
        scene.openSkin(0);
        dropCabin(scene);
        const { half } = scene.art.hull.solid;
        const halves = scene.breakInTwo({ x: 1, y: 0, z: 0, distance: random.spread(0.12) * half[0], ragged: 3, glow: 255 }, { out: 40, up: 0, turn: 0 });
        const left = scene.turnIntoWorld(0, 1, 0);
        const front = scene.turnIntoWorld(1, 0, 0);
        const { x, z } = scene.ground;
        for (const half of halves) {
            const { body } = half;
            const isBow = (body.x - x) * front.x + (body.z - z) * front.z > 0;
            const swing = (isBow ? -1 : 1) * PACE * random.range(0.28, 0.5);
            eatSkin(half, random.range(2, 2.8) / PACE);
            sinkBurning(scene, half, random.range(0.17, 0.24), swing, left);
        }
        rain(scene, 8);
    },
    sag(scene) {
        const { random } = scene.tools.ctx;
        scene.boom(0.45 * scene.size, scene.locate(0.5, 0, 0.9), "fire");
        scene.steer({ pitch: random.range(20, 30), turning: random.spread(20), wobble: 1.6, weight: 0.16 });
        scene.hull.slumpTo(0.72, 1.8 / PACE);
        scene.char(2.6 / PACE, 190);
        scene.jet(0.45, 0.3, 0.95, 2.4 / PACE, 0.9);
        scene.inFlight(0.4, () => scene.jet(0.05, -0.4, 0.9, 1.8 / PACE, 0.7));
        scene.inFlight(0.8, () => scene.jet(-0.4, 0.2, 0.95, 1.4 / PACE, 0.8));
        dropCabin(scene);
        for (const delay of [0.55, 1.2]) {
            scene.inFlight(delay, () => {
                const place = scene.locate(random.spread(0.6), random.spread(0.6), random.range(0.4, 0.9));
                scene.boom(0.35 * scene.size, place, "fire");
                scene.fling(3, place, 300, 260);
            });
        }
        scene.onLand = () => {
            scene.openSkin(0.9);
            scene.hull.burnThrough(170, 1.2);
            scene.boom(1.1 * scene.size, scene.locate(0.8, 0, 0.3), "fire");
            collapse(scene);
        };
    },
    bombsGoOff(scene) {
        const { random } = scene.tools.ctx;
        [0.1, -0.5, 0.55].forEach((front, i) => scene.after(i * 0.17, () => {
            const place = scene.locate(front, random.spread(0.4), 0.3);
            scene.boom(0.5 * scene.size, place, i ? "shell" : "fire");
            scene.fling(4, place, 420, 420);
        }));
        scene.steer({ weight: 0.05, wobble: 3 });
        scene.char(0.6, 170);
        scene.after(0.55, () => {
            const middle = scene.locate(0, 0, 0.4);
            scene.boom(1.1 * scene.size, middle, "fire");
            scene.boom(0.9 * scene.size, middle);
            scene.openSkin(0);
            scene.hull.wear.gone = random.range(60, 120);
            const parts = scene.burst(random.int(9, 12), 360);
            for (const part of parts) {
                part.cooling = 0.8;
                part.body.weight = random.range(0.4, 0.8);
            }
            rain(scene, 18);
        });
    },
};
function hitEngine(scene: CrashScene, front: number, left = 0): void {
    const place = scene.locate(front, left, 0.6);
    scene.smokeFrom = front;
    scene.boom(0.42 * scene.size, place);
    scene.fling(4, place, 300, 320);
    scene.sparks(12, place, 480);
    scene.char(2.2, 165);
    scene.heatUp(0.13, 0.7, 0.9);
}
/** 1 = hit from the left, -1 = from the right. */
function findHitSide(scene: CrashScene): number {
    const { blow: { dirX, dirZ } } = scene.end;
    const from = scene.turnIntoHull(-dirX, -dirZ).y;
    return Math.abs(from) > 0.25 ? Math.sign(from) : scene.tools.ctx.random.sign();
}
function breakWing(scene: CrashScene, side: number, speed: number): void {
    const { art: { hull: { solid: { half } } }, tools: { ctx: { random } } } = scene;
    const sweep = random.range(-0.1, 0.25);
    const length = Math.hypot(1, sweep);
    const wing = scene.shed({ x: sweep / length, y: side / length, z: 0, distance: half[1] * random.range(0.26, 0.42), ragged: 2, glow: 235 },
        { out: speed, up: 160, turn: 8 });
    fallBurning(scene, wing, 0.5);
}
/** A part that came off in the air. */
function fallBurning(scene: CrashScene, part: Piece | undefined, flutter: number): void {
    if (part) {
        part.burn = scene.tools.ctx.random.range(3, 6);
        part.body.flutter = flutter;
        part.onStrike = () => scene.ignite(part);
    }
}
/** A large part of an airship that comes down slowly and falls in on itself. `swing` in radians per second around `axis`. */
function sinkBurning(scene: CrashScene, part: Piece, weight: number, swing: number, axis = scene.turnIntoWorld(0, 1, 0)): void {
    const { random } = scene.tools.ctx;
    const { body } = part;
    body.weight = weight;
    body.wx = axis.x * swing;
    body.wy = random.spread(0.3);
    body.wz = axis.z * swing;
    part.burn = 7;
    part.keep = random.range(16, 26);
    part.onStrike = () => {
        body.weight = 1;
        part.cooling = GROUND_COOLING;
        part.slumpTo(random.range(0.45, 0.65), 1.4 / PACE);
        scene.ignite(part);
        layFires(scene, part, 3);
    };
}
/** The cabin with the bombs comes off first. It is on the ground when the match lets the bombs explode. */
function dropCabin(scene: CrashScene): void {
    const { solid } = scene.art.hull;
    const { end: { hasBlast }, tools: { ctx: { random } } } = scene;
    if (hasBlast && random.chance(0.4)) {
        return;
    }
    const cabin = scene.shed({ x: 0, y: 0, z: -1, distance: solid.half[2] * 0.66, ragged: 1.5, glow: 70 }, { out: 60, up: -80, turn: 1.4 });
    if (cabin) {
        cabin.burn = 2;
        if (hasBlast) {
            // As fast as if it had fallen from the start of the shot, or the explosion of the match would come before it.
            cabin.body.vy = -Math.max(0, scene.height / CABIN_SECONDS - (GRAVITY * CABIN_SECONDS) / 2);
        }
        cabin.onStrike = ({ body: { x, y, z } }) => {
            scene.boom((hasBlast ? 0.9 : 0.4) * scene.size, { x, y, z });
            scene.tools.debris.puff(x, y, z, 50);
        };
    }
}
/** Burning drops and splinters all over the place below. */
function rain(scene: CrashScene, count: number): void {
    const { ctx: { bodies, random, amount }, debris, art } = scene.tools;
    const { x, y, z, vx, vz } = scene.hull.body;
    for (let n = amount(count); n > 0; n--) {
        const angle = random.next() * Math.PI * 2;
        const speed = PACE * random.range(70, 360);
        bodies.spawn(random.pick(random.chance(0.6) ? debris.burningMetal : debris.metal), x, y, z, vx * 0.6 + Math.cos(angle) * speed, PACE * random.range(-35, 270),
            vz * 0.6 + Math.sin(angle) * speed, -1, art.getPaintRow(scene.end.color));
    }
}
/** Keeps only a share of its speed when it hits the ground. */
function slow({ body }: Piece, share: number): void {
    body.vx *= share;
    body.vy = 0;
    body.vz *= share;
}
/** Hits the ground at full speed. */
function smash(scene: CrashScene, power: number, share: number): void {
    const { random } = scene.tools.ctx;
    const { hull, size } = scene;
    const place = scene.locate(0, 0, 0.3);
    scene.boom(power * size, place);
    scene.boom(power * 0.7 * size, place, "fire");
    scene.plough();
    scene.throwRotors(560);
    slow(hull, share);
    const parts = scene.shatter(random.int(4, 7), { out: random.range(170, 260), up: random.range(260, 430), turn: 8 }, 215);
    for (const part of parts) {
        part.burn = random.range(2, 6);
    }
    scene.fling(11 * size, place, 560, 980);
    scene.sparks(18, place, 640);
    scene.after(0.5, () => scene.settle(random.range(12, 22)));
    scene.popShells(2.5, 1.3);
}
/** Goes on over the ground on its belly until it burns out. */
function slide(scene: CrashScene): void {
    const { ctx: { random, terrain, kit, ground, palette } } = scene.tools;
    const { hull } = scene;
    const { body } = hull;
    const side = random.sign();
    scene.boom(0.3 * scene.size, scene.locate(-0.5, 0, 0.1));
    slow(hull, 0.85);
    body.friction = 0.4;
    body.bounce = 0.12;
    hull.release(0, random.range(90, 150), 0, 0, side * random.range(0.5, 1.5), 0);
    scene.during(2.4, 26, () => {
        const speed = Math.hypot(body.vx, body.vz);
        if (speed < 60 || !body.isOnGround) {
            return;
        }
        const { x, y, z } = scene.locate(random.range(-0.8, 0.3), random.spread(0.4), 0);
        terrain.press(x, z, body.vx / speed, body.vz / speed, 46, 30 * scene.size, 0.7);
        scene.sparks(2, { x, y: y + 6, z }, 330);
        kit.burst(kit.chip, 2, x, ground.groundY(x, z) + 8, z, 180, 420, 1, palette.row("oil"));
        kit.burst(kit.dust, 1, x, y + 10, z, 60, 90);
    });
    scene.burnAlong(2.6, 1.2, -1, 0.2);
    scene.after(random.range(0.25, 0.5), () => breakWing(scene, side, 240));
    scene.bailOut(0.6);
    scene.after(random.range(2.2, 3.2), () => {
        const roof = scene.locate(-0.2, 0, 0.6);
        scene.boom(0.95 * scene.size, roof, "fire");
        scene.fling(7, roof, 400, 860);
        scene.split({ x: 1, y: 0, z: 0, distance: random.spread(4), ragged: 2, glow: 230 }, { out: 130, up: 200, turn: 2.6 });
        scene.settle(random.range(14, 24));
    });
}
/** Hits the ground while it whirls around itself, and rolls over. */
function tumble(scene: CrashScene, side: number): void {
    const { random } = scene.tools.ctx;
    const { hull, size } = scene;
    const place = scene.locate(0, 0, 0.2);
    scene.boom(0.85 * size, place);
    scene.throwRotors(720);
    scene.fling(8 * size, place, 460, 760);
    scene.sparks(16, place, 560);
    slow(hull, 0.4);
    const front = scene.turnIntoWorld(1, 0, 0);
    hull.body.friction = 0.6;
    hull.release(random.spread(120), random.range(230, 340), random.spread(120), front.x * side * 5, 0, front.z * side * 5);
    scene.burnAlong(2.4, 1.4);
    scene.after(random.range(1.6, 2.5), () => {
        const roof = scene.locate(0, 0, 0.5);
        scene.boom(1.1 * size, roof, "fire");
        for (const part of scene.shatter(random.int(3, 5), { out: 190, up: 330, turn: 6 }, 215)) {
            part.burn = random.range(2, 5);
        }
        scene.fling(7, roof, 430, 900);
        scene.settle(random.range(12, 20));
    });
}
/** The frame of an airship touches the ground, breaks and sinks down. */
function collapse(scene: CrashScene): void {
    const { random } = scene.tools.ctx;
    const { hull, size } = scene;
    scene.boom(0.7 * size, scene.locate(0, 0, 0.2), "fire");
    hull.body.wx = hull.body.wy = hull.body.wz = 0;
    slow(hull, 0.5);
    const parts = scene.split({ x: 1, y: 0, z: 0, distance: random.spread(0.3) * hull.body.radius * 0.1, ragged: 3, glow: 255 }, { out: 46, up: 20, turn: 0.6 });
    for (const part of parts.length ? parts : [hull]) {
        if (part.isHeld) {
            part.release();
        }
        part.slumpTo(random.range(0.4, 0.6), random.range(1.1, 1.7) / PACE);
        part.cooling = GROUND_COOLING;
        part.burn = 6;
        layFires(scene, part, 3);
    }
    scene.popShells(3, 1.6);
}
/** Burning fuel and dust along a long part that lies on the ground. */
function layFires(scene: CrashScene, part: Piece, count: number): void {
    const { ctx: { random, ground, terrain }, fires, debris } = scene.tools;
    const { half } = part.members[0].solid;
    for (let n = 0; n < count; n++) {
        const { x, z } = part.locate((((n + 0.5) / count) * 2 - 1) * half[0], random.spread(half[1] * 0.4), 0);
        const floor = ground.groundY(x, z);
        if (!ground.isWater(x, z)) {
            fires.add({ x, y: floor + 8, z, size: random.range(0.5, 0.95), seconds: random.range(9, 18), isOily: true });
            terrain.scorch(x, z, 110, 0.6);
            debris.puff(x, floor, z, 40);
        }
    }
}
