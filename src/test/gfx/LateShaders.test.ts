import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findLateShaders } from './lateShaders';
const ENGINE = join(import.meta.dir, '../../engine');
/** Methods that make a shader while the match goes on, by the reason why no picture stands still for them. */
const KNOWN: Record<string, readonly string[]> = {
    'the `rehearse()` of its module does the same behind the loading screen': [
        'vfx/exposure/people/FigureCover.ts FigureCover.add',
        'vfx/iron/IronStage.ts IronStage.prepare',
        'vfx/wreck/death/ship/SinkingShip.ts SinkingShip.addHulk',
    ],
    'it hangs in the scene of every match, or is called before the first picture': [
        'gfx/Renderer.ts Renderer.enlarge',
        'renderable/builder/BatchShpBuilder.ts BatchShpBuilder.build',
        'renderable/entity/Overlay.ts Overlay.createBridgeShadowSurface',
        'renderable/entity/map/MapRenderable.ts MapRenderable.showOreField',
        'renderable/entity/map/MapShroudLayer.ts MapShroudLayer.createTileObjects',
        'renderable/entity/map/MapSurface.ts MapSurface.createObject',
        'renderable/entity/map/MapTileLayer.ts MapTileLayer.createTileObjects',
        'renderable/entity/pip/PipMarks.ts PipMarks.acquire',
        'vfx/air/AirLens.ts AirLens.attach',
        'vfx/beams/Beams.ts Beams.begin',
        'vfx/terrain/water/LivingWater.ts LivingWater.prepare',
        'view3d/Battlefield3D.ts Battlefield3D.create',
        'view3d/ground/shore/Shore3D.ts Shore3D.plant',
    ],
    '`FigureSamples` has one of each look': [
        'view3d/model/FigureField.ts FigureField.createEntry',
        'view3d/model/FigureField.ts FigureField.getCoat',
        'view3d/model/FigureField.ts FigureField.getHeap',
        'view3d/model/FigureField.ts FigureField.getIronMaterial',
        'view3d/model/FigureField.ts FigureField.getMaterial',
        'view3d/model/ModelLibrary.ts ModelLibrary.keep',
    ],
    '`SpriteSamples` has one of each kind': [
        'gfx/OverlayUtils.ts OverlayUtils.createGroundCircle',
        'gfx/batch/MeshInstancingBatch.ts MeshInstancingBatch.createMesh',
        'renderable/builder/ShpBuilder.ts ShpBuilder.build',
        'renderable/builder/ShpBuilder.ts ShpBuilder.useMaterial',
        'renderable/builder/VxlBatchedBuilder.ts VxlBatchedBuilder.useMaterial',
        'renderable/entity/Building.ts Building.createLamp',
        'renderable/entity/Projectile.ts Projectile.createObjects',
        'renderable/entity/pip/PipSprites.ts PipSprites.acquire',
        'renderable/entity/pip/PipSprites.ts PipSprites.getLabelMaterial',
        'renderable/entity/pip/PipSprites.ts PipSprites.getUnitBar',
    ],
    'something with the same shader is always there: the lines of `PipMarks`, the batches of the energy stage and those of `VfxSystem`': [
        'renderable/entity/TargetLines.ts TargetLines.create3DObject',
        'renderable/entity/WaypointLine.ts WaypointLine.createLines',
        'renderable/fx/DetectionLineFx.ts DetectionLineFx.createLines',
        'renderable/fx/MindControlLinkFx.ts MindControlLinkFx.createLines',
        'renderable/fx/RallyPointFx.ts RallyPointFx.createLines',
        'vfx/core/SpriteBatch.ts SpriteBatch.getShadows',
        'vfx/energy/SmokeFx.ts SmokeFx.createBatch',
        'vfx/energy/StrokeFx.ts StrokeFx.createBatch',
        'vfx/war/ground/GroundScars.ts GroundScars.build',
    ],
    'a false alarm: it makes a `PictureSheet`, and only the other class of that name has a shader': [
        'vfx/gore/dying/FigureArt.ts FigureArt.prepare',
    ],
    'only who works on the game sees it, or the interface around the match, or a browser that cannot draw many at once': [
        'gfx/DebugUtils.ts DebugUtils.createWireframe',
        'renderable/DebugRenderable.ts DebugRenderable.create3DObject',
        'renderable/DebugRenderable.ts DebugRenderable.useMaterial',
        'renderable/builder/CanvasSpriteBuilder.ts CanvasSpriteBuilder.build',
        'renderable/builder/VxlNonBatchedBuilder.ts VxlNonBatchedBuilder.createVxlMeshes',
        'renderable/entity/Infantry.ts Infantry.createObjects',
        'renderable/entity/map/MapTileLayerDebug.ts MapTileLayerDebug.createConnectivityLines',
        'renderable/entity/map/MapTileLayerDebug.ts MapTileLayerDebug.createTileOverlay',
        'renderable/entity/unit/DebugLabel.ts DebugLabel.createMesh',
        'vfx/air/AirArrows.ts AirArrows.show',
    ],
    'the player changes the quality, and waits for that anyway': [
        'vfx/iron/IronStage.ts IronStage.applyQuality',
    ],
};
const known = Object.values(KNOWN).flat();
/** A module that somebody adds one day. */
const NEW_MODULE = `
import { Cloud, createDust } from './things';
export class NewModule {
    private readonly early = new Cloud();
    private late?: Cloud;
    constructor() { this.paint(); }
    paint() { return new THREE.ShaderMaterial({}); }
    update() { this.show(); }
    show() { this.late ??= new Cloud(); }
    hit() { createDust(); }
    turn() { this.paint(); }
    move() { return this.early; }
}`;
const THINGS = `
class Skin { material = new SolidMaterial(); }
export class Cloud { constructor() { this.dress(); } private dress() { return new Skin(); } }
export const createDust = () => new Cloud();`;
describe('shaders that are made during the match', () => {
    test('a new module is noticed, whichever way it comes to its shader', () => {
        const root = mkdtempSync(join(tmpdir(), 'late-shaders-'));
        try {
            mkdirSync(join(root, 'vfx'));
            writeFileSync(join(root, 'vfx/NewModule.ts'), NEW_MODULE);
            writeFileSync(join(root, 'vfx/things.ts'), THINGS);
            expect(findLateShaders(root, ['vfx'])).toEqual(['hit', 'show', 'turn'].map((name) => `vfx/NewModule.ts NewModule.${name}`));
            // With this it takes part in the rehearsal.
            writeFileSync(join(root, 'vfx/NewModule.ts'), NEW_MODULE.replace('update()', 'rehearse() { this.show(); }\n    update()'));
            expect(findLateShaders(root, ['vfx'])).toEqual(['hit', 'turn'].map((name) => `vfx/NewModule.ts NewModule.${name}`));
        }
        finally {
            rmSync(root, { recursive: true });
        }
    });
    const found = findLateShaders(ENGINE, ['view3d', 'vfx', 'gfx', 'renderable']);
    test('all of them are drawn behind the loading screen before', () => {
        // Something new? The picture would stand still for up to half a second when it is seen for the first time. Make it in the constructor and
        // hide it, or give its module a `rehearse()`, or add a sample of it (`SpriteSamples`, `FigureSamples`). Then name it above.
        expect(found.filter((name) => !known.includes(name))).toEqual([]);
    });
    test('the list names nothing that is gone', () => {
        expect(known.filter((name) => !found.includes(name))).toEqual([]);
    });
});
