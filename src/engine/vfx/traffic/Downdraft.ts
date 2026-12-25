import { dust } from "../air/dust/Dust";
import { viewFrame } from "../core/ViewFrame";
import { snowLand } from "../snow/SnowLand";
import { getGroundForce } from "../terrain/paint/LandAir";
import type { Footing } from "./Footing";
import type { Mover } from "./Mover";
import { Matter } from "./splash/Landings";
import type { Aim } from "./splash/SplashKit";
import { Puff, type TrafficKit } from "./TrafficKit";
import { Drive } from "./UnitProfile";
import type { Wake } from "./Wake";
const SKIRT_SECONDS = 0.05;
/** Places at the edge of the skirt where air escapes at once. */
const GAPS = 3;
/** Force of the water that a hovercraft blows away, on the spot and at full speed. */
const BLOWN = [0.4, 0.65] as const;
/** Share of its full speed below which dust and mist get away from its bow. */
const CREEPING = 0.15;
/** World units by which its cushion pushes the water of a pool down. */
const PRESSED = 0.5;
const ROTOR_SECONDS = 0.045;
const RING_SECONDS = 0.22;
/** Height in world units from which a rotor no longer reaches the ground. */
const ROTOR_REACH = 800;
/** Radius of the rotor compared with the length of the body. */
const ROTOR_RADIUS = 0.8;
/** How hard the engines of a plane blow down compared with a rotor. Most of their air goes to the back. */
const PLANE_POWER = 0.5;
/** A rotor lies level, more or less: its axis points up by this share. */
const LEVEL = 0.7;
/** So far to the back lies the ground that is hidden by something one unit above the ground. */
const LIFT = 1.22;
/** From this looseness on, 0..1, snow flies as powder, before that the wash only throws wet flakes. */
const LOOSE = 0.2;
/** Everything that stands on air: hovercraft, helicopters, and the gust of a take-off or landing. */
export class Downdraft {
    private aim: Aim = { outX: 0, outZ: 0, alongX: 0, alongZ: 0 };
    constructor(private kit: TrafficKit, private wake: Wake) { }
    /**
     * Air escapes below the skirt all around, more of it in motion. On water it becomes spray and a flat wake.
     * The match lets hovercraft float so high that in the classic view what they stir up would be seen far below them:
     * there it starts where the edge of the hull is on the screen.
     */
    skirt(mover: Mover): void {
        const lift = viewFrame.isSolid ? 0 : this.kit.footing.heightOf(mover.x, mover.y, mover.z) * LIFT;
        mover.shift(-lift, -lift);
        this.blow(mover);
        if (this.kit.footing.isWater(mover.x, mover.z, mover.y)) {
            this.wake.update(mover, 0.6, 0.95);
        }
        mover.shift(lift, lift);
    }
    private blow(mover: Mover): void {
        const { kit } = this;
        const { clock, unit: { profile } } = mover;
        const fast = Math.min(1, mover.speed / 450);
        for (let mark = clock.first(SKIRT_SECONDS); mark <= clock.last(SKIRT_SECONDS); mark++) {
            for (let gap = 0; gap < GAPS; gap++) {
                this.escape(mover, fast);
            }
            const { puddle } = kit.footing.read(mover.x, mover.y, mover.z);
            if (puddle) {
                kit.ctx.terrain.wade(mover.x, mover.z, profile.side * 0.7, PRESSED);
            }
        }
    }
    /** Air at one place of the skirt. */
    private escape(mover: Mover, fast: number): void {
        const { kit, aim } = this;
        const { random, particles } = kit.ctx;
        const { dirX, dirZ, unit: { profile: { front, rear, side } } } = mover;
        const isEnd = random.chance((2 * side) / (2 * side + front + rear));
        const along = isEnd ? (random.chance(0.5) ? front : -rear) : random.range(-rear, front);
        const across = isEnd ? random.spread(side) : random.sign() * side;
        // Straight away from the hull, and a little to the corners.
        const outAlong = isEnd ? Math.sign(along) : (0.4 * along) / front;
        const outAcross = isEnd ? (0.4 * across) / side : Math.sign(across);
        aim.outX = dirX * outAlong - dirZ * outAcross;
        aim.outZ = dirZ * outAlong + dirX * outAcross;
        const x = mover.x + (dirX * along - dirZ * across) * 0.95;
        const z = mover.z + (dirZ * along + dirX * across) * 0.95;
        const footing = kit.footing.read(x, mover.y, z);
        const speed = random.range(90, 170);
        const film = footing.flooded ? 1 : footing.snow ? 0 : Math.max(footing.wet * 0.6, footing.mud);
        // It would run over what rises in front of it and have it on its deck.
        const isAhead = isEnd && along > 0 && fast > CREEPING;
        if (film > 0.3 && kit.amount(film * (0.25 + 0.6 * fast))) {
            if (footing.flooded || footing.muddy) {
                this.whip(mover, footing, x, z, speed, fast, !isAhead);
            }
            else {
                particles.spawn(kit.mist, x, footing.y + 2, z, aim.outX * speed, 0, aim.outZ * speed);
            }
        }
        else if (!isAhead && !isLifted(footing) && kit.amount(footing.dust * (0.3 + 0.7 * fast))) {
            kit.puff(footing, fast > 0.5 ? Puff.Big : Puff.Usual, x, z, aim.outX * speed, aim.outZ * speed, 25);
        }
    }
    /** Water that the air tears off: low sheets, foam and mist. */
    private whip({ vx, vz }: Mover, footing: Footing, x: number, z: number, speed: number, fast: number, hasMist: boolean): void {
        const { kit, aim } = this;
        const { random, particles } = kit.ctx;
        aim.alongX = vx * 0.3;
        aim.alongZ = vz * 0.3;
        kit.splash.fling(Matter.Water, 1, x, footing.y, z, aim, BLOWN[0] + (BLOWN[1] - BLOWN[0]) * fast * random.next(), footing.waterRow);
        kit.float(footing.water && random.chance(0.4) ? kit.foam : kit.spray, footing, x, z, aim.outX * speed, aim.outZ * speed);
        // The mist of the classic view adds light, a lot of it would glow.
        if (hasMist && (viewFrame.isSolid || random.chance(1 / GAPS))) {
            // The finer the drops are, the less can be seen of the dirt in them.
            const row = footing.water ? footing.tones.water : footing.tones.slush;
            particles.spawn(kit.splash.haze, x, footing.y + 6, z, aim.outX * speed * 0.7 + aim.alongX, 40, aim.outZ * speed * 0.7 + aim.alongZ, 1, row);
        }
    }
    /** Wind of a rotor. It hits the ground, spreads and carries along what is loose. */
    rotor(mover: Mover): void {
        const { kit } = this;
        const { ground, random } = kit.ctx;
        const height = Math.min(kit.footing.heightOf(mover.x, mover.y, mover.z), mover.y - ground.roofY(mover.x, mover.z));
        if (height > ROTOR_REACH || !mover.moving && height < 1) {
            return;
        }
        const { clock, unit: { profile } } = mover;
        // A fast one leaves its own wind behind.
        const haste = 1 - 0.6 * Math.min(1, mover.speed / 1000), isRotor = profile.drive === Drive.Rotor;
        const radius = isRotor && this.findBlades(mover) || profile.front * ROTOR_RADIUS;
        const strength = haste * (viewFrame.isSolid ? getGroundForce(height, radius) * (isRotor ? 1 : PLANE_POWER) : (1 - Math.max(0, height) / ROTOR_REACH) ** 1.5);
        for (let mark = clock.first(ROTOR_SECONDS); mark <= clock.last(ROTOR_SECONDS); mark++) {
            const angle = random.next() * Math.PI * 2;
            this.gust(mover.x, mover.y, mover.z, angle, radius * random.range(0.6, 1.1), 260 + 160 * strength, 1.6 * strength, Puff.Big);
        }
        for (let mark = clock.first(RING_SECONDS); mark <= clock.last(RING_SECONDS); mark++) {
            const footing = kit.footing.read(mover.x, mover.y - height, mover.z);
            if (footing.water && strength > 0.08 && !viewFrame.isSolid) {
                kit.float(kit.wash, footing, mover.x + random.spread(20), mover.z + random.spread(20));
            }
        }
    }
    /** Length of the longest blade that holds its model up, in world units. 0 without a model or without a rotor. */
    private findBlades({ unit: { thing } }: Mover): number {
        const figure = thing && this.kit.ctx.models.find(thing);
        let longest = 0;
        for (const anim of Object.values(figure?.model.def.anims ?? {})) {
            if (anim.kind === "spin" && anim.blades && Math.abs(anim.axis[1]) > LEVEL) {
                longest = Math.max(longest, anim.blades.radius * figure!.scale);
            }
        }
        return longest;
    }
    /** Something heavy leaves the ground or comes down on it. */
    burst(x: number, y: number, z: number, radius: number, strength: number): void {
        const { random } = this.kit.ctx;
        const count = 14;
        const size = strength < 0.6 ? Puff.Usual : Puff.Big;
        for (let i = 0; i < count; i++) {
            this.gust(x, y, z, ((i + random.next()) / count) * Math.PI * 2, radius * 0.8, 200 + 160 * strength, 1.3 * strength, size);
        }
        const footing = this.kit.footing.read(x, y, z);
        if (footing.flooded) {
            this.kit.float(this.kit.bigRing, footing, x, z);
        }
    }
    /** Air that runs outwards over the ground in one direction. */
    private gust(x: number, y: number, z: number, angle: number, radius: number, speed: number, amount: number, size: Puff): void {
        const { kit } = this;
        const outX = Math.cos(angle);
        const outZ = Math.sin(angle);
        x += outX * radius;
        z += outZ * radius;
        if (kit.ctx.ground.hasRoof(x, z)) {
            return;
        }
        const footing = kit.footing.read(x, y, z);
        if (footing.flooded) {
            // What flies up from open water in the 3D view comes from `SeaSpray`.
            if (!(footing.water && viewFrame.isSolid) && kit.amount(amount)) {
                kit.float(kit.spray, footing, x, z, outX * speed, outZ * speed);
            }
            return;
        }
        for (let i = isLifted(footing) ? 0 : kit.amount(amount * footing.dust); i > 0; i--) {
            kit.puff(footing, size, x, z, outX * speed, outZ * speed, 20);
        }
        if ((footing.muddy || footing.wet > 0.4) && !footing.snow) {
            kit.drops(kit.amount(amount * 0.5), footing, x, z, outX * speed * 0.7, outZ * speed * 0.7, 80);
        }
        if (footing.muddy && viewFrame.isSolid) {
            // Mud spatters low and sticks where it lands.
            kit.clods(kit.amount(amount * footing.mud * 0.4), footing, x, z, outX * speed * 0.8, outZ * speed * 0.8, 95);
        }
    }
}
/** In the 3D view the air of the battlefield lifts dust and loose snow by itself, see `DustLifter` and `SnowSweeper`. */
function isLifted(footing: Footing): boolean {
    return dust.isShown && (!footing.snow || snowLand.powder > LOOSE);
}
