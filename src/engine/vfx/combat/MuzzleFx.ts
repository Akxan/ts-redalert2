import { blowBack, blowMuzzle } from "../air/guns";
import { PIXEL_RISE } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { Budget } from "./Budget";
import type { CombatTypes } from "./CombatTypes";
import { isHard, type GroundMatter } from "./GroundMatter";
import type { ReloadFx } from "./ReloadFx";
import type { Shot } from "./Shot";
import type { Timeline } from "./Timeline";
import { getFlashDirection, type FlashName } from "./sprites/muzzleSprites";
import { WeaponClass } from "./weaponClass";
interface GunLook {
    flash: FlashName;
    /** Bullets that leave the barrel per shot of the match. */
    rounds: number;
    /** Seconds between them. */
    interval: number;
    /** Every how many bullets one leaves a bright line. */
    tracer: number;
    /** World units that the flash lights up. */
    light: number;
    /** Puffs of smoke. */
    smoke: number;
    /** How hard the gas hits the ground, 0 to 1. */
    pressure: number;
}
const LOOKS: Partial<Record<WeaponClass, GunLook>> = {
    [WeaponClass.Rifle]: { flash: "rifle", rounds: 3, interval: 0.075, tracer: 3, light: 95, smoke: 1, pressure: 0 },
    [WeaponClass.MachineGun]: { flash: "auto", rounds: 5, interval: 0.06, tracer: 2, light: 120, smoke: 2, pressure: 0 },
    [WeaponClass.Sniper]: { flash: "needle", rounds: 1, interval: 0, tracer: 1, light: 130, smoke: 3, pressure: 0 },
    [WeaponClass.Flak]: { flash: "flak", rounds: 1, interval: 0, tracer: 1, light: 150, smoke: 4, pressure: 0.15 },
    [WeaponClass.TankGun]: { flash: "cannon", rounds: 1, interval: 0, tracer: 1, light: 250, smoke: 8, pressure: 0.6 },
    [WeaponClass.NavalGun]: { flash: "howitzer", rounds: 1, interval: 0, tracer: 1, light: 320, smoke: 12, pressure: 0.8 },
    [WeaponClass.Artillery]: { flash: "howitzer", rounds: 1, interval: 0, tracer: 1, light: 340, smoke: 13, pressure: 1 },
};
const TRACER_SPEED = 9000;
const MAX_TRACER_SECONDS = 0.14;
/** Seconds until a bullet arrives. */
export function getTracerSeconds(distance: number): number {
    return Math.min(MAX_TRACER_SECONDS, distance / TRACER_SPEED);
}
/** Everything that comes out of a barrel or launcher. */
export class MuzzleFx {
    constructor(private ctx: VfxContext, private types: CombatTypes, private timeline: Timeline, private lights: Budget,
        private reload: ReloadFx, private matter: GroundMatter) { }
    fire(shot: Shot): void {
        if (shot.weapon === WeaponClass.Rocket) {
            this.launch(shot);
        }
        else if (shot.weapon === WeaponClass.Flame) {
            this.spray(shot);
        }
        else if (shot.weapon === WeaponClass.Torpedo) {
            this.ctx.kit.splash(shot.x, this.ctx.ground.groundY(shot.x, shot.z), shot.z, 2);
        }
        const look = LOOKS[shot.weapon];
        if (!look) {
            return;
        }
        this.lightUp(shot, look.light);
        const first = this.ctx.random.int(0, look.tracer - 1);
        for (let round = 0; round < look.rounds; round++) {
            this.timeline.after(round * look.interval, () => {
                if (round && !(shot.locate?.(shot) ?? true)) {
                    return;
                }
                this.flash(shot, look.flash);
                if ((round + first) % look.tracer === 0) {
                    this.trace(shot);
                }
                if (look.rounds > 1) {
                    this.reload.ejectBrass(shot);
                }
            });
        }
        this.smoke(shot, look);
        this.pressGround(shot, look.pressure);
        blowMuzzle(this.ctx.air, shot, look.pressure);
    }
    /** Bright line of a bullet that the match does not show. */
    trace(shot: Shot): void {
        const { random, particles } = this.ctx;
        const { target } = shot;
        if (!target) {
            return;
        }
        const from = 50;
        const dx = target.x + random.spread(26) - shot.x;
        const dy = target.y + random.spread(20) - shot.y;
        const dz = target.z + random.spread(26) - shot.z;
        const distance = Math.hypot(dx, dy, dz);
        if (distance < from * 2.5) {
            return;
        }
        const sniper = shot.weapon === WeaponClass.Sniper;
        const speed = distance / getTracerSeconds(distance) * (sniper ? 2.5 : 1);
        const pace = speed / distance;
        const start = from / distance;
        particles.spawn(this.types.tracer, shot.x + dx * start, shot.y + dy * start, shot.z + dz * start,
            dx * pace, dy * pace, dz * pace, 1, -1, (distance - from) / speed);
        if (sniper) {
            // The bullet leaves a thin line of vapour behind.
            const puffs = Math.min(48, Math.floor(distance / 34));
            for (let i = 1; i < puffs; i++) {
                const at = i / puffs;
                particles.spawn(this.types.thread, shot.x + dx * at, shot.y + dy * at, shot.z + dz * at,
                    random.spread(8), random.spread(8), random.spread(8), 1, -1, 1.2 + at);
            }
        }
    }
    private flash(shot: Shot, name: FlashName): void {
        const { reach } = this.types.sprites.flash[name], { particles } = this.ctx;
        const x = shot.x + shot.dx * reach, y = shot.y + shot.dy * reach, z = shot.z + shot.dz * reach;
        if (viewFrame.isSolid) {
            // It stays where it is, but that way it knows where the barrel points.
            particles.spawn(this.types.jet[name], x, y, z, shot.dx, shot.dy, shot.dz);
            return;
        }
        // A barrel that points up looks like one that points away from the viewer.
        const right = shot.dx - shot.dz;
        const down = (shot.dx + shot.dz) / 2 - (shot.dy * 256) / 30 / PIXEL_RISE;
        const type = this.types.flash[name][getFlashDirection(down + right / 2, down - right / 2)];
        particles.spawn(type, x, y, z);
    }
    private lightUp(shot: Shot, radius: number): void {
        const { ground, kit } = this.ctx;
        const seconds = radius > 200 ? 0.2 : 0.13;
        if (this.lights.take(seconds)) {
            const x = shot.x + shot.dx * radius * 0.4;
            const z = shot.z + shot.dz * radius * 0.4;
            kit.flash(x, ground.floorY(x, z, shot.y), z, radius, "gold", seconds, radius > 200 ? 1 : 0.6);
        }
    }
    /** A cone along the barrel: what flies far spreads wide. */
    private smoke(shot: Shot, look: GunLook): void {
        const { ctx, types } = this;
        const { random, particles } = ctx;
        const heavy = look.smoke > 5;
        const speed = heavy ? 900 + look.light * 5 : 420;
        const wide = heavy ? 150 : 36;
        const count = ctx.amount(look.smoke);
        for (let i = 0; i < count; i++) {
            const far = (i + random.next()) / count;
            const forward = speed * (0.12 + far * 0.88);
            const spread = wide * (0.3 + far);
            particles.spawn(heavy && i % 2 ? types.cannonSmoke : types.gunSmoke, shot.x + shot.dx * 20, shot.y, shot.z + shot.dz * 20,
                shot.dx * forward + random.spread(spread), shot.dy * forward + random.range(-0.1, 0.6) * spread, shot.dz * forward + random.spread(spread));
        }
        // Gas from the holes at the sides of a muzzle brake.
        for (let i = heavy ? ctx.amount(4) : 0; i > 0; i--) {
            const side = random.range(350, 800) * (i % 2 ? 1 : -1);
            particles.spawn(types.gunSmoke, shot.x, shot.y, shot.z, -shot.dz * side - shot.dx * 120, random.range(0, 40), shot.dx * side - shot.dz * 120);
        }
    }
    /** A big gun whips up dust, snow or water below its muzzle. */
    private pressGround(shot: Shot, pressure: number): void {
        const { ctx, types, matter } = this;
        const { random, ground, kit, particles } = ctx;
        const x = shot.x + shot.dx * 50;
        const z = shot.z + shot.dz * 50;
        const floor = ground.floorY(x, z, shot.y);
        const height = shot.y - floor;
        if (!pressure || height > 220 || height < -20) {
            return;
        }
        if (matter.isFlooded(x, z, shot.y)) {
            const level = matter.getWaterY(x, z, shot.y), row = kit.waterRow(x, z);
            kit.burst(kit.droplet, ctx.amount(10 * pressure), x, level + 4, z, 260, 240, 1, row);
            particles.spawn(kit.wideRipple, x, level, z, 0, 0, 0, 1, row);
            return;
        }
        const surface = ground.surfaceAt(x, z, shot.y);
        const share = matter.getDustShare(x, z, surface) * (isHard(surface) ? 0.4 : 1);
        const count = ctx.amount(17 * pressure * share);
        const row = matter.getDustRow(x, z, surface);
        for (let i = 0; i < count; i++) {
            const angle = random.next() * Math.PI * 2;
            const speed = random.range(140, 900) * (0.6 + pressure * 0.4);
            particles.spawn(types.lowDust, x + Math.cos(angle) * 30, floor + 5, z + Math.sin(angle) * 30,
                Math.cos(angle) * speed + shot.dx * 200, random.range(5, 40), Math.sin(angle) * speed + shot.dz * 200, 1, row);
        }
    }
    /** Fire comes out of both ends of the tube. */
    private launch(shot: Shot): void {
        const { ctx, types } = this;
        const { random, particles } = ctx;
        const back = shot.byHand ? 40 : 90;
        const rear: Shot = { ...shot, x: shot.x - shot.dx * back, z: shot.z - shot.dz * back, dx: -shot.dx, dy: 0, dz: -shot.dz };
        this.flash(rear, "flak");
        this.flash(shot, "rifle");
        this.lightUp(rear, 190);
        const count = ctx.amount(shot.byHand ? 10 : 14);
        for (let i = 0; i < count; i++) {
            const far = (i + random.next()) / count;
            const speed = 500 + 1500 * far;
            const spread = 60 + 170 * far;
            particles.spawn(far > 0.4 && i % 2 ? types.cannonSmoke : types.gunSmoke, rear.x, rear.y, rear.z,
                rear.dx * speed + random.spread(spread), random.range(-30, 60), rear.dz * speed + random.spread(spread));
        }
        this.pressGround(rear, 0.4);
        blowBack(ctx.air, rear, !!shot.byHand);
    }
    private spray(shot: Shot): void {
        const { random, particles, kit, weather } = this.ctx;
        this.lightUp(shot, 230);
        for (let i = 0; i < 14; i++) {
            this.timeline.after(i * 0.022, () => {
                const speed = random.range(900, 1500) * (1 - weather.rain * 0.3);
                particles.spawn(i % 4 ? this.types.fire : kit.blackSmoke, shot.x, shot.y, shot.z, shot.dx * speed + random.spread(110),
                    shot.dy * speed + random.range(-30, 90), shot.dz * speed + random.spread(110));
            });
        }
    }
}
