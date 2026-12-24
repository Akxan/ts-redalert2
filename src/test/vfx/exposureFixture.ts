import * as THREE from 'three';
import { ExposureModule } from '@/engine/vfx/exposure/ExposureModule';
import type { VoxelSection } from '@/engine/vfx/exposure/machines/HullShape';
import { SequenceType } from '@/game/art/SequenceType';
import { createPlane, createShip, createSoldier, createTank, startMotion, type TestUnit } from './motionFixture';

const SEQUENCES = new Map([
    [SequenceType.Down, { startFrame: 100, frameCount: 2, facingMult: 2 }],
    [SequenceType.Prone, { startFrame: 120, frameCount: 6, facingMult: 6 }],
    [SequenceType.Up, { startFrame: 180, frameCount: 2, facingMult: 2 }],
]);
/** Somebody 20 pixels tall and 6 wide in khaki, with a head of 4 pixels. */
function createPicture() {
    const [width, height] = [10, 20];
    const imageData = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        const [from, to] = y < 4 ? [3, 7] : [2, 8];
        imageData.fill(y > 16 ? 1 : 40, y * width + from, y * width + to);
    }
    return { x: 5, y: 2, width, height, imageData };
}
function dress(unit: TestUnit): TestUnit {
    const { raw, drawn } = unit;
    const image = createPicture();
    const mainObject = new THREE.Object3D();
    mainObject.position.set(45, 52, 45);
    drawn.poseObj.add(mainObject);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(16), 2));
    const material = { map: Object.assign(new THREE.Texture(), { image: { width: 64, height: 64 } }) };
    const shape = Object.assign(new THREE.Object3D(), { geometry, material });
    Object.assign(drawn, {
        mainObject, objectArt: { sequences: SEQUENCES }, computeFacingNumber: () => 3, computedDirection: 0,
        getPosition: () => raw.position.worldPosition, palette: { getColorAsHex: (index: number) => (index === 1 ? 0x101010 : 0x9c8658) },
        shpRenderable: {
            builder: { shpFile: { width: 20, height: 24, numImages: 300, getImage: () => image }, frameNo: 0, frameOffset: 0, offset: { x: 0, y: 0 } },
            getShapeMesh: () => shape,
            setWaterline: () => { },
        },
    });
    return unit;
}
export const createPerson = (options: Record<string, any> = {}, rx?: number, ry?: number) =>
    dress(createSoldier({ name: 'E1', isMoving: false, isFiring: false, ...options }, rx, ry));
/** A box of 12 x 6 x 4 voxels, one voxel is 10 units. */
export function createHull(): VoxelSection {
    const spans = [];
    for (let y = 0; y < 6; y++) {
        for (let x = 0; x < 12; x++) {
            spans.push({ x, y, voxels: [0, 1, 2, 3].map((z) => ({ z })) });
        }
    }
    return { name: 'hull', sizeX: 12, sizeY: 6, minBounds: { x: -60, y: -30, z: 0 }, scale: { x: 10, y: 10, z: 10 }, spans };
}
function build(unit: TestUnit): TestUnit {
    const { raw, drawn } = unit;
    const section = createHull();
    const mesh = new THREE.Object3D();
    // Models point along x and have z up, in the world they point to -z and have y up.
    mesh.matrixAutoUpdate = false;
    mesh.matrix.makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0));
    drawn.poseObj.add(mesh);
    const builder = { vxlFile: { sections: [section] }, build: () => mesh, getSection: () => mesh, ...drawn.bodyVxlBuilder };
    Object.assign(drawn, { bodyVxlBuilder: builder, vxlBuilders: [builder], getPosition: () => raw.position.worldPosition });
    return unit;
}
export const createMachine = (options: Record<string, any> = {}, rx?: number, ry?: number) => build(createTank(options, rx, ry));
export const createVessel = (options: Record<string, any> = {}, rx?: number, ry?: number) => build(createShip(options, rx, ry));
export const createFlyer = (options: Record<string, any> = {}, rx?: number, ry?: number) => build(createPlane(options, rx, ry));

/** A match without weather of its own: the tests set `ctx.weather` and `ctx.wind`. */
export function startExposure(units: TestUnit[], spec?: Parameters<typeof startMotion>[1]) {
    const match = startMotion(units, spec);
    const { system, ctx } = match;
    const exposure = new ExposureModule();
    system.add(exposure);
    const seen = [...units];
    const select = (test: 'isInfantry' | 'isAircraft' | 'isVehicle') => seen.filter(({ raw }) => raw[test]()).map(({ unit }) => unit);
    exposure.watch({
        get vehicles() { return select('isVehicle'); }, get aircraft() { return select('isAircraft'); }, get infantry() { return select('isInfantry'); },
    }, (unit) => units.find((candidate) => candidate.unit === unit)?.drawn);
    const blow = (x: number, z: number) => Object.assign(ctx.wind, { x, z });
    const getPose = ({ raw }: TestUnit) => ctx.weatherPoses.get(raw.id)!;
    return { ...match, exposure, seen, blow, getPose };
}
