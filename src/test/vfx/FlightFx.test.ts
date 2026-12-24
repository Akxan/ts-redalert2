import { describe, expect, it } from "bun:test";
import * as THREE from "three";
import { viewFrame } from "@/engine/vfx/core/ViewFrame";
import { FlightFx, Trail } from "@/engine/vfx/combat/FlightFx";
/** Flies one step along x and tells where the fire is at the end of it. */
function findFire(trail: Trail, place: THREE.Vector3, exhaust: THREE.Vector3): THREE.Vector3 {
    const fires: THREE.Vector3[] = [], step = 20, at = new THREE.Vector3(0, 500, 0), rocket = {};
    const particles = { spawn: () => undefined, spawnAimed: (_type: unknown, x: number, y: number, z: number) => fires.push(new THREE.Vector3(x + step, y, z)) };
    const figure = { place, locate: (name: string, target: THREE.Vector3) => name === "exhaust" ? target.copy(exhaust) : undefined };
    const ctx = { models: { find: () => figure }, view: { contains: () => true }, kit: { flash: () => undefined, glow: () => undefined, smoke: () => undefined }, particles, random: { spread: () => 0, range: () => 0, next: () => 0 },
        air: { pass: () => undefined, jet: () => undefined } };
    const flight = new FlightFx(ctx as any, {} as any, {} as any, 4, () => true);
    (flight as any).liftOff = (flight as any).puff = () => undefined;
    flight.follow(trail, (target) => { Object.assign(target, { x: at.x, y: at.y, z: at.z }); return true; }, rocket);
    at.x += step;
    viewFrame.isSolid = true;
    flight.update(1 / 60);
    viewFrame.isSolid = false;
    return fires[0];
}
describe("FlightFx", () => {
    it("lets the fire of a great rocket come out of its rear end, wherever its model is drawn", () => {
        const fire = findFire(Trail.BigRocket, new THREE.Vector3(80, 530, 10), new THREE.Vector3(0, 530, 10));
        expect(fire.distanceTo(new THREE.Vector3(20, 530, 10))).toBeLessThan(0.001);
    });
    it("lets no fire go far away from a rocket whose model was not shown for a while", () => {
        const fire = findFire(Trail.BigRocket, new THREE.Vector3(9080, 500, 0), new THREE.Vector3(9000, 500, 0));
        expect(fire.x).toBeLessThan(300);
    });
    it("draws small rockets around their place in the match", () => {
        const fire = findFire(Trail.Rocket, new THREE.Vector3(0, 500, 0), new THREE.Vector3(-30, 500, 0));
        expect(fire.toArray()).toEqual([-10, 500, 0]);
    });
});
