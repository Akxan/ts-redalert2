import { Surface } from '@/engine/vfx/core/GroundModel';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import { VfxSignals } from '@/engine/vfx/core/VfxSignals';
import type { Lamps } from '@/engine/view3d/light/Lamps';
import { Figure } from '@/engine/view3d/model/Figure';
import type { FigureField } from '@/engine/view3d/model/FigureField';
import type { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { Wardrobe } from '@/engine/view3d/things/Skin';
import { Surroundings } from '@/engine/view3d/things/Surroundings';
import { createSurface } from '../vfx/fixture';

const MAP_SIZE = 32;

/**
 * What the 3D view dresses the things of a match with, on a meadow in calm weather where nothing has happened yet.
 * @param figures Replaces parts of a field that shows every model and draws nothing @param changes What is different about the ground
 */
export function createWardrobe(library: Partial<ModelLibrary>, figures: Partial<FigureField> = {}, changes: Partial<TerrainSurface> = {}): Wardrobe {
    const field: Partial<FigureField> = { show: (model) => new Figure(model, 1, 0), remove: () => { }, team: () => 0, ...figures };
    const terrain = createSurface(changes);
    const wardrobe = new Wardrobe(field as FigureField, library as ModelLibrary, { add: () => { } } as unknown as Lamps, terrain,
        { press: () => { }, pressAlong: () => { }, roll: () => { } });
    wardrobe.surroundings = new Surroundings({ ground: { width: MAP_SIZE, height: MAP_SIZE, surfaceAt: () => Surface.Grass }, terrain, signals: new VfxSignals() });
    return wardrobe;
}
