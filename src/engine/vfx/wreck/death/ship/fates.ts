import { PACE } from "@/engine/view3d/things/proportions";
import type { SinkingShip } from "./SinkingShip";
/** One way in which a ship ends. */
export type Fate = (ship: SinkingShip) => void;
/** The magazine blows up. Bow and stern stand up and go down apart from each other. */
export const breakInTwo: Fate = (ship) => {
    const { yard: { tools: { ctx } }, shape: { rear }, yaw, size, length, pace } = ship;
    const { random } = ctx;
    const x = rear + length * random.range(0.4, 0.62);
    const along = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const part = (side: 1 | -1, delay: number, holds: number) => ship.addHulk(
        { delay, fill: 2.7, pitch: side * random.range(1.2, 1.5), roll: random.spread(0.5), settle: 8, holds: holds / pace, dive: random.range(56, 76) },
        { cut: { x, side }, heat: 1, soot: 0.3, turnSpeed: random.spread(0.22), vx: along.x * side * 44, vz: along.z * side * 44 },
        // The explosion lifts the middle first.
        { pitchSpeed: -side * random.range(0.5, 0.85), heaveSpeed: random.range(50, 80), rollSpeed: random.spread(0.5) },
    );
    const isBowFirst = random.chance(0.6);
    const first = random.range(4.2, 5.2);
    const second = first + random.range(1.6, 3);
    const bow = part(1, isBowFirst ? 0.1 : 0.9, isBowFirst ? first : second);
    const stern = part(-1, isBowFirst ? 0.9 : 0.1, isBowFirst ? second : first);
    ship.throwPieces(1);
    ship.scatter(12 * size, 2.2 * size, 1.5 * size, 1.1);
    ship.strike(bow, { x, y: 60, z: 0 }, 1.5 * size);
    ship.after(0.16, () => ship.explode(stern, { x: x - length * 0.12, y: 70, z: 0 }, size));
    for (const [hulk, near] of [[bow, 0.12], [stern, 0.88]] as const) {
        ship.ignite(hulk, ship.deckAt(hulk, near), 0.9, 0.2, 14);
        ship.ignite(hulk, ship.deckAt(hulk, near > 0.5 ? 0.4 : 0.6), 0.6, random.range(0.6, 1.6), 9);
        ship.after(random.range(1, 3.2), () => ship.explode(hulk, ship.deckAt(hulk, random.next()), random.range(0.3, 0.55)));
        ship.after(random.range(1.8, 3), () => ship.slideOff(hulk, 3, 1.2 * size));
    }
    ship.leakOil(size, 9);
    ship.burnOil(3 * size, 1);
};
/** Water comes in on one side until the ship rolls over and shows its red bottom. */
export const capsize: Fate = (ship) => {
    const { yard: { tools: { ctx } }, shape: { half, rear }, size, length, pace } = ship;
    const { random } = ctx;
    const side = ship.getHitSide();
    const x = rear + length * random.range(0.3, 0.7);
    const holds = random.range(11, 14) / pace;
    const hulk = ship.addHulk(
        { delay: 0.3, fill: 4.2, pitch: random.spread(0.1), roll: side, capsizes: true, settle: 6, holds, dive: 46 },
        { hole: { x, y: 4, z: side * half, radius: 26 }, heat: 0.8, soot: 0.2 }, { rollSpeed: -side * 0.16, heaveSpeed: 16 },
    );
    ship.strike(hulk, { x, y: 30, z: side * half }, 0.75 * size);
    ship.throwPieces(0.35);
    ship.scatter(4 * size, 1, 0.6, 0.8);
    ship.ignite(hulk, ship.deckAt(hulk, 0.55), 0.8, 0.3, 9);
    ship.ignite(hulk, ship.deckAt(hulk, 0.3), 0.6, 1.1, 8);
    for (const seconds of [2.6, 3.4, 4.2]) {
        ship.after(seconds / pace, () => ship.slideOff(hulk, 3 * size, 1.2 * size));
    }
    goDownBy(ship, hulk, random.pick([-1, 1]) * random.range(0.5, 0.9), holds);
    ship.launchBoats(hulk, 1, 3.4);
    ship.leakOil(size, 11);
    ship.burnOil(1.5 * size, 0.8, 1, 5);
};
/** The fire eats its way from the bow to the stern, which goes down first. */
export const burnDown: Fate = (ship) => {
    const { yard: { tools: { ctx } }, size, pace } = ship;
    const { random } = ctx;
    const holds = random.range(9, 11) / pace;
    const hulk = ship.addHulk(
        { delay: 2, fill: 6, pitch: random.range(0.16, 0.26), roll: random.spread(0.3), settle: 14, holds, dive: 50 }, { soot: 0.15, heat: 0.5 },
        { rollSpeed: random.spread(0.2), heaveSpeed: 14 },
    );
    ship.strike(hulk, ship.deckAt(hulk, 0.8), 0.8 * size);
    ship.throwPieces(0.4);
    ship.scatter(4 * size, 1, 0.5, 0.8);
    const fires = Math.max(3, Math.round(6 / pace));
    for (let i = 0; i < fires; i++) {
        ship.ignite(hulk, ship.deckAt(hulk, 0.92 - (i / fires) * 0.9), random.range(0.6, 1), i * 0.75, 14 - i * 0.8);
        ship.after(i * 0.75, () => {
            hulk.soot = Math.min(1, hulk.soot + 0.8 / fires);
        });
    }
    for (const seconds of [1.4, 2.9, 4.6, 6.4, 8]) {
        ship.after(seconds + random.spread(0.4), () => ship.explode(hulk, ship.deckAt(hulk, random.range(0.1, 0.9)), random.range(0.25, 0.5)));
        ship.after(seconds + 0.6, () => ship.slideOff(hulk, 1.6 * size, size));
    }
    goDownBy(ship, hulk, random.range(0.9, 1.25), holds);
    ship.launchBoats(hulk, 1.5, 7);
    ship.leakOil(size, 11);
    ship.burnOil(2.4 * size, 0.9, 2, 7);
};
/** A hit below the water line: a column of water, a hole, and the end that has it goes down first. */
export const holed: Fate = (ship) => {
    const { yard: { tools: { ctx } }, shape: { half, rear }, size, length, pace } = ship;
    const { random } = ctx;
    const side = ship.getHitSide();
    const isInFront = random.chance(0.5);
    const x = rear + length * (isInFront ? random.range(0.62, 0.8) : random.range(0.2, 0.38));
    const down = isInFront ? -1 : 1;
    const holds = random.range(6.5, 8.5) / pace;
    const hulk = ship.addHulk(
        { delay: 0.4, fill: 4.4, pitch: down * random.range(0.2, 0.34), roll: side * random.range(0.3, 0.55), settle: 12, holds, dive: 58 },
        { hole: { x, y: 2, z: side * half * 0.95, radius: 32 }, heat: 1, soot: 0.15 },
        // It is lifted and thrown away from the explosion before it falls back.
        { heaveSpeed: 105 * PACE, rollSpeed: -side * 0.6, pitchSpeed: -down * 0.25 },
    );
    ship.strike(hulk, { x, y: 24, z: side * half }, size);
    ship.throwJet(hulk.toWorld(x, 0, side * half * 1.1));
    ship.throwPieces(0.5);
    ship.scatter(8 * size, 1.8 * size, size, 1);
    ship.ignite(hulk, { x, y: 40, z: side * half * 0.6 }, 0.9, 0.3, 12);
    ship.ignite(hulk, ship.deckAt(hulk, 0.5), 0.6, 2.4, 9);
    ship.after(random.range(1.9, 2.8), () => ship.explode(hulk, ship.deckAt(hulk, random.range(0.35, 0.65)), 0.65));
    for (const seconds of [2.8, 4.4]) {
        ship.after(seconds / pace, () => ship.slideOff(hulk, 3 * size, 1.4 * size));
    }
    goDownBy(ship, hulk, down * random.range(1, 1.3), holds);
    ship.launchBoats(hulk, 1.4, 4.4);
    ship.leakOil(size, 11);
    ship.burnOil(2 * size, 0.9, 0.6, 4);
};
/** Nothing but water: the sea bulges, sometimes the bow comes up once more, then only air and oil do. */
export const implode: Fate = (ship) => {
    const { yard: { tools: { ctx }, fx }, death: { x, z }, level, size, pace } = ship;
    const { random } = ctx;
    if (random.chance(0.65)) {
        // It is pressed down first and shoots up again, bow first.
        const hulk = ship.addHulk({ delay: 0, fill: 1, pitch: random.range(0.85, 1.15), roll: random.spread(0.5), settle: -12, holds: 4.6 / pace, dive: 62 },
            { soot: 0.2 }, { heaveSpeed: -170, pitchSpeed: 0.4 });
        ship.after(2.6, () => ship.slideOff(hulk, 2 * size, size));
    }
    else {
        ship.addHulk({ delay: 0, fill: 2.4, pitch: random.pick([-1, 1]) * random.range(0.3, 0.6), roll: random.pick([-1, 1]), settle: 30, holds: 0.6, dive: 30 },
            { soot: 0.2 }, { rollSpeed: random.spread(0.3), heaveSpeed: -20 });
    }
    ship.throwDome(x, z);
    ship.after(0.25, () => ship.throwJet({ x, z }));
    // The rest of the air leaves it when it is gone.
    ship.after(random.range(5, 6.5), () => ship.throwDome(x + random.spread(80), z + random.spread(80)));
    ship.after(3.4, () => fx.startBoil(x, level, z, 1.25 * size, 28));
    ship.surface(9 * size, 2 * size, 3, 16);
    ship.leakOil(1.7 * size, 20);
};
/** An open boat full of soldiers and boxes. Its bottom is gone at once. */
export const swamp: Fate = (ship) => {
    const { yard: { tools: { ctx } }, shape: { half }, size } = ship;
    const { random } = ctx;
    const side = ship.getHitSide();
    const down = random.pick([-1, 1]);
    const holds = random.range(3.4, 4.6);
    const hulk = ship.addHulk(
        { delay: 0.3, fill: 2.2, pitch: down * random.range(0.25, 0.45), roll: side * random.range(0.2, 0.6), settle: 9, holds, dive: 48 },
        { heat: 0.8, soot: 0.35, turnSpeed: random.spread(0.5) }, { rollSpeed: -side * 0.5, pitchSpeed: random.spread(0.5) },
    );
    ship.strike(hulk, { x: 0, y: 40, z: side * half * 0.5 }, size);
    ship.throwPieces(0.7);
    ship.scatter(9 * size, 3.4 * size, 1.4 * size, 0.9);
    ship.ignite(hulk, ship.deckAt(hulk, 0.3), 0.8, 0.2, 9);
    ship.ignite(hulk, ship.deckAt(hulk, 0.7), 0.7, 0.9, 8);
    ship.after(1.6, () => ship.slideOff(hulk, 3 * size, 1.6 * size));
    ship.after(2.6, () => ship.slideOff(hulk, 2 * size, size));
    goDownBy(ship, hulk, down * random.range(0.8, 1.2), holds);
    ship.surface(4 * size, size, 5, 11);
    ship.leakOil(0.6 * size, 6);
    ship.burnOil(1, 0.8);
};
/** A small fast boat: its nose digs in and it goes over, or the explosion throws it out of the water. */
export const somersault: Fate = (ship) => {
    const { yard: { tools: { ctx } }, size } = ship;
    const { random } = ctx;
    const side = random.pick([-1, 1]);
    const isThrown = random.chance(0.55);
    const holds = random.range(3, 4.2);
    const hulk = ship.addHulk(
        { delay: 0, fill: 1.3, pitch: random.spread(0.3), roll: side, capsizes: true, settle: 6, holds, dive: 50 }, { heat: 0.7, soot: 0.4, turnSpeed: side * 0.8 },
        isThrown ? { heave: 36, heaveSpeed: random.range(330, 460) * PACE, pitchSpeed: random.range(-2.2, 2.2) * PACE, rollSpeed: side * random.range(2, 3.4) * PACE }
            : { pitchSpeed: -1.3, rollSpeed: side * 1.7, heaveSpeed: 60 },
    );
    ship.strike(hulk, { x: 0, y: 30, z: 0 }, size);
    ship.throwPieces(0.8);
    ship.scatter(7 * size, 0.8 * size, size, 1);
    ship.ignite(hulk, ship.deckAt(hulk, 0.35), 0.7, 0, 7);
    goDownBy(ship, hulk, random.pick([-1, 1]) * random.range(0.7, 1.1), holds);
    ship.leakOil(0.5 * size, 5);
    ship.burnOil(1, 0.6);
};
/** The arms of a squid pull it down in one go. What was below deck comes up later. */
export const dragUnder: Fate = (ship) => {
    const { yard: { tools: { ctx }, fx }, death: { x, z }, level, size, pace } = ship;
    const { random } = ctx;
    const down = random.pick([-1, 1]);
    const holds = 1.7 / pace;
    const hulk = ship.addHulk(
        { delay: 0, fill: 1.2, pitch: down * random.range(0.25, 0.4), roll: random.pick([-1, 1]) * random.range(0.45, 0.7), settle: 24, holds, dive: 74 }, {},
        { heaveSpeed: -30 },
    );
    ctx.signals.founder.emit({ x: ship.death.x, z: ship.death.z, hull: hulk.place, seconds: holds });
    for (const seconds of [0.5, 1.1, 1.7]) {
        ship.after(seconds, () => ship.slideOff(hulk, size, 0.7 * size));
    }
    goDownBy(ship, hulk, down * random.range(0.8, 1.1), holds);
    ship.after(holds, () => fx.startBoil(x, level, z, size, 14));
    ship.surface(7 * size, 2.4 * size, holds + 1.5, holds + 9);
    ship.leakOil(0.6 * size, 8);
};
/** An aircraft: it skids over the water and breaks behind the wings, and the tail stands out of it for a moment. An airship takes longer. */
export const ditch: Fate = (ship) => {
    const { yard: { tools: { ctx } }, shape: { rear }, death: { vx = 0, vz = 0 }, size, length } = ship;
    const { random } = ctx;
    const x = rear + length * random.range(0.34, 0.46);
    const large = Math.max(1, length / 300);
    const holds = random.range(2, 3) * large;
    const nose = ship.addHulk({ delay: 0, fill: 1.2 * large, pitch: random.range(-1, -0.6), roll: random.spread(0.6), settle: 8, holds: holds * 0.7, dive: 46 },
        { cut: { x, side: 1 }, heat: 1, soot: 0.6, vx: vx * 0.5, vz: vz * 0.5, turnSpeed: random.spread(1 / large) });
    const tail = ship.addHulk({ delay: 0.2, fill: 1.4 * large, pitch: random.range(-1.3, -0.8), roll: random.spread(0.8), settle: 6, holds: holds * 1.6, dive: 36 },
        { cut: { x, side: -1 }, heat: 1, soot: 0.6, vx: vx * 0.3, vz: vz * 0.3, turnSpeed: random.spread(1.4 / large) });
    ship.strike(nose, { x: 0, y: 20, z: 0 }, size);
    ship.throwPieces(0.8);
    ship.scatter(2 * size, 0.6, 0.6, 0.8);
    ship.ignite(tail, { x: rear + length * 0.3, y: 12, z: 0 }, 0.7, 0, 3 + holds);
    if (large > 1) {
        ship.ignite(nose, ship.deckAt(nose, 0.3), 1, 0.3, holds);
        ship.ignite(nose, ship.deckAt(nose, 0.7), 0.8, 1.2, holds);
        ship.after(1.7, () => ship.explode(nose, ship.deckAt(nose, 0.5), 0.6));
    }
    ship.leakOil(0.5 * size, 4);
    ship.burnOil(2.4 * size, 0.7, 0, 1);
};
/** One end pulls the rest down after it. */
function goDownBy(ship: SinkingShip, hulk: ReturnType<SinkingShip["addHulk"]>, pitch: number, holds: number): void {
    ship.after(Math.max(0, holds - 0.5), () => {
        hulk.motion.course.pitch = pitch;
    });
}
