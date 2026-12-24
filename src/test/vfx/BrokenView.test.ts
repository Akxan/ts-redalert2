import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { IsoCoords } from '@/engine/IsoCoords';
import { GroundRay } from '@/engine/util/GroundRay';
import { MapTileIntersectHelper } from '@/engine/util/MapTileIntersectHelper';
import { ViewRig } from '@/engine/view3d/camera/ViewRig';
import { BrokenGround } from '@/engine/renderable/entity/map/BrokenGround';
import { BreachCause } from '@/game/breach/groundTypes';
import { getLandType } from '@/game/type/LandType';
import { rampHeights } from '@/game/theater/rampHeights';
import { createPools } from './fixture';

const SIZE = 30, TILE = 256, LEVEL = 104.5, HIGH = 4;
/** Slope that falls towards x = 0: near and back corner low, the others a level higher. */
const RAMP = rampHeights.findIndex((heights) => heights.join() === '0,0,1,1');
/** A plateau from the tenth column on, and what a way through its wall looks like after the first collapse. */
const createHill = () => createPools(SIZE, (rx) => ({ z: rx < 10 ? 0 : HIGH }));
const CELLS = [12, 13, 14].flatMap((ry) => [0, 1, 2, 3].map((step) => ({ rx: 9 + step, ry, z: step })));
function collapse({ ground, getTile }: ReturnType<typeof createHill>) {
    ground.reshape(CELLS.map(({ rx, ry, z }) => Object.assign(getTile(rx, ry)!, { z, rampType: RAMP, terrainType: TerrainType.Rubble, landType: getLandType(TerrainType.Rubble) })), BreachCause.Collapse);
}
describe('the mouse on broken ground', () => {
    const VIEW = { width: 900, height: 600 }, UNIT = 6;
    /** The view of the player with its middle on a cell. */
    function look(rx: number, ry: number, y: number, yaw: number) {
        const camera = new THREE.OrthographicCamera(-VIEW.width / 2 * UNIT, VIEW.width / 2 * UNIT, VIEW.height / 2 * UNIT, -VIEW.height / 2 * UNIT, 0, 24000), rig = new ViewRig();
        rig.look(yaw * Math.PI / 180);
        camera.position.set((rx + 0.5) * TILE, y, (ry + 0.5) * TILE).addScaledVector(rig.back, 12000);
        return { camera, rig, scene: new THREE.Object3D(), viewport: { x: 0, y: 0, ...VIEW } };
    }
    test('finds every cell of a slope of rubble from all four sides, or what stands before it', () => {
        const world = createHill();
        collapse(world);
        for (const yaw of [0, 45, 90, 180, 270]) {
            const view = look(10, 13, 200, yaw), ray = new GroundRay(world.map.tiles as any, view as any);
            let hits = 0;
            for (const { rx, ry } of CELLS) {
                const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, y = world.ground.levelY(x, z), found = ray.cast(ray.project(x, y, z)) as any;
                expect(found).toBeDefined();
                if (found.rx === rx && found.ry === ry) {
                    expect(ray.point.distanceTo(new THREE.Vector3(x, y, z))).toBeLessThan(20);
                    hits++;
                }
                else {
                    // Something nearer to the viewer hides it.
                    expect(ray.point.clone().sub(new THREE.Vector3(x, y, z)).dot(view.rig.back)).toBeGreaterThan(0);
                }
            }
            expect(hits).toBeGreaterThanOrEqual(yaw === 90 ? 3 : 6);
        }
    });
});
describe('the mouse in the classic view', () => {
    test('finds the edge above it on the face of a wall as high as two cliffs', () => {
        IsoCoords.init({ x: 0, y: 0 });
        const world = createPools(SIZE, (rx) => ({ z: rx < 15 ? 8 : 0 })), viewport = { x: 0, y: 0, width: 800, height: 600 }, pan = { x: 0, y: 350 };
        const helper = new MapTileIntersectHelper(world.map as any, { viewport, cameraPan: { getPan: () => pan } });
        for (let level = 1; level < 8; level++) {
            const { x, y } = IsoCoords.tile3dToScreen(15, 12.5, level), found = helper.getTileAtScreenPoint({ x: x - pan.x + 400, y: y - pan.y + 300 });
            expect(found).toMatchObject({ rx: 14, z: 8 });
        }
    });
});
describe('broken ground in the classic view', () => {
    function create(isCliff: (rx: number, ry: number) => boolean = () => false) {
        const world = createHill(), hidden: string[] = [], moved = new Map<string, number[]>();
        const tiles = {
            atlas: new THREE.Texture(), hide: ({ rx, ry }: any) => void hidden.push(`${rx},${ry}`), isCliff: ({ rx, ry }: any) => isCliff(rx, ry),
            getPicture: () => [0, 0, 0, 0, 0, 0, 0, 0], getFirstHeights: ({ rx }: any) => Array(4).fill(rx < 10 ? 0 : HIGH * LEVEL), countCliffColors: () => new Uint32Array(256),
        };
        const shadows = { moveTile: ({ rx, ry }: any, corners: number[]) => void moved.set(`${rx},${ry}`, [...corners]) };
        const broken = new BrokenGround(world.ground, world.light, { uniforms: {}, updateUniforms: () => { } } as any, {}, tiles as any, shadows as any,
            { getColor: (i: number) => ({ r: i, g: i, b: i }) } as any, world.getTile);
        return { ...world, broken, hidden, moved, mesh: broken.root.children[0] as THREE.Mesh };
    }
    const vertices = (mesh: THREE.Mesh, name: string) => mesh.geometry.getAttribute(name) as THREE.BufferAttribute;

    test('draws nothing and hides nothing before something breaks', () => {
        const { broken, hidden } = create();
        broken.update();
        expect(broken.size).toBe(0);
        expect(hidden).toEqual([]);
    });
    test('takes the place of all tiles that have changed and of the pictures of the cliff beside them', () => {
        const world = create((rx) => rx === 9);
        collapse(world);
        const { hidden, broken } = world;
        broken.update();
        CELLS.forEach(({ rx, ry }) => expect(hidden).toContain(`${rx},${ry}`));
        // The picture of the cliff stands on the tiles at its foot, also on the next ones to the gap.
        expect(hidden).toContain('9,11');
        expect(hidden).toContain('9,15');
        expect(hidden).not.toContain('9,10');
        expect(broken.size).toBe(hidden.length);
    });
    test('has a wall wherever the viewer sees ground end above other ground', () => {
        const world = create();
        collapse(world);
        const { broken, ground, mesh } = world, one = [0, 0, 0, 0], other = [0, 0, 0, 0];
        broken.update();
        const out = vertices(mesh, 'aOut'), foot = vertices(mesh, 'aFoot'), walls = new Set<string>();
        for (let i = 0; i < out.count; i++) {
            (out.getX(i) || out.getY(i)) && walls.add(`${foot.getX(i) - out.getX(i)},${foot.getY(i) - out.getY(i)}:${out.getX(i)},${out.getY(i)}`);
        }
        const wanted = new Set<string>();
        for (const { rx, ry } of CELLS) {
            for (const [x, y, dx, dy, from, to, otherFrom, otherTo] of [[rx, ry, 1, 0, 3, 2, 0, 1], [rx - 1, ry, 1, 0, 3, 2, 0, 1], [rx, ry, 0, 1, 0, 3, 1, 2], [rx, ry - 1, 0, 1, 0, 3, 1, 2]]) {
                ground.corners(x + y * SIZE, one);
                ground.corners(x + dx + (y + dy) * SIZE, other);
                (one[from] - other[otherFrom] > 1 || one[to] - other[otherTo] > 1) && wanted.add(`${x},${y}:${dx},${dy}`);
            }
        }
        expect(wanted.size).toBeGreaterThan(2);
        wanted.forEach((wall) => expect(walls).toContain(wall));
    });
    test('never stands above the ground, on which grass and earth are painted, not even at the rims of its tiles', () => {
        const world = create();
        collapse(world);
        const { broken, ground, mesh } = world;
        broken.update();
        const place = vertices(mesh, 'position'), out = vertices(mesh, 'aOut'), foot = vertices(mesh, 'aFoot');
        for (let i = 0; i < place.count; i++) {
            const x = place.getX(i), level = ground.levelY(x, (foot.getY(i) + 0.5) * TILE);
            // The slope goes along x only. Across a wall there is other ground.
            if (!out.getX(i) && !out.getY(i) && Math.abs(level - place.getY(i)) < LEVEL / 2) {
                expect(place.getY(i)).toBeLessThan(level);
            }
        }
    });
    test('gives the shadows the ground as one sees it, and the final one in the end', () => {
        const world = create();
        collapse(world);
        const { broken, ground, moved } = world, top = '12,13';
        expect(moved.get(top)![0]).toBeCloseTo(HIGH * LEVEL, 0);
        const seen = new Set<number>();
        for (let time = 0; time < 2; time += 1 / 30) {
            ground.motion.advance(1 / 30);
            broken.update();
            seen.add(Math.round(moved.get(top)![0]));
        }
        expect(seen.size).toBeGreaterThan(5);
        expect(moved.get(top)![0]).toBeCloseTo(3 * LEVEL, 0);
        broken.dispose();
    });
    test('comes back right when the 3D view has been on in the meantime', () => {
        const world = create();
        world.broken.isDrawnIn3D = true;
        collapse(world);
        for (let time = 0; time < 2; time += 1 / 30) {
            world.ground.motion.advance(1 / 30);
            world.broken.update();
        }
        expect(world.moved.size).toBe(0);
        world.broken.isDrawnIn3D = false;
        world.broken.update();
        expect(world.moved.get('12,13')![0]).toBeCloseTo(3 * LEVEL, 0);
        expect(vertices(world.mesh, 'position').count).toBeGreaterThan(CELLS.length * 4);
    });
});
