import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { Mover } from "./Mover";
import type { TrafficKit } from "./TrafficKit";
import { Drive } from "./UnitProfile";
const VAPOUR_STEP = 40;
/** Planes slower than this do not cut the air hard enough. */
const SLOW = 450;
/** Degrees per second of a hard turn. */
const HARD_TURN = 70;
const JET_SECONDS = 1 / 30;
const SMOKE_SECONDS = 0.2;
/** Height of the flame on the back of a jetpack trooper. It reaches below his boots. */
const PACK_HEIGHT = 24;
/** The same place seen from the pack on his model, and one further along the flame. Whoever is hit up there tumbles, and his flame with him. */
const PACK = "gear";
const PACK_END = [-8, -49, 0];
const ALONG = [-8, -60, 0];
const FUMES = 40;
const SIDES = [-1, 1];
/** Size of the flame if there are many of them. */
const SMALL_NOZZLE = 0.6;
const nozzle = new THREE.Vector3(), aim = new THREE.Vector3();
/** Wing tips that draw lines into damp air, the flames of jets and jetpacks. */
export class Flight {
    constructor(private kit: TrafficKit) { }
    plane(mover: Mover, dt: number): void {
        const { way, clock, turn, dirX, dirZ, unit: { profile } } = mover;
        const { ctx } = this.kit;
        if (mover.speed < SLOW) {
            return;
        }
        const { weather, random, particles } = ctx;
        const y = mover.y + profile.middle;
        mover.effort += (Math.min(1, turn.length / dt / HARD_TURN) - mover.effort) * (1 - Math.exp(-5 * dt));
        const damp = Math.max(weather.wetness, weather.rain, weather.snowfall, weather.snow) * 0.4;
        const chance = Math.min(1, 0.12 + damp + mover.effort * 0.9);
        for (let mark = way.first(VAPOUR_STEP); mark <= way.last(VAPOUR_STEP); mark++) {
            const share = way.share(mark, VAPOUR_STEP);
            const x = mover.fromX + (mover.x - mover.fromX) * share - dirX * profile.rear * 0.4;
            const z = mover.fromZ + (mover.z - mover.fromZ) * share - dirZ * profile.rear * 0.4;
            for (const side of SIDES) {
                if (random.chance(chance) && this.kit.amount(1)) {
                    const across = profile.side * 0.95 * side;
                    particles.spawn(this.kit.vapour, x - dirZ * across, y, z + dirX * across,
                        mover.vx * 0.01, 0, mover.vz * 0.01, 1, -1, 0.5 + chance);
                }
            }
        }
        if (profile.drive === Drive.Jet) {
            for (let mark = clock.first(JET_SECONDS); mark <= clock.last(JET_SECONDS); mark++) {
                this.burn(mover, y);
            }
        }
    }
    /** Behind every nozzle of its model, or somewhere at the end of its picture. */
    private burn({ x, z, dirX, dirZ, vx, vy, vz, unit: { thing, profile } }: Mover, y: number): void {
        const { kit } = this, model = thing && kit.ctx.models.find(thing), count = model?.count("exhaust") ?? 0;
        for (let i = 0; i < count; i++) {
            if (model!.locate("exhaust", nozzle, i)) {
                kit.burn(nozzle.x, nozzle.y, nozzle.z, dirX, dirZ, vx, vy, vz, count > 2 ? SMALL_NOZZLE : 1);
            }
        }
        if (!count) {
            kit.burn(x - dirX * profile.rear * 0.9, y, z - dirZ * profile.rear * 0.9, dirX, dirZ, vx, vy, vz);
        }
    }
    jetpack(mover: Mover): void {
        const { kit } = this;
        const { clock, unit: { thing } } = mover;
        const { particles, random, models } = kit.ctx, figure = thing && models.find(thing) as Figure | undefined;
        if (figure?.locateOn?.(PACK, PACK_END, nozzle) && figure.locateOn(PACK, ALONG, aim)) {
            aim.sub(nozzle).normalize();
        }
        else {
            nozzle.set(mover.x - mover.dirX * 14, mover.y + PACK_HEIGHT, mover.z - mover.dirZ * 14);
            aim.set(0, -1, 0);
        }
        // A model with engines of its own tells where the flame of each comes out.
        const engines = figure?.count?.("exhaust") || 1;
        for (let i = 0; i < engines; i++) {
            figure?.locate?.("exhaust", nozzle, i);
            for (let mark = clock.first(JET_SECONDS); mark <= clock.last(JET_SECONDS); mark++) {
                kit.hover(nozzle.x, nozzle.y, nozzle.z, mover.vx, mover.vy, mover.vz, aim.x, aim.y, aim.z);
            }
        }
        const { x, y, z } = nozzle;
        for (let mark = clock.first(SMOKE_SECONDS); mark <= clock.last(SMOKE_SECONDS); mark++) {
            if (kit.amount(0.6)) {
                particles.spawn(kit.fumes, x + aim.x * FUMES, y + aim.y * FUMES, z + aim.z * FUMES, mover.vx * 0.2 + aim.x * 90 + random.spread(15), aim.y * 90,
                    mover.vz * 0.2 + aim.z * 90 + random.spread(15), 1, -1, 0.8);
            }
        }
    }
}
