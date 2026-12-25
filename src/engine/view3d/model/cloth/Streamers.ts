import * as THREE from 'three';
import { airField, type Flow } from '@/engine/vfx/air/AirField';
import { GRAVITY } from '../../things/proportions';
import type { Figure } from '../Figure';
import type { Airy } from './findLoose';
import { packTwo, packWaves } from './looseShader';
import type { Stand } from './posts';
const TURN = Math.PI * 2;
/** An aerial that stands straight, see `packTwo`. */
const STRAIGHT = packTwo(0.5, 0.5);
/** World units per second at which a flag hangs down as far as it flies out: 4.5 m/s. Radians by which it hangs when the air is still: it lies against its pole. */
const HALF_WIND = 230;
const HANGING = 1.4;
/** How fast a flag takes up a new wind (radians per second², per speed), and how fast it falls. Both swing over a little. */
const VANE = 1 / 62;
const MOST_VANE = 21;
const FALLING = 5.2;
const LOOSE = 0.42;
/** World units per second at which its waves are nearly as high as they get, and seconds until they are. */
const LIVELY = 520;
const LIVELY_SECONDS = 0.16;
/** Waves per second at most, more would flicker, and at least: air is never quite still. */
const WAVES = [0.22, 5] as const;
/** The waves meet their beginning again after so many of the slowest ones. */
const ROUND = TURN * 20;
/** Swings of an aerial per second and how long it goes on swinging, and how far a storm bends it, as a share of its length. */
const WHIP = TURN * 2.1;
const WHIP_DAMPING = 0.075;
const STORM = 1650;
const BENT = 0.24;
/** A cable swings like a pendulum as long as its sag. This wind lifts it by an eighth of a turn. */
const CABLE_DAMPING = 0.07;
const CABLE_WIND = 1050;
const MOST_LEAN = 0.85;
/**
 * The front of an explosion is a wall of pressure: it hits a plate on a post, or something thin, so much harder than wind of its speed
 * would, up to so many storms at once. In life a shell that goes off seven metres away bends a street sign for good.
 */
const FRONT = { post: 25, other: 8 } as const;
const MOST_STORMS = 30;
/** Steel bends for good only from more than the strongest gusts of a gale on. */
const BENDING_STORMS = 1.7;
/** So many storms at once begin to tear a flag, and so many leave a rag of it. */
const TEARING = [1.6, 7] as const;
/** Seconds that nobody looks, after which there is a new flag, and the sign stands straight again. */
const MENDED = 150;
/** How much the air shakes what stands in it: an aerial, and something with a plate or a lamp on top. */
const SHEDDING = [0.3, 0.18] as const;
/** World units per second below which no aerial, cable or post is seen to move, and radians (per second) from which on they still do. */
const QUIET = { mast: 300, cable: 150, post: 420 } as const;
const STILL = 0.0008;
const STILL_PACE = 0.006;
/** What sleeps listens for the wind only every so many pictures. */
const NAP = 8;
/** World units that something has to move to count as moving. */
const MOVED = 0.05;
/** How strongly the jerks of a machine shake its aerial, 1 = as a weight on its tip would do it, and the hardest one in world units per second². */
const JERK = 1.5;
const MOST_JERK = 5200;
/** Share per second in which its speed follows from picture to picture, and world units that it cannot have come in one of them. */
const STEADY = 15;
const JUMP = 160;
/** Longest step in seconds: nothing is worked out for a picture that took longer. */
const LONGEST = 0.1;
/** How the loose things of one figure are right now. */
interface Stream {
    /** Radians: where its flags point, and how far they hang down. */
    yaw: number;
    yawSpeed: number;
    droop: number;
    droopSpeed: number;
    phase: number;
    force: number;
    leanX: number;
    leanZ: number;
    leanSpeedX: number;
    leanSpeedZ: number;
    /** What stays of it in a post that was bent too far. */
    bentX: number;
    bentZ: number;
    /** 0 = its flags are whole, 1 = rags. */
    torn: number;
    isAsleep: boolean;
    x: number;
    y: number;
    z: number;
    speedX: number;
    speedZ: number;
    time: number;
}
/**
 * Flags, aerials, cables, awnings and garden plants of buildings, ships and vehicles in the moving air, whatever moves it: gusts, rotors,
 * explosions, a tornado, or the way of the machine itself. They have weight, so they come round late, swing over and fall when it
 * is over. Only figures in the picture are worked out, all their flags feel the same air.
 */
export class Streamers {
    /** Weak devices see flags wave, everything else stands still. */
    isSimple = false;
    private readonly streams = new WeakMap<Figure, Stream>();
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private readonly at = new THREE.Vector3();
    private time = 0;
    private frame = 0;
    /** @param time Seconds, they begin again from 0 now and then */
    begin(time: number, isSimple = false): void {
        this.time = time;
        this.frame++;
        this.isSimple = isSimple;
    }
    update(figure: Figure, airy: Airy): void {
        const { flow, at, time } = this, { place, scale, sway } = figure;
        if (sway && sway.w > 0) {
            return;
        }
        if (this.isSimple && !airy.flag) {
            sway ?? (figure.sway = new THREE.Vector4(0, 0, STRAIGHT, -1));
            return;
        }
        at.set(airy.at[0], airy.at[1], airy.at[2]).multiplyScalar(scale).applyQuaternion(figure.turn).add(place);
        let stream = this.streams.get(figure);
        if (stream?.isAsleep && (this.frame + figure.id) % NAP && time - stream.time < 1 && Math.abs(at.x - stream.x) + Math.abs(at.z - stream.z) < MOVED && airField.isCalm(at.x, at.z)) {
            stream.time = time;
            return;
        }
        const isNew = !stream || time - stream.time > 1 || Math.abs(at.x - stream.x) > JUMP || Math.abs(at.z - stream.z) > JUMP;
        if (!stream) {
            this.streams.set(figure, (stream = {
                yaw: 0, yawSpeed: 0, droop: HANGING, droopSpeed: 0, phase: figure.id * 1.7, force: 0, leanX: 0, leanZ: 0, leanSpeedX: 0, leanSpeedZ: 0, bentX: 0, bentZ: 0, torn: 0, isAsleep: false,
                x: at.x, y: at.y, z: at.z, speedX: 0, speedZ: 0, time,
            }));
        }
        const before = stream.time, dt = isNew ? 0 : Math.min(LONGEST, Math.max(0, time - before));
        stream.time = time;
        airField.at(at.x, at.y, at.z, flow);
        let jerkX = 0, jerkZ = 0;
        if (isNew) {
            stream.speedX = stream.speedZ = 0;
        }
        else if (dt > 0) {
            const share = 1 - Math.exp(-dt * STEADY), wayX = ((at.x - stream.x) / dt - stream.speedX) * share, wayZ = ((at.z - stream.z) / dt - stream.speedZ) * share;
            stream.speedX += wayX;
            stream.speedZ += wayZ;
            jerkX = wayX / dt;
            jerkZ = wayZ / dt;
        }
        stream.x = at.x;
        stream.y = at.y;
        stream.z = at.z;
        const x = flow.x - stream.speedX, z = flow.z - stream.speedZ, speed = Math.sqrt(x * x + z * z);
        const front = airField.isShaken ? 1 + (airy.stand ? FRONT.post : FRONT.other) * airField.shockAt(at.x, at.y, at.z) : 1;
        if (time - before > MENDED) {
            stream.bentX = stream.bentZ = stream.torn = 0;
        }
        if (isNew) {
            // Somebody has just looked here: it has been like this for a while.
            stream.yaw = Math.atan2(z, x);
            stream.droop = findDroop(speed);
            stream.force = findForce(speed);
            stream.yawSpeed = stream.droopSpeed = stream.leanSpeedX = stream.leanSpeedZ = 0;
            stream.leanX = stream.bentX;
            stream.leanZ = stream.bentZ;
        }
        else if (dt > 0) {
            if (airy.flag && front > 1) {
                stream.torn = Math.max(stream.torn, Math.min(1, ((speed / STORM) ** 2 * front - TEARING[0]) / (TEARING[1] - TEARING[0])));
            }
            for (let left = dt; left > 1e-5; left -= 1 / 60) {
                fly(stream, x, z, speed, airy, Math.min(left, 1 / 60));
                swing(stream, x, z, speed, front, jerkX, jerkZ, airy, scale, Math.min(left, 1 / 60));
            }
        }
        stream.isAsleep = !airy.flag && speed < (airy.stand ? QUIET.post : airy.mast ? QUIET.mast : QUIET.cable) && Math.abs(stream.leanX - stream.bentX) + Math.abs(stream.leanZ - stream.bentZ) < (airy.stand ? STILL * 3 : airy.mast ? STILL * 6 : STILL * 25)
            && Math.abs(stream.leanSpeedX) + Math.abs(stream.leanSpeedZ) < STILL_PACE * 6;
        const yaw = stream.yaw / TURN;
        (figure.sway ??= new THREE.Vector4()).set(
            packTwo(yaw - Math.floor(yaw), Math.min(1, Math.max(0, stream.droop / (Math.PI / 2)))), packWaves(stream.phase, stream.torn),
            packTwo(stream.leanX * 0.5 + 0.5, stream.leanZ * 0.5 + 0.5), -1 - stream.force,
        );
    }
}
/** Radians below the horizontal at which its weight and the pull of the wind along it are even. */
function findDroop(speed: number): number {
    return HANGING * (1 - (2 / Math.PI) * Math.atan((speed / HALF_WIND) ** 2));
}
const findForce = (speed: number): number => speed * speed / (speed * speed + LIVELY * LIVELY);
function fly(stream: Stream, x: number, z: number, speed: number, { flag }: Airy, dt: number): void {
    // The stronger the wind the faster it turns a flag, like a vane. Calm air leaves it as it hangs.
    const vane = Math.min(MOST_VANE, speed * VANE), turn = Math.atan2(z, x) - stream.yaw + 0.16 * Math.sin(stream.phase * 0.35), aside = turn - Math.round(turn / TURN) * TURN;
    stream.yawSpeed += (vane * vane * Math.sin(aside) - (2 * LOOSE * vane + 0.7) * stream.yawSpeed) * dt;
    stream.yaw += stream.yawSpeed * dt;
    const pull = Math.max(FALLING, Math.min(MOST_VANE, vane * 1.3));
    stream.droopSpeed += (pull * pull * (findDroop(speed) + 0.05 * Math.sin(stream.phase * 0.55) - stream.droop) - 2 * LOOSE * pull * stream.droopSpeed) * dt;
    stream.droop += stream.droopSpeed * dt;
    stream.force += (findForce(speed) - stream.force) * (1 - Math.exp(-dt / LIVELY_SECONDS));
    // As long as its waves are, so fast does the wind send them out: a short flag flutters faster.
    stream.phase = (stream.phase + TURN * dt * Math.min(WAVES[1], WAVES[0] + (0.85 * speed) / Math.max(90, flag))) % ROUND;
}
function swing(stream: Stream, x: number, z: number, speed: number, front: number, jerkX: number, jerkZ: number, { mast, cable, stand }: Airy, scale: number, dt: number): void {
    if (!mast && !cable) {
        return;
    }
    const long = Math.max(8, (mast || cable) * scale), pace = stand ? TURN * stand.pace : mast ? WHIP : Math.sqrt((1.2 * GRAVITY) / long);
    const damping = stand ? stand.damping : mast ? WHIP_DAMPING : CABLE_DAMPING, storms = (speed / STORM) ** 2 * front;
    // Behind something thin the air breaks off on one side after the other, and shakes it across the wind.
    const shaken = SHEDDING[stand ? 1 : 0], gust = 1 + shaken * Math.sin(stream.phase * 0.7), across = 0.55 * shaken * Math.sin(stream.phase * 1.9);
    const bend = (stand ? stand.bend * Math.min(MOST_STORMS, storms) : mast ? BENT * Math.min(6, storms) : Math.min(1, (speed / CABLE_WIND) ** 2 * front)) / Math.max(1, speed);
    const jerk = stand ? 0 : Math.min(1, MOST_JERK / (Math.hypot(jerkX, jerkZ) + 1)) * JERK / long, hold = 2 * damping * pace;
    const pushX = stand?.across === 2 ? 0 : (x * gust - z * across) * bend * pace * pace - jerkX * jerk, pushZ = stand?.across === 1 ? 0 : (z * gust + x * across) * bend * pace * pace - jerkZ * jerk;
    stream.leanSpeedX += (pushX - pace * pace * (stream.leanX - stream.bentX) - hold * stream.leanSpeedX) * dt;
    stream.leanSpeedZ += (pushZ - pace * pace * (stream.leanZ - stream.bentZ) - hold * stream.leanSpeedZ) * dt;
    stream.leanX += stream.leanSpeedX * dt;
    stream.leanZ += stream.leanSpeedZ * dt;
    stand && storms > (stand.gives ?? BENDING_STORMS) && yieldTo(stream, stand);
    const lean = Math.hypot(stream.leanX, stream.leanZ), most = stand ? stand.most + stand.yields : MOST_LEAN;
    if (lean > most) {
        stream.leanX *= most / lean;
        stream.leanZ *= most / lean;
        stream.leanSpeedX *= 0.6;
        stream.leanSpeedZ *= 0.6;
    }
}
/** Steel springs back only up to a point. What goes beyond it stays: the sign stands crooked from now on. */
function yieldTo(stream: Stream, { yields, most }: Stand): void {
    const offX = stream.leanX - stream.bentX, offZ = stream.leanZ - stream.bentZ, off = Math.hypot(offX, offZ);
    if (off > yields) {
        stream.bentX += offX * (1 - yields / off);
        stream.bentZ += offZ * (1 - yields / off);
        const bent = Math.hypot(stream.bentX, stream.bentZ);
        if (bent > most) {
            stream.bentX *= most / bent;
            stream.bentZ *= most / bent;
        }
        stream.leanSpeedX *= 0.7;
        stream.leanSpeedZ *= 0.7;
    }
}
